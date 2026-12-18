import CONFIG from '../config/Config.js';
import STORAGE_KEYS from '../utils/StorageKeys.js';
import BaseManager from '../core/BaseManager.js';
import { persistenceService } from './PersistenceService.js';

/**
 * 사운드 관리 클래스
 * BGM과 SFX를 관리하고 Web Audio API를 통해 재생합니다.
 */
export class SoundService extends BaseManager {
    constructor() {
        super('SoundService');

        // BaseManager (via BaseSingleton) handles singleton logic.
        // If we reach here, this is the first instance.

        // Initialize AudioContext
        // @ts-ignore
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.context = new AudioContext();

        this.buffers = {};
        this.bgmSource = null;
        // A completed fade must not stop a newer BGM source started during the fade.
        this.bgmFadeTimer = null;
        this.isBackground = false;

        // Settings from Persistence (Local-only via PersistenceService)
        const bgmVal = persistenceService.getItem(STORAGE_KEYS.BGM_ENABLED);
        const sfxVal = persistenceService.getItem(STORAGE_KEYS.SFX_ENABLED);

        this.isBgmEnabled = bgmVal !== false && bgmVal !== 'false';
        this.isSfxEnabled = sfxVal !== false && sfxVal !== 'false';

        // 통합 사운드 상태 (둘 중 하나라도 켜져 있으면 ON으로 간주)
        this.isSoundEnabled = this.isBgmEnabled || this.isSfxEnabled;

        // Master Volume Gain Nodes
        this.bgmGainNode = this.context.createGain();
        this.bgmGainNode.gain.value = 0.05; // Default BGM volume
        this.bgmVolume = 0.05; // Store default volume

        this.sfxGainNode = this.context.createGain();
        this.sfxGainNode.gain.value = 0.3; // Default SFX volume

        // --- Sound Polishing (날카로운 소리 제거) ---

        // 1. High-shelf Filter: 고음역대(4kHz이상)를 부드럽게 깎음
        this.masterFilter = this.context.createBiquadFilter();
        this.masterFilter.type = 'highshelf';
        this.masterFilter.frequency.value = 4000;
        this.masterFilter.gain.value = -12;

        // 2. Dynamics Compressor: 갑작스러운 큰 소리(피크)를 눌러줌
        this.masterCompressor = this.context.createDynamicsCompressor();
        this.masterCompressor.threshold.value = -24;
        this.masterCompressor.knee.value = 30;
        this.masterCompressor.ratio.value = 12;
        this.masterCompressor.attack.value = 0.003;
        this.masterCompressor.release.value = 0.25;

        // 연결 순서: Source -> Gain -> Filter -> Compressor -> Destination
        this.bgmGainNode.connect(this.masterFilter);
        this.sfxGainNode.connect(this.masterFilter);

        this.masterFilter.connect(this.masterCompressor);
        this.masterCompressor.connect(this.context.destination);

        this.activeSFXSources = [];
    }

    async loadSounds() {
        const priorityKeys = [
            'bgm_lobby',
            'bgm',
            'click',
            'graze',
            'start',
            'shield_equip',
            'shield_unequip'
        ];

        // 1단계: 초기 화면 진입 및 시작에 필수적인 사운드 우선 디코딩
        const priorityPromises = priorityKeys.map(async (key) => {
            const path = CONFIG.sounds[key];
            if (!path) return;
            try {
                const response = await fetch(path);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                const arrayBuffer = await response.arrayBuffer();
                const audioBuffer = await this.context.decodeAudioData(arrayBuffer);
                this.buffers[key] = audioBuffer;
            } catch (error) {
                this.logger.warn(`Priority sound loading failed for ${key}:`, error);
            }
        });

        await Promise.all(priorityPromises);

        // 2단계: 인게임 SFX(폭발, 임플로전 등)는 백그라운드 지연 로딩하여 초기 부팅 지연 방지
        const deferredKeys = Object.keys(CONFIG.sounds).filter((k) => !priorityKeys.includes(k));
        setTimeout(() => {
            deferredKeys.forEach(async (key) => {
                const path = CONFIG.sounds[key];
                if (!path || this.buffers[key]) return;
                try {
                    const response = await fetch(path);
                    if (!response.ok) return;
                    const arrayBuffer = await response.arrayBuffer();
                    const audioBuffer = await this.context.decodeAudioData(arrayBuffer);
                    this.buffers[key] = audioBuffer;
                } catch (error) {
                    this.logger.warn(`Deferred sound loading failed for ${key}:`, error);
                }
            });
        }, 300);
    }

    _isBackgroundActive() {
        return this.isBackground || (typeof document !== 'undefined' && document.hidden);
    }

    setBackground(isBackground) {
        this.isBackground = Boolean(isBackground);
        if (this.isBackground) {
            this.stopBGM();
            this.suspendContext();
        } else {
            this.resumeContext();
        }
    }

    resumeContext() {
        if (this._isBackgroundActive()) {
            return;
        }

        if (this.context.state === 'suspended') {
            // [Fix] 브라우저 정책(Autoplay Policy) 준수를 위해 유저 인터랙션 확인
            // 활성화되지 않은 상태에서 호출 시 발생하는 콘솔 경고를 방지함
            if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
                return;
            }

            this.context.resume().catch(() => {
                // Silent fail: 아직 인터랙션이 없어 실패하는 경우 무시
            });
        }
    }

    suspendContext() {
        if (this.context.state === 'running') {
            this.context.suspend().catch(() => {
                // Silent fail if context cannot be suspended
            });
        }
    }

    mute() {
        this.suspendContext();
    }

    unmute() {
        if (this.isSoundEnabled) {
            this.resumeContext();
        }
    }

    playBGM(name = 'bgm', volume = null) {
        if (!this.isBgmEnabled || this._isBackgroundActive()) return;
        this.resumeContext();

        // Cancel any pending fade-out from a previous screen before starting BGM.
        if (this.bgmFadeTimer) {
            clearTimeout(this.bgmFadeTimer);
            this.bgmFadeTimer = null;
        }

        const targetVolume = volume !== null ? volume : this.bgmVolume;

        if (this.bgmSource && this.buffers[name] === this.bgmSource.buffer) {
            this.setBGMVolume(targetVolume, 0.5);
            return;
        }

        this.stopBGM();

        const buffer = this.buffers[name];
        if (!buffer) return;

        this.bgmGainNode.gain.cancelScheduledValues(this.context.currentTime);
        this.bgmGainNode.gain.setValueAtTime(targetVolume, this.context.currentTime);

        this.bgmSource = this.context.createBufferSource();
        this.bgmSource.buffer = buffer;
        this.bgmSource.loop = true;
        this.bgmSource.connect(this.bgmGainNode);

        try {
            this.bgmSource.start(0);
        } catch (e) {
            this.logger.warn('Failed to start BGM:', e);
        }
    }

    setBGMVolume(volume, duration = 0) {
        const currentTime = this.context.currentTime;
        this.bgmGainNode.gain.cancelScheduledValues(currentTime);
        if (duration > 0) {
            this.bgmGainNode.gain.linearRampToValueAtTime(volume, currentTime + duration);
        } else {
            this.bgmGainNode.gain.setValueAtTime(volume, currentTime);
        }
    }

    fadeOutBGM(duration) {
        if (!this.bgmSource) return;

        const currentTime = this.context.currentTime;
        this.bgmGainNode.gain.cancelScheduledValues(currentTime);
        this.bgmGainNode.gain.setValueAtTime(this.bgmGainNode.gain.value, currentTime);
        this.bgmGainNode.gain.linearRampToValueAtTime(0, currentTime + duration);

        const sourceBeingFaded = this.bgmSource;
        this.bgmFadeTimer = setTimeout(() => {
            this.bgmFadeTimer = null;
            // The source may have been replaced while the fade was pending.
            if (this.bgmSource === sourceBeingFaded) {
                this.stopBGM();
            }
        }, duration * 1000 + 100);
    }

    stopBGM() {
        if (this.bgmFadeTimer) {
            clearTimeout(this.bgmFadeTimer);
            this.bgmFadeTimer = null;
        }
        if (this.bgmSource) {
            try {
                this.bgmSource.stop();
            } catch (e) {
                this.logger.warn('Failed to stop BGM:', e);
            }
            this.bgmSource.disconnect();
            this.bgmSource = null;
        }
    }

    playSFX(name, volume = 1.0, rate = 1.0, offset = 0) {
        if (!this.isSfxEnabled || this._isBackgroundActive()) return;
        this.resumeContext();

        // Stop any previously playing SFX to prevent overlap/crackling
        this.stopAllSFX();

        const buffer = this.buffers[name];
        if (!buffer) return;

        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;

        const gainNode = this.context.createGain();
        gainNode.gain.value = volume;

        source.connect(gainNode);
        gainNode.connect(this.sfxGainNode);

        this.activeSFXSources.push(source);
        source.onended = () => {
            const index = this.activeSFXSources.indexOf(source);
            if (index > -1) {
                this.activeSFXSources.splice(index, 1);
            }
        };

        source.start(0, offset);
    }

    stopAllSFX() {
        this.activeSFXSources.forEach((source) => {
            try {
                source.stop();
            } catch (e) {
                this.logger.warn('Failed to stop SFX:', e);
            }
        });
        this.activeSFXSources = [];
    }

    toggleBGM() {
        this.isBgmEnabled = !this.isBgmEnabled;
        persistenceService.setItem(STORAGE_KEYS.BGM_ENABLED, this.isBgmEnabled.toString());
        this.isSoundEnabled = this.isBgmEnabled || this.isSfxEnabled;
        if (!this.isBgmEnabled) {
            this.stopBGM();
        }
        return this.isBgmEnabled;
    }

    toggleSFX() {
        this.isSfxEnabled = !this.isSfxEnabled;
        persistenceService.setItem(STORAGE_KEYS.SFX_ENABLED, this.isSfxEnabled.toString());
        this.isSoundEnabled = this.isBgmEnabled || this.isSfxEnabled;
        return this.isSfxEnabled;
    }

    toggleGlobalSound() {
        this.isSoundEnabled = !this.isSoundEnabled;
        this.isBgmEnabled = this.isSoundEnabled;
        this.isSfxEnabled = this.isSoundEnabled;
        persistenceService.setItem(STORAGE_KEYS.BGM_ENABLED, this.isBgmEnabled.toString());
        persistenceService.setItem(STORAGE_KEYS.SFX_ENABLED, this.isSfxEnabled.toString());
        if (!this.isBgmEnabled) {
            this.stopBGM();
        }
        return this.isSoundEnabled;
    }
}

const soundService = new SoundService();
export { soundService };
export default SoundService;

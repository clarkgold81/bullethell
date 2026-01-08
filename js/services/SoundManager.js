import CONFIG from '../config/Config.js';
import STORAGE_KEYS from '../utils/StorageKeys.js';
import { delay } from '../utils/AsyncUtils.js';

/**
 * 사운드 관리 클래스
 * BGM과 SFX를 관리하고 Web Audio API를 통해 재생합니다.
 */
export class SoundManager {
    static instance = null;

    constructor() {
        if (SoundManager.instance) {
            return SoundManager.instance;
        }
        SoundManager.instance = this;
        // Initialize AudioContext
        // @ts-ignore
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        this.context = new AudioContext();

        this.buffers = {};
        this.bgmSource = null;

        // Settings from LocalStorage
        this.isBgmEnabled = localStorage.getItem(STORAGE_KEYS.BGM_ENABLED) !== 'false';
        this.isSfxEnabled = localStorage.getItem(STORAGE_KEYS.SFX_ENABLED) !== 'false';

        // 통합 사운드 상태 (둘 중 하나라도 켜져 있으면 ON으로 간주)
        this.isSoundEnabled = this.isBgmEnabled || this.isSfxEnabled;

        // Master Volume Gain Nodes
        this.bgmGainNode = this.context.createGain();
        // this.bgmGainNode.connect(this.context.destination); // 기존 직결 제거
        this.bgmGainNode.gain.value = 0.1; // Default BGM volume
        this.bgmVolume = 0.1; // Store default volume

        this.sfxGainNode = this.context.createGain();
        // this.sfxGainNode.connect(this.context.destination); // 기존 직결 제거
        this.sfxGainNode.gain.value = 0.3; // Default SFX volume

        // --- Sound Polishing (날카로운 소리 제거) ---

        // 1. High-shelf Filter: 고음역대(4kHz이상)를 부드럽게 깎음
        this.masterFilter = this.context.createBiquadFilter();
        this.masterFilter.type = 'highshelf';
        this.masterFilter.frequency.value = 4000; // 4000Hz 이상 대역
        this.masterFilter.gain.value = -12; // -12dB 감소 (소리를 둥글게 만듦)

        // 2. Dynamics Compressor: 갑작스런 큰 소리(피크)를 눌러줌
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
        const promises = Object.entries(CONFIG.sounds).map(async ([key, path]) => {
            try {
                const response = await fetch(path, { cache: 'no-store' });
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
                const arrayBuffer = await response.arrayBuffer();
                const audioBuffer = await this.context.decodeAudioData(arrayBuffer);
                this.buffers[key] = audioBuffer;
            } catch (error) {
                // Error silently caught
            }
        });

        await Promise.all(promises);
    }

    /**
     * Must be called from a user gesture event handler
     */
    resumeContext() {
        if (this.context.state === 'suspended') {
            console.log('[SoundManager] Resuming suspended context...');
            this.context
                .resume()
                .then(() => {
                    console.log(
                        '[SoundManager] Context resumed successfully. State:',
                        this.context.state
                    );
                })
                .catch((err) => {
                    console.error('[SoundManager] Failed to resume context:', err);
                });
        }
    }

    suspendContext() {
        if (this.context.state === 'running') {
            this.context.suspend();
        }
    }

    /**
     * 광고 시청 등을 위해 일시적으로 모든 사운드를 차단합니다.
     */
    mute() {
        this.suspendContext();
    }

    /**
     * 광고 시청 완료 후 사운드 상태를 복구합니다.
     */
    unmute() {
        if (this.isSoundEnabled) {
            this.resumeContext();
        }
    }

    playBGM(name = 'bgm', volume = null) {
        if (!this.isBgmEnabled) return;
        this.resumeContext(); // Ensure context is running

        // 볼륨 설정 (전달된 값이 있으면 사용, 없으면 기본값)
        const targetVolume = volume !== null ? volume : this.bgmVolume;

        // 이미 재생 중이고 같은 곡이면 볼륨만 조절
        if (this.bgmSource && this.buffers[name] === this.bgmSource.buffer) {
            this.setBGMVolume(targetVolume, 0.5); // 0.5초 걸쳐 부드럽게 조절
            return;
        }

        // Stop previous BGM if any
        this.stopBGM();

        const buffer = this.buffers[name];
        if (!buffer) return;

        // Reset Volume
        this.bgmGainNode.gain.cancelScheduledValues(this.context.currentTime);
        this.bgmGainNode.gain.setValueAtTime(targetVolume, this.context.currentTime);

        this.bgmSource = this.context.createBufferSource();
        this.bgmSource.buffer = buffer;
        this.bgmSource.loop = true;
        this.bgmSource.connect(this.bgmGainNode);

        try {
            this.bgmSource.start(0);
        } catch (e) {
            // Ignore if already started
        }
    }

    /**
     * BGM의 볼륨을 부드럽게 조절합니다.
     */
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

        delay(duration * 1000 + 100).then(() => {
            if (this.bgmSource) {
                this.stopBGM();
            }
        });
    }

    stopBGM() {
        if (this.bgmSource) {
            try {
                this.bgmSource.stop();
            } catch (e) {
                // Ignore if already stopped
            }
            this.bgmSource.disconnect();
            this.bgmSource = null;
        }
    }

    playSFX(name, volume = 1.0, rate = 1.0, offset = 0) {
        if (!this.isSfxEnabled) return;
        this.resumeContext();

        const buffer = this.buffers[name];
        if (!buffer) return;

        const source = this.context.createBufferSource();
        source.buffer = buffer;
        source.playbackRate.value = rate;

        // Per-sound volume control
        const gainNode = this.context.createGain();
        gainNode.gain.value = volume;

        source.connect(gainNode);
        gainNode.connect(this.sfxGainNode);

        // Track source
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
                // Ignore if already stopped
            }
        });
        this.activeSFXSources = [];
    }

    toggleBGM() {
        this.isBgmEnabled = !this.isBgmEnabled;
        localStorage.setItem(STORAGE_KEYS.BGM_ENABLED, this.isBgmEnabled.toString());

        // Sync global state
        this.isSoundEnabled = this.isBgmEnabled || this.isSfxEnabled;

        if (!this.isBgmEnabled) {
            this.stopBGM();
        }
        return this.isBgmEnabled;
    }

    toggleSFX() {
        this.isSfxEnabled = !this.isSfxEnabled;
        localStorage.setItem(STORAGE_KEYS.SFX_ENABLED, this.isSfxEnabled.toString());

        // Sync global state
        this.isSoundEnabled = this.isBgmEnabled || this.isSfxEnabled;

        return this.isSfxEnabled;
    }

    /**
     * 전체 사운드(BGM + SFX)를 한꺼번에 토글합니다.
     */
    toggleGlobalSound() {
        this.isSoundEnabled = !this.isSoundEnabled;

        this.isBgmEnabled = this.isSoundEnabled;
        this.isSfxEnabled = this.isSoundEnabled;

        localStorage.setItem(STORAGE_KEYS.BGM_ENABLED, this.isBgmEnabled.toString());
        localStorage.setItem(STORAGE_KEYS.SFX_ENABLED, this.isSfxEnabled.toString());

        if (!this.isBgmEnabled) {
            this.stopBGM();
        }

        return this.isSoundEnabled;
    }
}

export const soundManager = new SoundManager();
export default SoundManager;

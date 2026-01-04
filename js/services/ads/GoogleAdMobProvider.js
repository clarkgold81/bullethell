import { BaseAdsProvider } from './BaseAdsProvider.js';
import { soundManager } from '../SoundManager.js';
import CONFIG from '../../config/Config.js';

/**
 * Google AdMob 플랫폼 광고 제공자
 * Android Native Bridge를 통해 AdMob 광고를 관리합니다.
 */

const BRIDGE_NAME = 'AndroidAdMob';

const NATIVE_EVENTS = {
    LOADED: 'onAdLoaded',
    FAILED_TO_LOAD: 'onAdFailedToLoad',
    SHOWED: 'onAdShowedFullScreenContent',
    DISMISSED: 'onAdDismissedFullScreenContent',
    FAILED_TO_SHOW: 'onAdFailedToShowFullScreenContent',
    EARNED_REWARD: 'onUserEarnedReward'
};

export class GoogleAdMobProvider extends BaseAdsProvider {
    constructor() {
        super();
        this.bannerId = CONFIG.ads.google.bannerId;
        this.interstitialId = CONFIG.ads.google.interstitialId;

        // Concurrent Event Handling
        this._handlers = new Map(); // adType -> callback function
        this._isLoading = new Map(); // adKey -> boolean

        // Constants
        this.PRELOAD_TIMEOUT_MS = 15000; // 15초 타임아웃
        this.PRELOAD_DELAY_MS = 3000; // 광고 닫은 후 재로드 대기 시간 (리소스 해제 확보)

        // Native Bridge 설정
        this._setupNativeBridge();
    }

    get isAndroid() {
        return /android/i.test(navigator.userAgent);
    }

    _log(msg) {
        if (!this.isAndroid) return;
        super._log(msg);
    }

    _error(msg, error) {
        if (!this.isAndroid) return;
        super._error(msg, error);
    }

    _setupNativeBridge() {
        if (!this.isAndroid) return;
        window.onNativeAdEvent = (type, adType) => {
            this._log(`Native Ad Event - ${type} (${adType})`);

            // 1. 글로벌 핸들러 (showAd 등에서 사용)
            if (this._globalEventHandler) {
                this._globalEventHandler(type, adType);
            }

            // 2. 개별 타입 핸들러 (preloadAd 등에서 사용)
            if (adType && this._handlers.has(adType)) {
                this._handlers.get(adType)(type);
            }
        };
    }

    /**
     * 용도별 보상형 광고 ID 반환
     */
    getRewardedId(adUnitType = 'shield') {
        const googleAds = CONFIG.ads.google;
        switch (adUnitType) {
            case 'daily':
                return googleAds.rewardedDailyId;
            case 'name':
                return googleAds.rewardedNameId;
            case 'revive':
                return googleAds.rewardedReviveId;
            case 'shield':
                return googleAds.rewardedShieldId;
            default:
                return googleAds.rewardedShieldId;
        }
    }

    /**
     * Toast 메시지 표시
     */
    _showToast(message) {
        const toast = document.createElement('div');
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed; bottom: 10%; left: 50%; transform: translateX(-50%);
            background: rgba(0,0,0,0.8); color: white; padding: 12px 24px;
            border-radius: 24px; font-size: 16px; z-index: 100000;
            pointer-events: none; opacity: 0; transition: opacity 0.3s;
            font-family: 'Outfit', sans-serif; white-space: nowrap;
        `;
        document.body.appendChild(toast);

        requestAnimationFrame(() => {
            toast.style.opacity = '1';
        });

        setTimeout(() => {
            toast.style.opacity = '0';
            setTimeout(() => {
                if (toast.parentNode) toast.parentNode.removeChild(toast);
            }, 300);
        }, 3000);
    }

    /**
     * 광고 프리로드
     */
    async preloadAd(type, adUnitType = 'shield') {
        if (!this.isAndroid) return false;

        const adKey = this._getAdKey(type, adUnitType);

        // 이미 로딩 중이면 건너뜀
        if (this._isLoading.get(adKey)) {
            this._log(`Preload already in progress: ${adKey}`);
            return false;
        }

        this._log(`Starting preload: ${type} (${adUnitType})`);

        // 브릿지가 준비될 때까지 최대 2초 대기
        await this._waitForBridge();

        return new Promise((resolve) => {
            const adUnitId =
                type === 'rewarded' ? this.getRewardedId(adUnitType) : this.interstitialId;
            const bridge = window[BRIDGE_NAME];

            if (!bridge) {
                if (this.isAndroid) {
                    this._error(`AndroidAdMob bridge not found for preload: ${type}`);
                }
                resolve(false);
                return;
            }

            this._isLoading.set(adKey, true);
            let isResolved = false;

            // [Rate Limiting] 과도한 요청 방지 (5초 쿨다운)
            const lastRequest = this._lastRequestTimes?.get(adKey) || 0;
            const now = Date.now();
            const COOLDOWN_MS = 5000;

            if (now - lastRequest < COOLDOWN_MS) {
                this._log(
                    `Rate limit prevented request for ${adKey}. Wait ${COOLDOWN_MS / 1000}s.`
                );
                this._isLoading.set(adKey, false);
                // 쿨다운 중에는 false 반환하여 UI에서 적절히 처리하게 함
                resolve(false);
                return;
            }

            // 요청 시간 기록
            if (!this._lastRequestTimes) this._lastRequestTimes = new Map();
            this._lastRequestTimes.set(adKey, now);

            // 타임아웃 설정
            const timeoutId = setTimeout(() => {
                if (!isResolved) {
                    this._error(`Preload TIMEOUT for ${type} (${adUnitType})`);
                    this._handlers.delete(type); // 핸들러 제거
                    this._isLoading.set(adKey, false);
                    resolve(false);
                    isResolved = true;
                }
            }, this.PRELOAD_TIMEOUT_MS);

            // 핸들러 등록
            this._handlers.set(type, (event) => {
                if (isResolved) return;

                this._log(`Preload Response: ${event} for ${type}`);
                if (event === NATIVE_EVENTS.LOADED) {
                    this._preloadTimestamps.set(adKey, Date.now());
                    cleanup(true);
                } else if (event === NATIVE_EVENTS.FAILED_TO_LOAD) {
                    this._log(`Preload FAILED for ${type}`);
                    cleanup(false);
                }
            });

            const cleanup = (result) => {
                clearTimeout(timeoutId);
                isResolved = true;
                this._isLoading.set(adKey, false);
                // 성공했든 실패했든 핸들러는 유지할 필요 없음 (다음 요청 때 새로 등록)
                // 하지만 showAd 때도 이벤트를 받을 수 있어야 하므로,
                // LOADED 이후 SHOWED는 _globalEventHandler에서 처리됨.
                // 여기서는 LOADED/FAILED만 관심 있음.
                // 다만 type별로 핸들러를 맵핑했으므로, 덮어쓰기 방식으로 동작함.
                // 완료 후 삭제해도 무방 (showAd는 preloadAd를 호출하지 않고 직접 show 호출 후 globalHandler 대기)
                this._handlers.delete(type);
                resolve(result);
            };

            this._log(`Calling Native Bridge [${BRIDGE_NAME}] load: ${type}`);
            if (type === 'rewarded') bridge.loadRewarded(adUnitId);
            else bridge.loadInterstitial(adUnitId);
        });
    }

    async _waitForBridge(timeout = 2000) {
        if (window[BRIDGE_NAME]) return;
        if (!this.isAndroid) return;

        const start = Date.now();
        this._log(`Waiting for Native Bridge [${BRIDGE_NAME}]... (max ${timeout}ms)`);
        while (!window[BRIDGE_NAME] && Date.now() - start < timeout) {
            await new Promise((resolve) => setTimeout(resolve, 100));
        }

        if (window[BRIDGE_NAME]) {
            this._log(`Native Bridge [${BRIDGE_NAME}] connected after ${Date.now() - start}ms.`);
        } else {
            // Android인데도 없는 경우에만 에러 출력
            this._error(`Native Bridge [${BRIDGE_NAME}] connection TIMEOUT.`);
        }
    }

    /**
     * 보상형 광고 표시
     */
    async showRewardedAd(adUnitType = 'shield') {
        const adUnitId = this.getRewardedId(adUnitType);
        const bridge = window[BRIDGE_NAME];

        if (!bridge) {
            return this.showMockAd('보상형 광고');
        }

        // 광고가 만료되었다면 새로 로드 후 표시
        if (this._isAdExpired('rewarded', adUnitType)) {
            this._log(`Rewarded ad (${adUnitType}) expired or not loaded. Preloading first...`);
            const loaded = await this.preloadAd('rewarded', adUnitType);
            if (!loaded) {
                this._showToast('광고를 불러올 수 없습니다.');
                return false;
            }
        }

        soundManager.mute();
        let userEarnedReward = false;

        const result = await new Promise((resolve) => {
            this._globalEventHandler = (event, adType) => {
                // 현재 보여주고 있는 광고 타입인지 확인 (여기서는 타입이 'rewarded'인지 확인)
                if (adType !== 'rewarded') return;

                this._log(`Rewarded Event: ${event}`);

                if (event === NATIVE_EVENTS.SHOWED) {
                    // 광고 실제 표시됨 -> 캐시 무효화
                    this.invalidateAd('rewarded', adUnitType);
                } else if (event === NATIVE_EVENTS.EARNED_REWARD) {
                    userEarnedReward = true;
                } else if (event === NATIVE_EVENTS.DISMISSED) {
                    soundManager.unmute();
                    this._globalEventHandler = null; // 핸들러 해제
                    resolve(userEarnedReward);
                } else if (event === NATIVE_EVENTS.FAILED_TO_SHOW) {
                    soundManager.unmute();
                    this._showToast('광고를 불러올 수 없습니다.');
                    this._globalEventHandler = null; // 핸들러 해제
                    resolve(false);
                }
            };

            try {
                this._log(`Showing rewarded ad: ${adUnitType} (${adUnitId})`);
                bridge.showRewarded(adUnitId);
            } catch (e) {
                this._error('Native Bridge Error', e);
                soundManager.unmute();
                this._showToast('광고를 불러올 수 없습니다.');
                this._globalEventHandler = null;
                resolve(false);
            }
        });

        // 다음 광고 프리로드 (지연 실행)
        // Webview/MediaCodec 리소스 해제를 위해 약간의 지연 시간을 둠
        setTimeout(() => {
            this.preloadAd('rewarded', adUnitType);
        }, this.PRELOAD_DELAY_MS);

        return result;
    }

    /**
     * 전면 광고 표시
     */
    async showInterstitialAd() {
        const bridge = window[BRIDGE_NAME];

        if (!bridge) {
            return this.showMockAd('전면 광고');
        }

        // 광고가 만료되었다면 새로 로드 후 표시
        if (this._isAdExpired('interstitial')) {
            this._log('Interstitial ad expired or not loaded. Preloading first...');
            const loaded = await this.preloadAd('interstitial');
            if (!loaded) {
                this._showToast('광고를 불러올 수 없습니다.');
                return false;
            }
        }

        soundManager.mute();

        const result = await new Promise((resolve) => {
            this._globalEventHandler = (event, adType) => {
                if (adType !== 'interstitial') return;

                this._log(`Interstitial Event: ${event}`);

                if (event === NATIVE_EVENTS.SHOWED) {
                    // 광고 표시됨 -> 캐시 무효화
                    this.invalidateAd('interstitial');
                } else if (event === NATIVE_EVENTS.DISMISSED) {
                    soundManager.unmute();
                    this._globalEventHandler = null;
                    resolve(true);
                } else if (event === NATIVE_EVENTS.FAILED_TO_SHOW) {
                    soundManager.unmute();
                    this._showToast('광고를 불러올 수 없습니다.');
                    this._globalEventHandler = null;
                    resolve(false);
                }
            };

            try {
                bridge.showInterstitial();
            } catch (e) {
                this._error('Native Bridge Error', e);
                soundManager.unmute();
                this._showToast('광고를 불러올 수 없습니다.');
                this._globalEventHandler = null; // 핸들러 해제
                resolve(false);
            }
        });

        // 다음 광고 프리로드 (지연 실행)
        // 리소스 충돌 방지
        setTimeout(() => {
            this.preloadAd('interstitial');
        }, this.PRELOAD_DELAY_MS);

        return result;
    }

    /**
     * 배너 광고 표시
     */
    async showBanner() {
        if (!this.isAndroid) return;
        await this._waitForBridge();
        this._log(`Requesting banner ad: ${this.bannerId}`);

        const bridge = window.AndroidAdMob;
        if (bridge && bridge.showBanner) {
            try {
                bridge.showBanner(this.bannerId);
                this._log('Banner show request sent to native');
            } catch (error) {
                this._error('Failed to show banner', error);
            }
        } else {
            this._log('AndroidAdMob.showBanner not available');
        }
    }

    /**
     * 배너 광고 숨기기
     */
    async hideBanner() {
        if (!this.isAndroid) return;
        await this._waitForBridge();
        this._log('Hiding banner ad');

        const bridge = window.AndroidAdMob;
        if (bridge && bridge.hideBanner) {
            try {
                bridge.hideBanner();
                this._log('Banner hide request sent to native');
            } catch (error) {
                this._error('Failed to hide banner', error);
            }
        }
    }
}

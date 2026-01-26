import { BaseAdsProvider } from './BaseAdsProvider.js';
import { soundService } from '../../services/SoundService.js';
import CONFIG from '../../config/Config.js';
import { AdPolicy } from '../../config/Constants.js';
import { delay } from '../../utils/AsyncUtils.js';
import UIHelper from '../../ui/utils/UIHelper.js';
import { localization } from '../../config/Localization.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import { AnalyticsEvents } from '../../config/Constants.js';
import { debugLogger } from '../../utils/DebugLogger.js';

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
        this.rewardedId = CONFIG.ads.google.rewardedId;

        // Concurrent Event Handling
        this._handlers = new Map(); // adType -> callback function
        this._loadingPromises = new Map(); // adKey -> Promise<boolean>

        // Constants
        this.PRELOAD_TIMEOUT_MS = 15000; // 15초 타임아웃
        this.PRELOAD_DELAY_MS = 3000; // 광고 닫은 후 재로드 대기 시간 (리소스 해제 확보)
        this.RETRY_DELAY_MS = 30 * 1000; // 로드 실패 시 재시도 대기 시간 30초

        // Native Bridge 설정
        this._setupNativeBridge();
    }

    /**
     * 초기화: 핵심 광고 프리로드 시작
     */
    async init() {
        if (!this.isAndroid) return;

        this._log('Starting initial preload...');
        // 브릿지 연결 대기 후 로드
        await this._waitForBridge(3000);

        try {
            // [Fix] MediaCodec 리소스 절약을 위해 최소한의 필수 광고만 프리로드
            // 1. 가장 급하고 중요한 '부활(revive)' 광고 우선 로드
            this._log('Sequentially preloading ads... (1/2: Revive)');
            await this.preloadAd('rewarded', 'revive');
            await delay(1000); // 리소스 안정화 대기

            // 2. 전면 광고 로드 (게임 오버 시점)
            this._log('Sequentially preloading ads... (2/2: Interstitial)');
            await this.preloadAd('interstitial');

            // Note: 'shield' 광고 등은 버튼 클릭 시 로드 (JIT)
        } catch (e) {
            this._error('Initial preload sequence failed', e);
        }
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
        return this.rewardedId;
    }

    /**
     * 광고 프리로드
     */
    async preloadAd(type, adUnitType = 'shield') {
        if (!this.isAndroid) return false;

        const adKey = this._getAdKey(type, adUnitType);

        if (this._loadingPromises.has(adKey)) {
            this._log(`Preload already in progress: ${adKey}. Waiting for existing promise...`);
            return this._loadingPromises.get(adKey);
        }

        this._log(`Starting preload: ${type} (${adUnitType})`);

        // 브릿지가 준비될 때까지 최대 2초 대기
        await this._waitForBridge();

        const loadPromise = new Promise((resolve) => {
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

            let isResolved = false;

            // [Rate Limiting] 과도한 요청 방지 (5초 쿨다운)
            const lastRequest = this._lastRequestTimes?.get(adKey) || 0;
            const now = Date.now();
            const COOLDOWN_MS = 5000;

            if (now - lastRequest < COOLDOWN_MS) {
                this._log(
                    `Rate limit prevented request for ${adKey}. Wait ${COOLDOWN_MS / 1000}s.`
                );
                resolve(false);
                return;
            }

            // 실패 기록 확인 (30초 재시도 제한)
            const lastFail = this._lastFailTimes?.get(adKey) || 0;
            if (now - lastFail < this.RETRY_DELAY_MS) {
                const waitSec = Math.ceil((this.RETRY_DELAY_MS - (now - lastFail)) / 1000);
                this._log(`Load failed recently for ${adKey}. Retrying in ${waitSec}s.`);
                resolve(false);
                return;
            }

            // 요청 시간 기록
            if (!this._lastRequestTimes) this._lastRequestTimes = new Map();
            this._lastRequestTimes.set(adKey, now);

            // 타임아웃 설정
            delay(this.PRELOAD_TIMEOUT_MS).then(() => {
                if (!isResolved) {
                    this._error(`Preload TIMEOUT for ${type} (${adUnitType})`);
                    this._handlers.delete(type); // 핸들러 제거
                    resolve(false);
                    isResolved = true;
                }
            });

            // 핸들러 등록
            this._handlers.set(type, (event) => {
                if (isResolved) return;

                this._log(`Preload Response: ${event} for ${type}`);
                if (event === NATIVE_EVENTS.LOADED) {
                    this._preloadTimestamps.set(adKey, Date.now());
                    cleanup(true);
                } else if (event === NATIVE_EVENTS.FAILED_TO_LOAD) {
                    this._log(`Preload FAILED for ${type}`);
                    if (!this._lastFailTimes) this._lastFailTimes = new Map();
                    this._lastFailTimes.set(adKey, Date.now());
                    cleanup(false);
                }
            });

            const cleanup = (result) => {
                isResolved = true;
                this._handlers.delete(type);
                resolve(result);
            };

            this._log(`Calling Native Bridge [${BRIDGE_NAME}] load: ${type}`);
            if (type === 'rewarded') bridge.loadRewarded(adUnitId);
            else bridge.loadInterstitial(adUnitId);
        });

        this._loadingPromises.set(adKey, loadPromise);

        try {
            return await loadPromise;
        } finally {
            this._loadingPromises.delete(adKey);
        }
    }

    async _waitForBridge(timeout = 2000) {
        if (window[BRIDGE_NAME]) return;
        if (!this.isAndroid) return;

        const start = Date.now();
        this._log(`Waiting for Native Bridge [${BRIDGE_NAME}]... (max ${timeout}ms)`);
        while (!window[BRIDGE_NAME] && Date.now() - start < timeout) {
            await delay(100);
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
    async showRewardedAd(adUnitType = 'shield', onShow) {
        await this._waitForBridge();
        const adUnitId = this.getRewardedId(adUnitType);
        const bridge = window[BRIDGE_NAME];

        if (!bridge) {
            UIHelper.hideLoadingOverlay();
            if (onShow) onShow(); // Mock에서도 표시된 것으로 간주 ? or after delay?
            return this.showMockAd('보상형 광고');
        }

        // 광고가 만료되었다면 새로 로드 후 표시
        if (this._isAdExpired('rewarded', adUnitType)) {
            this._log(`Rewarded ad (${adUnitType}) expired or not loaded. Preloading first...`);
            let loaded = await this.preloadAd('rewarded', adUnitType); // use let
            const isStrict = AdPolicy.STRICT_TYPES.includes(adUnitType);
            if (!loaded) {
                this._log(`[Google] Ad '${adUnitType}' not ready. Attempting JIT load...`);

                // JIT Load Attempt
                loaded = await this.preloadAd('rewarded', adUnitType);

                if (!loaded) {
                    // Second attempt failed
                    const isStrict = AdPolicy.STRICT_TYPES.includes(adUnitType);
                    if (isStrict) {
                        this._log(`[Google] JIT Load Failed for strict type (${adUnitType}).`);
                        if (UIHelper && localization) {
                            UIHelper.showToast(localization.get('msg_ad_failed'));
                        }
                        UIHelper.hideLoadingOverlay();
                        return false;
                    } else {
                        this._log(`[Google] JIT failed but non-strict. Showing Mock.`);
                        UIHelper.hideLoadingOverlay();
                        if (onShow) onShow();
                        return this.showMockAd(`보상형 광고(${adUnitType})`);
                    }
                } else {
                    this._log(`[Google] JIT Load Success. Showing ad...`);
                }
            }
        }

        soundService.mute();
        let userEarnedReward = false;

        const result = await new Promise((resolve) => {
            let resolved = false;

            this._globalEventHandler = (event, adType) => {
                // 현재 보여주고 있는 광고 타입인지 확인 (여기서는 타입이 'rewarded'인지 확인)
                if (adType !== 'rewarded' || resolved) return;

                this._log(`Rewarded Event: ${event} (Current Earned State: ${userEarnedReward})`);
                debugLogger.log(
                    `[GoogleAdMob] Rewarded Event: ${event} | Earned: ${userEarnedReward}`,
                    'info'
                );

                if (event === NATIVE_EVENTS.SHOWED) {
                    // 광고 실제 표시됨 -> 캐시 무효화
                    debugLogger.log('[GoogleAdMob] Ad SHOWED event received', 'success');
                    UIHelper.hideLoadingOverlay();
                    this.invalidateAd('rewarded', adUnitType);
                    if (onShow) onShow(); // [추가] 광고 표시 시작 콜백
                } else if (event === NATIVE_EVENTS.EARNED_REWARD) {
                    this._log(`[Reward Success] User earned reward for ${adUnitType}`);
                    debugLogger.log(
                        `[GoogleAdMob] EARNED_REWARD event received for ${adUnitType}`,
                        'success'
                    );
                    AnalyticsService.logEvent(AnalyticsEvents.AD_COMPLETE, {
                        ad_type: 'rewarded',
                        placement: adUnitType,
                        result: 'earned'
                    });
                    userEarnedReward = true;

                    // [FIX] WebView 파괴 문제 방지: EARNED_REWARD 즉시 resolve
                    // DISMISSED 이벤트를 기다리지 않고 바로 성공 처리
                    if (!resolved) {
                        debugLogger.log(
                            '[GoogleAdMob] Resolving immediately after EARNED_REWARD',
                            'success'
                        );
                        resolved = true;
                        soundService.unmute();
                        this._globalEventHandler = null;
                        resolve(true);
                    }
                } else if (event === NATIVE_EVENTS.DISMISSED) {
                    this._log(`[Ad Dismissed] Reward status before resolve: ${userEarnedReward}`);
                    debugLogger.log(
                        `[GoogleAdMob] Ad DISMISSED | Final earned status: ${userEarnedReward}`,
                        userEarnedReward ? 'success' : 'warn'
                    );

                    // 이미 EARNED_REWARD로 resolve되었으면 무시
                    if (!resolved) {
                        resolved = true;
                        soundService.unmute();
                        this._globalEventHandler = null;
                        resolve(userEarnedReward);
                    }
                } else if (event === NATIVE_EVENTS.FAILED_TO_SHOW) {
                    this._error(`[Ad FailedToShow] Ad failed to show for ${adUnitType}`);
                    debugLogger.log(`[GoogleAdMob] Ad FAILED_TO_SHOW for ${adUnitType}`, 'error');
                    resolved = true;
                    soundService.unmute();
                    UIHelper.hideLoadingOverlay();
                    this._globalEventHandler = null; // 핸들러 해제
                    resolve(false);
                }
            };

            try {
                this._log(`Showing rewarded ad: ${adUnitType} (${adUnitId})`);
                AnalyticsService.logEvent(AnalyticsEvents.AD_REQUEST, {
                    ad_type: 'rewarded',
                    placement: adUnitType
                });
                bridge.showRewarded(adUnitId);
            } catch (e) {
                this._error('Native Bridge Error', e);
                soundService.unmute();
                UIHelper.hideLoadingOverlay();

                this._globalEventHandler = null;
                resolve(false);
            }
        });

        // 다음 광고 프리로드 (지연 실행)
        delay(this.PRELOAD_DELAY_MS).then(() => {
            this.preloadAd('rewarded', adUnitType);
        });

        return result;
    }

    /**
     * 전면 광고 표시
     */
    async showInterstitial() {
        await this._waitForBridge();
        const bridge = window[BRIDGE_NAME];

        if (!bridge) {
            UIHelper.hideLoadingOverlay();
            return this.showMockAd('전면 광고');
        }

        // 광고가 만료되었다면 새로 로드 후 표시
        if (this._isAdExpired('interstitial')) {
            this._log('Interstitial ad expired or not loaded. Preloading first...');
            const loaded = await this.preloadAd('interstitial');
            if (!loaded) {
                UIHelper.hideLoadingOverlay();
                return false;
            }
        }

        soundService.mute();

        const result = await new Promise((resolve) => {
            let resolved = false;

            // 실행 타임아웃 (30초)
            const timeoutId = setTimeout(() => {
                if (!resolved) {
                    this._log('Interstitial Show Timeout');
                    resolved = true;
                    soundService.unmute();
                    UIHelper.hideLoadingOverlay();
                    this._globalEventHandler = null;
                    resolve(false);
                }
            }, 30000);

            this._globalEventHandler = (event, adType) => {
                if (adType !== 'interstitial' || resolved) return;

                this._log(`Interstitial Event: ${event}`);

                if (event === NATIVE_EVENTS.SHOWED) {
                    // 광고 표시됨 -> 캐시 무효화
                    UIHelper.hideLoadingOverlay();
                    this.invalidateAd('interstitial');
                    AnalyticsService.logEvent(AnalyticsEvents.AD_COMPLETE, {
                        ad_type: 'interstitial',
                        placement: 'game_over'
                    });
                } else if (event === NATIVE_EVENTS.DISMISSED) {
                    resolved = true;
                    clearTimeout(timeoutId);
                    soundService.unmute();
                    this._globalEventHandler = null;
                    resolve(true);
                } else if (event === NATIVE_EVENTS.FAILED_TO_SHOW) {
                    resolved = true;
                    clearTimeout(timeoutId);
                    soundService.unmute();
                    UIHelper.hideLoadingOverlay();

                    this._globalEventHandler = null;
                    resolve(false);
                }
            };

            try {
                AnalyticsService.logEvent(AnalyticsEvents.AD_REQUEST, {
                    ad_type: 'interstitial',
                    placement: 'game_over'
                });
                bridge.showInterstitial();
            } catch (e) {
                this._error('Native Bridge Error', e);
                soundService.unmute();

                this._globalEventHandler = null; // 핸들러 해제
                resolve(false);
            }
        });

        // 다음 광고 프리로드 (지연 실행)
        // 리소스 충돌 방지
        delay(this.PRELOAD_DELAY_MS).then(() => {
            this.preloadAd('interstitial');
        });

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

export default GoogleAdMobProvider;

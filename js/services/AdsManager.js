import CONFIG from '../config/Config.js';
import { SoundKeys, AnalyticsEvents, AdPolicy } from '../config/Constants.js';
import { TossAdsProvider } from './ads/TossAdsProvider.js';
import { GoogleAdMobProvider } from './ads/GoogleAdMobProvider.js';
import AnalyticsManager from './AnalyticsManager.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import { localization } from '../config/Localization.js';
import { delay } from '../utils/AsyncUtils.js';
import gsap from 'gsap';

/**
 * 광고 관리 파사드 클래스
 * 플랫폼에 맞는 광고 제공자를 선택하여 통합 인터페이스를 제공합니다.
 */

export class AdsManager {
    static instance = null;

    constructor() {
        if (AdsManager.instance) {
            return AdsManager.instance;
        }
        AdsManager.instance = this;

        this.platform = CONFIG.PLATFORM;
        this.loadingOverlay = null;
        this.currentToast = null; // 현재 표시 중인 토스트 추적

        // 플랫폼에 맞는 Provider 선택
        if (this.platform === 'TOSS') {
            this._log('Initializing Toss Ads Provider');
            this.provider = new TossAdsProvider();
        } else if (this.platform === 'GOOGLE') {
            this._log('Initializing Google AdMob Provider');
            this.provider = new GoogleAdMobProvider();
        } else {
            // WEB 개발 환경 - Mock Provider 사용
            this._log('Using Mock Ads Provider (Web Dev)');
            this.provider = new MockAdsProvider();
        }

        // 초기 광고 프리로드 실행 (전면 광고는 기본으로 진행)
        this.preloadAd('interstitial');
        this.checkAndPreloadDailyOrShield();

        this._log(`AdsManager initialized for ${this.platform}`);
    }

    /**
     * 현재 게임 컨텍스트에 맞는 광고를 지능적으로 프리로드합니다.
     * @param {string} context 'home' | 'game_start'
     */
    async updateContextualPreload(context) {
        this._log(`Updating contextual preload for: ${context}`);

        if (context === 'game_start') {
            // 게임이 시작되면 나중에 죽을 때를 대비해 '부활' 광고를 미리 로드합니다.
            await this.preloadAd('rewarded', 'revive');
        } else {
            // 홈 화면으로 돌아오면 기본 보상형 광고를 로드합니다.
            // 이때 일일 보상이 가능한지 체크하여 daily 또는 shield를 선택합니다.
            await this.checkAndPreloadDailyOrShield();
        }
    }

    /**
     * 일일 보상 가능 여부에 따라 daily 또는 shield 광고를 프리로드합니다.
     */
    async checkAndPreloadDailyOrShield() {
        // DailyRewardManager 등을 통해 상태를 체크해야 합니다.
        // 현재는 간단히 shield를 기본으로 하되 daily 체크 로직을 넣을 자리를 마련합니다.
        let targetType = 'shield';

        try {
            // 예시: localStorage나 별도 매니저를 통해 체크
            const lastClaim = localStorage.getItem('last_daily_reward_claim');
            const now = Date.now();
            const oneDay = 24 * 60 * 60 * 1000;

            if (!lastClaim || now - parseInt(lastClaim) > oneDay) {
                targetType = 'daily';
                this._log('Daily reward available, preloading daily ad');
            } else {
                this._log('Daily reward already claimed, preloading shield ad');
            }
        } catch (e) {
            targetType = 'shield';
        }

        await this.preloadAd('rewarded', targetType);
    }

    _log(msg) {
        console.log(`[AdsManager] ${msg}`);
    }

    /**
     * 광고 프리로드
     */
    async preloadAd(type, adUnitType = 'shield') {
        return this.provider.preloadAd(type, adUnitType);
    }

    /**
     * 토스트 메시지 표시
     */
    showToast(message) {
        // 기존 토스트 제거
        if (this.currentToast) {
            gsap.killTweensOf(this.currentToast);
            if (this.currentToast.parentNode) {
                this.currentToast.parentNode.removeChild(this.currentToast);
            }
            this.currentToast = null;
        }

        const toast = document.createElement('div');
        toast.className = 'ad-toast';
        toast.innerHTML = message;
        toast.style.cssText = `
            position: fixed; bottom: 100px; left: 50%; transform: translateX(-50%);
            background: rgba(0, 0, 0, 0.85); color: white; padding: 14px 36px;
            border-radius: 30px; z-index: 100000; font-size: 14px;
            pointer-events: none; border: 1px solid rgba(255,255,255,0.2);
            box-shadow: 0 4px 15px rgba(0,0,0,0.5);
            font-family: sans-serif;
            text-align: center;
            min-width: 280px;
        `;

        this.currentToast = toast;
        document.body.appendChild(toast);

        // GSAP 애니메이션: fade-in
        gsap.fromTo(
            toast,
            {
                opacity: 0,
                y: 20
            },
            {
                opacity: 1,
                y: 0,
                duration: 0.3,
                ease: 'power2.out'
            }
        );

        // 3초 후 fade-out 후 제거
        gsap.delayedCall(3, () => {
            gsap.to(toast, {
                opacity: 0,
                y: -20,
                duration: 0.3,
                ease: 'power2.in',
                onComplete: () => {
                    if (toast.parentNode) toast.parentNode.removeChild(toast);
                    if (this.currentToast === toast) {
                        this.currentToast = null;
                    }
                }
            });
        });
    }

    /**
     * 보상형 광고 표시 (로딩 오버레이 포함)
     */
    async showRewardedAd(adUnitType = 'shield') {
        // [Cooldown Check]
        if (this.cooldownEndTime && Date.now() < this.cooldownEndTime) {
            this._log('Ad request blocked by cooldown.');
            this.showToast(localization.get('msg_wait_seconds') || '잠시 후 다시 시도해주세요.');
            return false;
        }

        if (this.isShowingAd) {
            this._log('Ad is already showing. Ignoring request.');
            return false;
        }

        this.isShowingAd = true;
        this._createLoadingOverlay();
        AnalyticsManager.logEvent(AnalyticsEvents.AD_REQUEST, {
            ad_type: 'rewarded',
            ad_unit: adUnitType
        });

        try {
            const adActuallySeen = await this.provider.showRewardedAd(adUnitType);
            let result = adActuallySeen;

            // [Modified] Strict Type Policy
            // shield/revive는 광고 시청 필수. 그 외(Daily 등)는 No Fill(실패)시에도 보상 지급.
            if (!adActuallySeen) {
                // [Cooldown Set] 실패 시 10초 쿨다운
                this.cooldownEndTime = Date.now() + 10000;
                this._log('Ad not ready. Setting 10s cooldown.');

                if (!AdPolicy.STRICT_TYPES.includes(adUnitType)) {
                    this._log(
                        `Ad failed/cancelled for lenient type '${adUnitType}'. Granting reward anyway.`
                    );
                    result = true;
                } else {
                    this._log(`Ad failed for strict type '${adUnitType}'. Showing toast.`);
                    this.showToast(localization.get('msg_ad_failed'));
                    result = false;
                }
            }

            // 실제 광고 시청 완료 시에만 외부 분석 및 DB 통계 로그 기록
            if (adActuallySeen) {
                AnalyticsManager.logEvent(AnalyticsEvents.AD_COMPLETE, {
                    ad_type: 'rewarded',
                    ad_unit: adUnitType
                });

                // DB 통계를 위한 서버 로그 기록 (ECONOMY 카테고리)
                if (supabaseManager.logger) {
                    supabaseManager.logger.log(
                        'ECONOMY',
                        `AD_${adUnitType.toUpperCase()}_COMPLETE`,
                        {
                            ad_type: 'rewarded',
                            ad_unit: adUnitType
                        }
                    );
                }
            }

            return result;
        } catch (e) {
            // Exception handling with same policy
            if (!AdPolicy.STRICT_TYPES.includes(adUnitType)) {
                this._log(`Ad exception for lenient type '${adUnitType}'. Granting reward anyway.`);
                return true;
            }

            console.warn('[AdsManager] Ad failed:', e);
            // [Cooldown Set] 에러 시에도 10초 쿨다운
            this.cooldownEndTime = Date.now() + 10000;
            this.showToast(localization.get('msg_ad_failed'));
            return false;
        } finally {
            this._removeLoadingOverlay();
            // 약간의 쿨타임 후 플래그 해제 (실수/더블클릭 방지)
            delay(500).then(() => {
                this.isShowingAd = false;
            });
        }
    }

    /**
     * 전면 광고 표시 (로딩 오버레이 포함)
     */
    async showInterstitialAd() {
        if (this.isShowingAd) {
            this._log('Ad is already showing. Ignoring request.');
            return false;
        }

        this.isShowingAd = true;
        this._createLoadingOverlay();
        AnalyticsManager.logEvent(AnalyticsEvents.AD_REQUEST, {
            ad_type: 'interstitial',
            ad_unit: 'interstitial'
        });

        try {
            const result = await this.provider.showInterstitialAd();
            if (result) {
                AnalyticsManager.logEvent(AnalyticsEvents.AD_COMPLETE, {
                    ad_type: 'interstitial',
                    ad_unit: 'interstitial'
                });

                // DB 통계를 위한 서버 로그 기록 (ECONOMY 카테고리)
                if (supabaseManager.logger) {
                    supabaseManager.logger.log('ECONOMY', 'AD_INTERSTITIAL_COMPLETE', {
                        ad_type: 'interstitial',
                        ad_unit: 'interstitial'
                    });
                }
            } else {
                this.showToast(localization.get('msg_ad_failed'));
            }
            return result;
        } catch (e) {
            this.showToast(localization.get('msg_ad_failed'));
            return false;
        } finally {
            this._removeLoadingOverlay();
            // 약간의 쿨타임 후 플래그 해제
            delay(500).then(() => {
                this.isShowingAd = false;
            });
        }
    }

    /**
     * 배너 광고 표시
     */
    showBanner() {
        this.provider.showBanner();
    }

    /**
     * 배너 광고 숨기기
     */
    hideBanner() {
        this.provider.hideBanner();
    }

    // ===== UI Helper Methods =====

    _createLoadingOverlay() {
        if (this.loadingOverlay) return;

        this.loadingOverlay = document.createElement('div');
        this.loadingOverlay.id = 'ad-loading-overlay';
        this.loadingOverlay.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(3, 3, 8, 0.7); z-index: 99998;
            display: flex; justify-content: center; align-items: center;
            backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        `;

        // 게임 로딩 화면과 동일한 스피너 구조
        this.loadingOverlay.innerHTML = `
            <div class="loader-container">
                <div class="loader-core"></div>
                <div class="loader-orbit">
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                </div>
                <div class="loader-orbit loader-orbit-inner">
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                </div>
            </div>
        `;

        document.body.appendChild(this.loadingOverlay);

        // Start Animations
        const core = this.loadingOverlay.querySelector('.loader-core');
        const orbit = this.loadingOverlay.querySelector('.loader-orbit:not(.loader-orbit-inner)');
        const orbitInner = this.loadingOverlay.querySelector('.loader-orbit-inner');

        if (core) {
            gsap.to(core, {
                scale: 1.1,
                opacity: 1,
                duration: 1,
                repeat: -1,
                yoyo: true,
                ease: 'power1.inOut'
            });
        }

        if (orbit) {
            gsap.to(orbit, {
                rotation: 360,
                duration: 1,
                repeat: -1,
                ease: 'none'
            });
        }

        if (orbitInner) {
            gsap.to(orbitInner, {
                rotation: -360,
                duration: 1.5,
                repeat: -1,
                ease: 'none'
            });
        }
    }

    _removeLoadingOverlay() {
        if (this.loadingOverlay) {
            // Kill all GSAP animations inside the overlay
            gsap.killTweensOf(this.loadingOverlay.querySelectorAll('*'));

            if (this.loadingOverlay.parentNode) {
                this.loadingOverlay.parentNode.removeChild(this.loadingOverlay);
            }
            this.loadingOverlay = null;
        }
    }
}

/**
 * Mock 광고 제공자 (웹 개발 환경용)
 */
class MockAdsProvider {
    async preloadAd() {
        return true;
    }

    async showRewardedAd() {
        await delay(1000);
        console.log('[MockAds] Rewarded ad simulated - auto success');
        return true;
    }

    async showInterstitialAd() {
        await delay(1000);
        console.log('[MockAds] Interstitial ad simulated - auto success');
        return true;
    }

    showBanner() {
        console.log('[MockAds] Banner not available in web dev environment');
    }

    hideBanner() {
        console.log('[MockAds] Banner not available in web dev environment');
    }
}

export const adsManager = new AdsManager();
export default AdsManager;

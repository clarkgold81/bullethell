import { BaseAdsProvider } from './BaseAdsProvider.js';
import { GoogleAdMob } from '@apps-in-toss/web-framework';
import { soundManager } from '../SoundManager.js';
import { SoundKeys, AdPolicy } from '../../config/Constants.js';
import CONFIG from '../../config/Config.js';
import { delay } from '../../utils/AsyncUtils.js';
import UIHelper from '../../utils/UIHelper.js';
import { localization } from '../../config/Localization.js';

/**
 * Toss 플랫폼 광고 제공자
 * Toss 앱 환경에서 GoogleAdMob SDK를 통해 광고를 관리합니다.
 */
export class TossAdsProvider extends BaseAdsProvider {
    constructor() {
        super();
        // 인터스티셜 ID 설정
        this.interstitialId = CONFIG.ads.toss.interstitialId;

        // 보상형 ID 설정 (Config에서 매핑)
        this.rewardedIds = {
            daily: CONFIG.ads.toss.rewardedDailyId,
            name: CONFIG.ads.toss.rewardedNameId,
            revive: CONFIG.ads.toss.rewardedReviveId,
            shield: CONFIG.ads.toss.rewardedShieldId
        };

        this.adLoadPromises = new Map();
        this._lastFailTimes = new Map();
        this.RETRY_DELAY_MS = 30 * 1000; // 로드 실패 시 재시도 대기 시간 30초

        this._log(`Initializing Provider - I:${this.interstitialId}`);
    }

    /**
     * 초기화: 핵심 광고 프리로드 시작
     */
    async init() {
        this._log('Starting initial preload...');
        // SDK 안정화를 위해 약간의 지연 후 로드
        await delay(100);

        // 전면 광고 프리로드
        this.preloadAd('interstitial');

        // 자주, 급하게 쓰이는 보상형 광고 프리로드 (부활, 실드)
        this.preloadAd('rewarded', 'revive');
        this.preloadAd('rewarded', 'shield');

        // 일일 보상은 상대적으로 덜 급하므로 천천히
        setTimeout(() => this.preloadAd('rewarded', 'daily'), 2000);
    }

    /**
     * 광고 로드 (공통)
     */
    _loadAd(type, adUnitType) {
        const adGroupId =
            type === 'interstitial' ? this.interstitialId : this.rewardedIds[adUnitType];
        const key = this._getAdKey(type, adUnitType);

        if (!adGroupId) {
            this._error(`adGroupId is empty for ${key}!`);
            return Promise.resolve(false);
        }

        // 이미 로딩 중인 프로미스가 있다면 그것을 반환 (중복 로드 방지)
        if (this.adLoadPromises.has(key)) {
            return this.adLoadPromises.get(key);
        }

        // 실패 기록 확인 (30초 재시도 제한)
        const now = Date.now();
        const lastFail = this._lastFailTimes.get(key) || 0;
        if (now - lastFail < this.RETRY_DELAY_MS) {
            const waitSec = Math.ceil((this.RETRY_DELAY_MS - (now - lastFail)) / 1000);
            this._log(`Load failed recently for ${key}. Retrying in ${waitSec}s.`);
            return Promise.resolve(false);
        }

        const loadPromise = new Promise((resolve) => {
            let supported = false;
            let resolved = false;

            // 로드 타임아웃 (15초)
            const timeoutId = setTimeout(() => {
                if (!resolved) {
                    this._log(`Load Timeout for ${key}`);
                    resolved = true;
                    resolve(false);
                }
            }, 15000);
            try {
                // SDK 객체 및 메서드 존재 여부 안전 확인
                if (
                    typeof GoogleAdMob !== 'undefined' &&
                    GoogleAdMob?.loadAppsInTossAdMob &&
                    typeof GoogleAdMob.loadAppsInTossAdMob.isSupported === 'function'
                ) {
                    supported = GoogleAdMob.loadAppsInTossAdMob.isSupported();
                    this._log(`Checking SDK Support for ${key}: ${supported}`);
                } else {
                    // 로컬 환경 등 SDK가 없는 경우 (에러 로그 없이 조용히 넘어감)
                    supported = false;
                }
            } catch (e) {
                this._error('Error checking isSupported', e.message);
                supported = false;
            }

            if (supported !== true) {
                this._log(`SDK not supported in this environment (ID: ${key})`);
                resolve(false);
                return;
            }

            try {
                const cleanup = GoogleAdMob.loadAppsInTossAdMob({
                    options: {
                        adGroupId: adGroupId
                    },
                    onEvent: (event) => {
                        this._log(`Load Event - ${event.type} (${key})`);
                        if (event.type === 'loaded') {
                            this._preloadTimestamps.set(key, Date.now()); // 로드 시점 기록
                            if (typeof cleanup === 'function') cleanup();
                            if (!resolved) {
                                resolved = true;
                                clearTimeout(timeoutId);
                                resolve(true);
                            }
                        }
                    },
                    onError: (error) => {
                        this._error(`Load Failed for ${key}`, error);
                        this._lastFailTimes.set(key, Date.now());
                        if (typeof cleanup === 'function') cleanup();
                        if (!resolved) {
                            resolved = true;
                            clearTimeout(timeoutId);
                            resolve(false);
                        }
                    }
                });
            } catch (e) {
                this._error('SDK Error during load', e.message);
                resolve(false);
            }
        });

        // 결과와 상관없이 로드 상태 관리
        this.adLoadPromises.set(key, loadPromise);
        return loadPromise;
    }

    /**
     * 광고 프리로드
     */
    async preloadAd(type, adUnitType = 'shield') {
        return this._loadAd(type, adUnitType);
    }

    /**
     * 광고 실행 (Show)
     */
    _executeShowAd(adGroupId, type, adUnitType) {
        return new Promise((resolve) => {
            let resolved = false;
            let rewardEarned = false; // 보상 획득 여부 추적용

            // 부활/실드는 광고 실패 시 보상을 주지 않는 엄격한 정책 적용. 전면 광고도 노출 실패 시 카운터 유지를 위해 strict 처리.
            const isStrict =
                type === 'interstitial' ||
                (type === 'rewarded' && AdPolicy.STRICT_TYPES.includes(adUnitType));

            // 실행 타임아웃 (30초)
            const timeoutId = setTimeout(() => {
                if (!resolved) {
                    this._log(`${type} Show Timeout`);
                    resolved = true;
                    soundManager.unmute();
                    UIHelper.hideLoadingOverlay();
                    resolve(!isStrict);
                }
            }, 30000);

            soundManager.mute();

            try {
                const cleanup = GoogleAdMob.showAppsInTossAdMob({
                    options: {
                        adGroupId: adGroupId
                    },
                    onEvent: (event) => {
                        this._log(`${type} Show Event - ${event.type}`);

                        switch (event.type) {
                            case 'requested':
                                this._log('광고 보여주기 요청 완료');
                                break;
                            case 'clicked':
                                this._log('광고 클릭');
                                break;
                            case 'impression':
                                this._log('광고 노출');
                                break;
                            case 'show':
                                this._log('광고 컨텐츠 보여졌음 -> 캐시 무효화');
                                this.invalidateAd(type, adUnitType);
                                UIHelper.hideLoadingOverlay();
                                break;
                            case 'userEarnedReward':
                                this._log(`광고 보상 조건 충족: ${event.data?.unitType}`);
                                rewardEarned = true; // 보상은 얻었지만 아직 창이 열려있음 (대기)
                                break;
                            case 'dismissed':
                            case 'failedToShow':
                                const isFailure = event.type === 'failedToShow';
                                this._log(
                                    `광고 종료 시점 (${event.type}) - 보상 획득 여부: ${rewardEarned}`
                                );

                                if (isFailure) {
                                    this._log(
                                        `광고 보여주기 실패 (${event.type}) [Strict: ${isStrict}] -> ${
                                            isStrict ? '보상 미지급' : 'Free Pass 보상 지급'
                                        }`
                                    );
                                }

                                if (typeof cleanup === 'function') cleanup();
                                soundManager.unmute();
                                UIHelper.hideLoadingOverlay();

                                if (!resolved) {
                                    resolved = true;
                                    clearTimeout(timeoutId);

                                    // [Fix] 비록 isFailure(failedToShow)라 하더라도 이미 rewardEarned가 true라면 (매우 드문 경우) 보상을 지급함
                                    const finalResult = rewardEarned || (isFailure && !isStrict);
                                    this._log(
                                        `Final Ad Result: ${finalResult} (Earned: ${rewardEarned}, Failure: ${isFailure}, Strict: ${isStrict})`
                                    );
                                    resolve(finalResult || CONFIG.isDev);
                                }
                                break;
                        }
                    },
                    onError: (error) => {
                        this._error(
                            `${type} Show Failed (${adUnitType}) -> ${
                                isStrict ? 'Failure' : 'Success (Free Pass)'
                            }`,
                            error
                        );
                        if (typeof cleanup === 'function') cleanup();
                        soundManager.unmute();
                        UIHelper.hideLoadingOverlay();
                        if (!resolved) {
                            resolved = true;
                            clearTimeout(timeoutId);
                            resolve(!isStrict || CONFIG.isDev);
                        }
                    }
                });
            } catch (e) {
                this._error(
                    `SDK Error during show (${adUnitType}) -> ${
                        isStrict ? 'Failure' : 'Success (Free Pass)'
                    }`,
                    e.message
                );
                soundManager.unmute();
                UIHelper.hideLoadingOverlay();
                if (!resolved) {
                    resolved = true;
                    clearTimeout(timeoutId);
                    resolve(!isStrict || CONFIG.isDev);
                }
            }
        });
    }

    async showRewardedAd(adUnitType = 'shield') {
        const adId = this.rewardedIds[adUnitType];
        const key = this._getAdKey('rewarded', adUnitType);

        // 광고가 만료되었거나 로딩 중이 아니면 새로 로드
        if (this._isAdExpired('rewarded', adUnitType)) {
            this._log(`Rewarded ad (${adUnitType}) expired or not loaded. Preloading first...`);
            this.adLoadPromises.delete(key); // 만료된 기존 약속 제거
        }

        // 현재 해당 ID의 로드 프로미스 대기
        let loaded = await this._loadAd('rewarded', adUnitType);

        // 500ms 안전 지연 (SDK 안정성)
        await delay(500);

        let result = false;
        // 광고가 준비되지 않은 경우 (로드 실패했거나 프리로드가 안된 상태)
        if (!loaded) {
            this._log(`Reward Ad '${adUnitType}' not ready. Attempting Just-in-Time load...`);

            // JIT 로드 시도: 로딩 오버레이 유지한 채로 재시도
            // 기존 툴팁 표시 로직 제거하고 로드 시도
            loaded = await this._loadAd('rewarded', adUnitType);

            // 두 번째 시도 결과 확인
            if (loaded) {
                this._log(`JIT Load Success for '${adUnitType}'. Showing ad now.`);
                await delay(500); // SDK 안정화 대기
                result = await this._executeShowAd(adId, 'rewarded', adUnitType);
            } else {
                // 두 번째 시도도 실패한 경우 -> 진짜 실패
                const isStrict = AdPolicy.STRICT_TYPES.includes(adUnitType);
                if (isStrict && !CONFIG.isDev) {
                    this._log(`JIT Load Failed for strict type (${adUnitType}). Informing user.`);
                    if (UIHelper && localization) {
                        UIHelper.showToast(localization.get('msg_ad_failed'));
                    }
                    UIHelper.hideLoadingOverlay();
                    result = false;
                } else {
                    // 비엄격 모드거나 개발 모드면 Mock 광고
                    this._log(`JIT Load Failed but non-strict/dev. Showing Mock.`);
                    UIHelper.hideLoadingOverlay();
                    result = await this.showMockAd(`보상형 광고(${adUnitType})`);
                }
            }
        } else {
            // 이미 로드되어 있는 경우 바로 표시
            result = await this._executeShowAd(adId, 'rewarded', adUnitType);
        }

        // 사용이 완료되었으므로 해당 ID의 로드 프로미스 캐시 삭제 (다음에 새로 로드하기 위함)
        this.adLoadPromises.delete(key);
        // 다음 광고를 위해 다시 프리로드 시작
        this.preloadAd('rewarded', adUnitType);

        return result;
    }

    async showInterstitial() {
        const key = this._getAdKey('interstitial');

        // 광고가 만료되었으면 새로 로드
        if (this._isAdExpired('interstitial')) {
            this._log('Interstitial ad expired or not loaded. Preloading first...');
            this.adLoadPromises.delete(key);
        }

        const loaded = await this._loadAd('interstitial');
        await delay(500);

        let result = false;
        if (loaded) {
            result = await this._executeShowAd(this.interstitialId, 'interstitial');
        } else {
            UIHelper.hideLoadingOverlay();
            // SDK는 있지만 로드에 실패한 경우 (진짜 광고 없음) -> false 반환하여 나중에 재시도
            // (SDK가 아예 없는 환경은 BaseAdsProvider 등에서 처리되거나,
            // TossAdsProvider는 UA 체크를 하므로 여기서는 loaded=false면 진짜 광고가 없는 상황임)
            result = false;
        }

        // 사용 완료 후 캐시 삭제 및 새로 프리로드
        this.adLoadPromises.delete(key);
        this.preloadAd('interstitial');

        return result;
    }

    /**
     * 배너 광고 (Toss는 지원하지 않음)
     */
    async showBanner() {
        this._log('Banner ads not supported on Toss platform');
    }

    /**
     * 배너 광고 숨기기 (Toss는 지원하지 않음)
     */
    async hideBanner() {
        this._log('Banner ads not supported on Toss platform');
    }
}

export default TossAdsProvider;

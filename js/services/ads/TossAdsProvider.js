import { BaseAdsProvider } from './BaseAdsProvider.js';
import { GoogleAdMob } from '@apps-in-toss/web-framework';
import { soundManager } from '../SoundManager.js';
import CONFIG from '../../config/Config.js';
import { adsManager } from '../AdsManager.js';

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

        this._log(`Initializing Provider - I:${this.interstitialId}`);

        // 초기 광고 프리로드
        this.preloadAd('interstitial');
        this.preloadAd('rewarded', 'daily'); // 대표로 하나만 로드 (ID가 같을 수 있으므로)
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

        const loadPromise = new Promise((resolve) => {
            let supported = false;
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
                            resolve(true);
                        }
                    },
                    onError: (error) => {
                        this._error(`Load Failed for ${key}`, error);
                        if (typeof cleanup === 'function') cleanup();
                        resolve(false);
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
                                break;
                            case 'userEarnedReward':
                                this._log(`광고 보상 조건 충족: ${event.data?.unitType}`);
                                rewardEarned = true; // 보상은 얻었지만 아직 창이 열려있음 (대기)
                                break;
                            case 'dismissed':
                            case 'closed': // 하위 호환성 유지
                            case 'failedToShow':
                                const isFailure = event.type === 'failedToShow';
                                this._log(
                                    `광고 종료 시점 (${event.type}) - 보상 획득 여부: ${rewardEarned}`
                                );

                                if (isFailure) {
                                    this._log('광고 보여주기 실패 -> 성공으로 처리 (Free Pass)');
                                    // 팝업 삭제됨
                                    if (adsManager) {
                                        adsManager.showToast(
                                            '광고 로드 실패로 보상이 즉시 지급됩니다.'
                                        );
                                    }
                                }

                                if (typeof cleanup === 'function') cleanup();
                                soundManager.unmute();

                                if (!resolved) {
                                    resolved = true;
                                    // 실패 시에도 true(성공) 반환하여 Free Pass 처리
                                    resolve(isFailure ? true : rewardEarned);
                                }
                                break;
                        }
                    },
                    onError: (error) => {
                        this._error(`${type} Show Failed (OnError) -> Scucess (Free Pass)`, error);
                        if (adsManager) adsManager.showToast('광고 오류로 보상이 즉시 지급됩니다.');
                        if (typeof cleanup === 'function') cleanup();
                        soundManager.unmute();
                        if (!resolved) {
                            resolved = true;
                            resolve(true); // 에러 발생 시에도 성공 처리
                        }
                    }
                });
            } catch (e) {
                this._error('SDK Error during show -> Success (Free Pass)', e.message);
                if (adsManager) adsManager.showToast('광고 오류로 보상이 즉시 지급됩니다.');
                soundManager.unmute();
                if (!resolved) {
                    resolved = true;
                    resolve(true); // 에러 발생 시에도 성공 처리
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
        const loaded = await this._loadAd('rewarded', adUnitType);

        // 500ms 안전 지연 (SDK 안정성)
        await new Promise((resolve) => setTimeout(resolve, 500));

        let result = false;
        if (loaded) {
            result = await this._executeShowAd(adId, 'rewarded', adUnitType);
        } else {
            result = await this.showMockAd(`보상형 광고(${adUnitType})`);
        }

        // 사용이 완료되었으므로 해당 ID의 로드 프로미스 캐시 삭제 (다음에 새로 로드하기 위함)
        this.adLoadPromises.delete(key);
        // 다음 광고를 위해 다시 프리로드 시작
        this.preloadAd('rewarded', adUnitType);

        return result;
    }

    async showInterstitialAd() {
        const key = this._getAdKey('interstitial');

        // 광고가 만료되었으면 새로 로드
        if (this._isAdExpired('interstitial')) {
            this._log('Interstitial ad expired or not loaded. Preloading first...');
            this.adLoadPromises.delete(key);
        }

        const loaded = await this._loadAd('interstitial');
        await new Promise((resolve) => setTimeout(resolve, 500));

        let result = false;
        if (loaded) {
            result = await this._executeShowAd(this.interstitialId, 'interstitial');
        } else {
            result = await this.showMockAd('전면 광고');
        }

        // 사용 완료 후 캐시 삭제 및 새로 프리로드
        this.adLoadPromises.delete(key);
        this.preloadAd('interstitial');

        return result;
    }

    /**
     * 배너 광고 (Toss는 지원하지 않음)
     */
    showBanner() {
        this._log('Banner ads not supported on Toss platform');
    }

    /**
     * 배너 광고 숨기기 (Toss는 지원하지 않음)
     */
    hideBanner() {
        this._log('Banner ads not supported on Toss platform');
    }
}

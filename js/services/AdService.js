import CONFIG from '../config/Config.js';
import { BaseManager } from '../core/BaseManager.js';
import AdsProviderFactory from './ads/AdsProviderFactory.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';
import { platformService } from './PlatformService.js';

/**
 * AdService.js
 * 광고 서비스를 총괄하는 매니저 클래스입니다.
 * 플랫폼별 실제 구현체(Provider)는 AdsProviderFactory를 통해 주입받아 사용합니다.
 */
export class AdService extends BaseManager {
    constructor() {
        super('AdService');
        this.provider = null;
        this.logManager = null;

        // 초기화 프로미스 저장 (Race Condition 방지)
        this._initPromise = this._initProvider();
    }

    async _initProvider() {
        try {
            this.provider = await AdsProviderFactory.create(CONFIG.PLATFORM);
            await this.provider.init();
            this.logger.log(`Initialized with provider: ${this.provider.constructor.name}`);
        } catch (e) {
            this.logger.error('Failed to initialize AdsProvider:', e);
            // Fallback to Mock
            this.provider = await AdsProviderFactory.create('WEB');
        }
    }

    setLogManager(logManager) {
        this.logManager = logManager;
    }

    // 관리자 대시보드가 조회하는 ECONOMY / AD_* 형식으로 기록
    _logAd(type, payload) {
        try {
            this.logManager?.log('ECONOMY', type, { platform: CONFIG.PLATFORM, ...payload });
        } catch (e) {
            this.logger.warn('Ad log failed:', e);
        }
    }

    /**
     * 배너 광고 표시
     */
    async showBanner() {
        if (!CONFIG.ADS_ENABLED) return;

        // 초기화 완료 대기
        await this._initPromise;
        if (!this.provider) return;

        try {
            await this.provider.showBanner();
        } catch (e) {
            this.logger.warn('Show Banner failed:', e);
        }
    }

    /**
     * 배너 광고 숨김
     */
    async hideBanner() {
        if (!CONFIG.ADS_ENABLED) return;

        // 초기화 완료 대기
        await this._initPromise;
        if (!this.provider) return;

        try {
            await this.provider.hideBanner();
        } catch (e) {
            this.logger.warn('Hide Banner failed:', e);
        }
    }

    /**
     * 보상형 광고 표시
     * @param {string} placement - 광고 위치 식별자 ('revive', 'shop' 등)
     * @returns {Promise<boolean>} 보상 지급 여부
     */
    async showRewardedAd(placement, onAdShow) {
        if (!CONFIG.ADS_ENABLED) {
            await this._initPromise;
            if (CONFIG.isDev && this.provider) {
                this.logger.log(`Ads disabled but in dev mode. Showing mock ad for ${placement}.`);
                return await this.provider.showMockAd(placement);
            }
            this.logger.log('Ads disabled, granting reward immediately.');
            return true;
        }

        await this._initPromise;
        if (!this.provider) {
            this._logAd('AD_FAIL', { ad_type: 'rewarded', placement, reason: 'no_provider' });
            return false;
        }

        try {
            platformService.setLoadingState(true);
            eventBus.emit(EVENTS.UI.SHOW_LOADING);
            this._logAd('AD_REQUEST', { ad_type: 'rewarded', placement });
            const rewarded = await this.provider.showRewardedAd(placement, onAdShow);
            const failReason = !rewarded
                ? this.provider.getLastFailReason?.() || 'unrewarded'
                : null;

            this._logAd(rewarded ? 'AD_COMPLETE' : 'AD_FAIL', {
                ad_type: 'rewarded',
                placement,
                ...(failReason ? { reason: failReason } : {})
            });
            return rewarded;
        } catch (e) {
            this.logger.error(`Show Rewarded Ad (${placement}) failed:`, e);
            this._logAd('AD_FAIL', {
                ad_type: 'rewarded',
                placement,
                reason: 'exception',
                error_message: e?.message || String(e)
            });
            return false;
        } finally {
            platformService.setLoadingState(false);
            eventBus.emit(EVENTS.UI.HIDE_LOADING);
        }
    }

    /**
     * 컨텍스트 기반 광고 미리 로드
     * @param {string} context - 'game_start', 'game_over' 등
     */
    async updateContextualPreload(context) {
        await this._initPromise;
        if (!this.provider) return;

        // Provider가 지원할 경우 호출
        if (typeof this.provider.preloadAd === 'function') {
            this.provider.preloadAd(context);
        }
    }
}

export const adService = new AdService();
export default adService;

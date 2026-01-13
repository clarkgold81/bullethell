import {
    GoogleAdMob,
    submitGameCenterLeaderBoardScore,
    openGameCenterLeaderboard
} from '@apps-in-toss/web-framework';
import CONFIG from '../../config/Config.js';
import { Logger } from '../../utils/Logger.js';
import BaseSingleton from '../../core/BaseSingleton.js';

/**
 * TossManager.js
 * Toss 플랫폼 전용 매니저
 *
 * BaseSingleton을 상속받아 싱글톤으로 관리되며,
 * 광고 로드/표시 및 리더보드 연동 기능을 담당합니다.
 */
export class TossManager extends BaseSingleton {
    constructor() {
        super();
        if (this.initialized) return TossManager.instance;

        this.logger = new Logger('TossManager');
        this.initialized = true;
        this.logger.log('TossManager Initialized');
    }

    /**
     * TOSS Game Center에 점수 제출
     * @param {number} score 점수
     */
    async submitScore(score) {
        if (CONFIG.PLATFORM !== 'TOSS') return;
        // 리더보드 점수 제출 로직은 현재 비활성화 상태입니다.
    }

    /**
     * TOSS Game Center 리더보드 열기
     */
    async openLeaderboard() {
        if (CONFIG.PLATFORM !== 'TOSS') return;

        try {
            if (openGameCenterLeaderboard) {
                this.logger.log('Opening leaderboard...');
                await openGameCenterLeaderboard();
            }
        } catch (e) {
            this.logger.error('리더보드 열기 실패:', e);
        }
    }

    /**
     * AppsInTossAdMob 지원 여부 확인
     */
    isAdSupported(type) {
        if (CONFIG.PLATFORM !== 'TOSS') return false;
        try {
            const ads = GoogleAdMob;
            if (type === 'show') {
                return !!(
                    (typeof ads.showAppsInTossAdMob?.isSupported === 'function' &&
                        ads.showAppsInTossAdMob.isSupported()) ||
                    ads.showAppsInTossAdMob?.isSupported === true
                );
            }
            return !!(
                (typeof ads.loadAppsInTossAdMob?.isSupported === 'function' &&
                    ads.loadAppsInTossAdMob.isSupported()) ||
                ads.loadAppsInTossAdMob?.isSupported === true
            );
        } catch (e) {
            this.logger.error('SDK Support Check Error:', e);
            return false;
        }
    }

    /**
     * 광고 로드 (TOSS)
     * @param {string} adGroupId
     */
    loadAd(adGroupId) {
        const platform = CONFIG.PLATFORM || CONFIG.default?.PLATFORM;
        if (platform !== 'TOSS') return Promise.resolve(false);
        if (!this.isAdSupported('load')) {
            this.logger.warn('Ad Load not supported');
            return Promise.resolve(false);
        }

        return new Promise((resolve) => {
            let cleanup = null;
            try {
                this.logger.log(`Loading Ad: ${adGroupId}`);
                cleanup = GoogleAdMob.loadAppsInTossAdMob({
                    options: { adGroupId: adGroupId },
                    onEvent: (event) => {
                        this.logger.log(`Ad Load Event - ${event.type}`);
                        if (event.type === 'loaded') {
                            if (cleanup) cleanup();
                            resolve(true);
                        }
                    },
                    onError: (error) => {
                        this.logger.error(`Ad Load Failed for ${adGroupId}:`, error);
                        if (cleanup) cleanup();
                        resolve(false);
                    }
                });
            } catch (e) {
                this.logger.error('SDK Error during ad load:', e);
                resolve(false);
            }
        });
    }

    /**
     * 광고 표시 (TOSS)
     */
    showAd(adGroupId, typeLabel, onReward) {
        if (CONFIG.PLATFORM !== 'TOSS') return Promise.resolve(false);
        if (!this.isAdSupported('show')) {
            this.logger.warn('Ad Show not supported');
            return Promise.resolve(false);
        }

        return new Promise((resolve) => {
            let rewardEarned = false;
            try {
                this.logger.log(`Showing Ad: ${adGroupId} (${typeLabel})`);
                GoogleAdMob.showAppsInTossAdMob({
                    options: { adGroupId: adGroupId },
                    onEvent: (event) => {
                        this.logger.log(`${typeLabel} Show Event - ${event.type}`);
                        switch (event.type) {
                            case 'userEarnedReward':
                                rewardEarned = true;
                                if (onReward) onReward();
                                break;
                            case 'dismissed':
                                resolve(rewardEarned);
                                break;
                            case 'failedToShow':
                                resolve(false);
                                break;
                        }
                    },
                    onError: (error) => {
                        this.logger.error('Ad Show Error:', error);
                        resolve(false);
                    }
                });
            } catch (e) {
                this.logger.error('Error during ad show:', e);
                resolve(false);
            }
        });
    }
}

export const tossManager = new TossManager();
export default TossManager;

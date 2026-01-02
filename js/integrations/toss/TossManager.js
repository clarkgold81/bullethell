import {
    GoogleAdMob,
    submitGameCenterLeaderBoardScore,
    openGameCenterLeaderboard
} from '@apps-in-toss/web-framework';
import CONFIG from '../../config/Config.js';

class TossManager {
    static instance = null;

    constructor() {
        if (TossManager.instance) {
            return TossManager.instance;
        }
        TossManager.instance = this;
    }

    /**
     * TOSS Game Center에 점수 제출
     * @param {number} score 점수
     */
    async submitScore(score) {
        if (CONFIG.PLATFORM !== 'TOSS') return;

        // 사용자 요청으로 Toss 리더보드 제출 비활성화
        /*
        try {
            await submitGameCenterLeaderBoardScore({
                score: String(score)
            });
            console.log('TossManager: 리더보드 점수 제출 완료', score);
        } catch (e) {
            console.error('TossManager: 리더보드 점수 제출 실패', e);
        }
        */
    }

    /**
     * TOSS Game Center 리더보드 열기 (필요시)
     */
    async openLeaderboard() {
        if (CONFIG.PLATFORM !== 'TOSS') return;

        try {
            if (openGameCenterLeaderboard) {
                await openGameCenterLeaderboard();
            }
        } catch (e) {
            console.error('TossManager: 리더보드 열기 실패', e);
        }
    }

    /**
     * AppsInTossAdMob 지원 여부 확인
     */
    isAdSupported(type) {
        if (CONFIG.PLATFORM !== 'TOSS') return false;
        try {
            if (type === 'show') {
                return GoogleAdMob.showAppsInTossAdMob.isSupported();
            }
            return GoogleAdMob.loadAppsInTossAdMob.isSupported();
        } catch (e) {
            return false;
        }
    }

    /**
     * 광고 로드 (TOSS)
     * @param {string} adGroupId
     */
    loadAd(adGroupId) {
        if (CONFIG.PLATFORM !== 'TOSS') return Promise.resolve(false);
        if (!this.isAdSupported('load')) return Promise.resolve(false);

        return new Promise((resolve) => {
            try {
                const cleanup = GoogleAdMob.loadAppsInTossAdMob({
                    options: {
                        adGroupId: adGroupId,
                    },
                    onEvent: (event) => {
                        console.log(`TossManager: Load Event - ${event.type}`);
                        if (event.type === 'loaded') {
                            cleanup();
                            resolve(true);
                        }
                    },
                    onError: (error) => {
                        console.error(`TossManager: Load Failed for ${adGroupId}`, error);
                        cleanup?.();
                        resolve(false);
                    },
                });
            } catch (e) {
                console.error("TossManager: SDK Error during load", e.message);
                resolve(false);
            }
        });
    }

    /**
     * 광고 표시 (TOSS)
     */
    showAd(adGroupId, typeLabel, onReward) {
        if (CONFIG.PLATFORM !== 'TOSS') return Promise.resolve(false);
        if (!this.isAdSupported('show')) return Promise.resolve(false);

        return new Promise((resolve) => {
            let rewardEarned = false;
            try {
                GoogleAdMob.showAppsInTossAdMob({
                    options: {
                        adGroupId: adGroupId,
                    },
                    onEvent: (event) => {
                        console.log(`TossManager: ${typeLabel} Show Event - ${event.type}`);
                        switch (event.type) {
                            case 'requested':
                                break;
                            case 'userEarnedReward':
                                rewardEarned = true;
                                if (onReward) onReward();
                                break;
                            case 'dismissed':
                                resolve(rewardEarned); // 보상형이 아니면 항상 true/false? 보통 dismissed는 닫힘.
                                // 전면광고의 경우 rewardEarned가 false여도 본 것으로 처리하려면 호출측에서 제어
                                break;
                            case 'failedToShow':
                                resolve(false);
                                break;
                        }
                    },
                    onError: (error) => {
                        console.error('TossManager: Show Error', error);
                        resolve(false);
                    },
                });
            } catch (e) {
                console.error("TossManager: Error during show", e.message);
                resolve(false);
            }
        });
    }
}

export const tossManager = new TossManager();
export default TossManager;

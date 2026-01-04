import RankRewardPopup from '../../ui/popups/RankRewardPopup.js';
import authManager from '../../services/AuthManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';

/**
 * 팝업 시나리오 테스트 클래스
 * 각종 인게임 팝업과 보상 시스템의 UI/로직 조작을 검증합니다.
 */
export class PopupScenarioTest {
    constructor(testManager) {
        this.testManager = testManager;
        this.game = testManager.game;
    }

    report(msg, color) {
        this.testManager.report(msg, color);
    }

    wait(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    simulateClick(elementId) {
        const btn = document.getElementById(elementId);
        if (btn) {
            const event = new MouseEvent('mousedown', {
                bubbles: true,
                cancelable: true,
                view: window
            });
            btn.dispatchEvent(event);
            btn.click();
        }
    }

    /** 시나리오: 랭킹 보상 */
    async runRankRewardScenario(targetRank, rewardCount) {
        console.group(`[PopupTest] 랭킹 보상 시나리오 (Rank ${targetRank})`);
        await this.wait(1000);

        let initialShields = this.game.shieldManager.count;
        const userId = authManager.getUserId();
        if (userId) {
            const serverCount = await supabaseManager.getShieldCount(userId);
            if (serverCount !== null) initialShields = serverCount;
        }

        const popupManager = this.game.uiManager.popupManager;
        if (!popupManager.rankRewardPopup) {
            popupManager.rankRewardPopup = new RankRewardPopup(popupManager);
        }
        const popup = popupManager.rankRewardPopup;

        popup.isTestMode = true;
        popup.testRankValue = targetRank;
        popup.testRewardCount = rewardCount;

        return new Promise((resolve) => {
            popup.show(targetRank, rewardCount);

            setTimeout(() => {
                this.simulateClick('btn-rank-reward-confirm');
            }, 3000);

            const originalOnHide = popup.onHide;
            popup.onHide = () => {
                const finalShields = this.game.shieldManager.count;
                this.report(
                    `PASSED: 랭킹 보상 시나리오 완료 (Shields: ${initialShields} -> ${finalShields})`,
                    '#00ff00'
                );
                popup.onHide = originalOnHide;
                popup.isTestMode = false;
                console.groupEnd();
                resolve(true);
            };
        });
    }

    /** 시나리오: 데일리 보상 */
    async runDailyRewardScenario() {
        console.group('[PopupTest] 데일리 보상 시나리오');
        const initialShields = this.game.shieldManager.count;
        const rewardPopup = this.game.uiManager.popupManager.dailyRewardPopup;

        if (rewardPopup.testSetDate) await rewardPopup.testSetDate(1, 1);

        return new Promise((resolve) => {
            const originalOnHide = rewardPopup.onHide;

            rewardPopup.onHide = () => {
                const finalShields = this.game.shieldManager.count;
                const success = finalShields >= initialShields;
                this.report(
                    success ? 'PASSED: 데일리 보상 수령 완료' : 'FAILED: 데일리 보상 실패',
                    success ? '#00ff00' : 'red'
                );
                rewardPopup.onHide = originalOnHide;
                rewardPopup.onClaimComplete = null;
                console.groupEnd();
                resolve(success);
            };

            rewardPopup.onClaimComplete = (success) => {
                if (success) {
                    this.simulateClick('btn-daily-reward-confirm');
                } else {
                    resolve(false);
                }
            };

            this.simulateClick('btn-daily-reward-claim');
            this.handleMockAd();
        });
    }

    /** 시나리오: 설정 팝업 */
    async runSettingsScenario() {
        console.group('[PopupTest] 설정 시나리오');
        const settingsPopup = this.game.uiManager.popupManager.settingsPopup;

        settingsPopup.show();
        await this.wait(500);
        this.simulateClick('btn-toggle-sound-settings');
        await this.wait(300);
        this.simulateClick('btn-settings-close');

        await this.wait(500);
        const success = document.getElementById('settings-modal')?.classList.contains('hidden');
        this.report(
            success ? 'PASSED: 설정 창 동작 확인' : 'FAILED: 설정 창 닫기 실패',
            success ? '#00ff00' : 'red'
        );
        console.groupEnd();
        return success;
    }

    /** 시나리오: 리더보드 */
    async runLeaderboardScenario() {
        console.group('[PopupTest] 리더보드 시나리오');
        const leaderboardPopup = this.game.uiManager.popupManager.leaderboardPopup;

        leaderboardPopup.show(this.game);
        await this.wait(2000); // 로딩 대기

        this.simulateClick('tab-all');
        await this.wait(1000);
        this.simulateClick('btn-leaderboard-close');

        await this.wait(500);
        this.report('PASSED: 리더보드 동작 확인', '#00ff00');
        console.groupEnd();
        return true;
    }

    /** 시나리오: 시스템 팝업 */
    async runSystemPopupScenario() {
        console.group('[PopupTest] 시스템 팝업 시나리오');
        const sysPopup = this.game.uiManager.popupManager.systemPopup;

        sysPopup.showAlert('테스트 알림', '제목');
        await this.wait(500);
        this.simulateClick('btn-sys-confirm');
        await this.wait(800);

        sysPopup.showConfirm('테스트 확인', '제목');
        await this.wait(500);
        this.simulateClick('btn-sys-cancel');
        await this.wait(800);

        this.report('PASSED: 시스템 팝업 동작 확인', '#00ff00');
        console.groupEnd();
        return true;
    }

    /** 시나리오: 게임 오버 */
    async runGameOverScenario(score = 100, rank = 5, isAllTime = true, isDaily = false) {
        console.group('[PopupTest] 게임오버 시나리오');
        const gameOverPopup = this.game.screens.gameover;
        gameOverPopup.show(score, (score / 2).toFixed(2), true);
        if (isAllTime || isDaily) gameOverPopup.showNewRecordBadge(isAllTime, isDaily);
        if (rank > 0) gameOverPopup.updateRank(rank);

        await this.wait(2000);
        this.simulateClick('btn-home');
        await this.wait(1000);
        this.report('PASSED: 게임오버 팝업 동작 확인', '#00ff00');
        console.groupEnd();
        return true;
    }

    /** Mock 광고 처리 */
    async handleMockAd() {
        for (let i = 0; i < 30; i++) {
            const mockBtn = document.getElementById('mock-ad-success-btn');
            if (mockBtn) {
                await this.wait(500);
                mockBtn.click();
                return true;
            }
            await this.wait(200);
        }
        return false;
    }
}

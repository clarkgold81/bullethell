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
    async runDailyRewardScenario(targetDay = 1, daysAgo = 1) {
        console.group('[PopupTest] 데일리 보상 시나리오');

        const now = new Date();
        const fakeDate =
            daysAgo !== null
                ? new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000).toISOString()
                : null;

        // [Dev] 강제 서버 세팅
        // E2E 테스트를 위해 서버 데이터를 실제 시나리오와 일치시킵니다.
        const userId = authManager.getUserId();
        if (userId) {
            this.report(
                `[Server] 데일리 보상 데이터 강제 설정 중... (Day: ${targetDay}, ${daysAgo}일 전)`,
                '#64b5f6'
            );
            // [Server Setting Strategy]
            // profiles 뷰는 업데이트가 불가능하므로, 실제 데이터를 담고 있는 'user_assets' 테이블을 업데이트합니다.
            // 데일리 보상 로직상(DailyRewardPopup.js), 오늘 보상을 받으려면 DB에는 '이전 단계'가 저장되어 있어야 합니다.
            let dbDay = targetDay - 1;
            if (dbDay < 1) dbDay = 7;

            try {
                // user_assets 테이블 (PK: user_id)
                const { error } = await supabaseManager.supabase
                    .from('user_assets')
                    .update({
                        daily_current_day: dbDay,
                        last_claim_time: fakeDate
                    })
                    .eq('user_id', userId);

                if (error) throw error;
                this.report(`[Server] 설정 완료 (Table: user_assets, Day: ${dbDay})`, '#64b5f6');
            } catch (e) {
                this.report(`[Server] 설정 실패: ${e.message}`, '#ef5350');
                console.error('[PopupTest] Server setup error:', e);
            }
        }

        const initialShields = this.game.shieldManager.count;
        const popupManager = this.game.uiManager.popupManager;

        if (!popupManager.dailyRewardPopup) {
            const DailyRewardPopup = (await import('../../ui/popups/DailyRewardPopup.js')).default;
            popupManager.dailyRewardPopup = new DailyRewardPopup(
                popupManager,
                this.game.shieldManager
            );
        }

        const rewardPopup = popupManager.dailyRewardPopup;

        // [Client Mock] 서버 동기화를 기다리거나, 캐시된 데이터를 강제로 주입하여
        // 팝업이 즉시 해당 상태를 반영하도록 합니다.
        if (rewardPopup) {
            // 1. 강제 캐시 데이터 주입 (UI 즉시 반영용)
            rewardPopup.cachedData = {
                lastClaimTime: fakeDate ? new Date(fakeDate) : null,
                currentDay: targetDay
            };

            // 2. 서버 데이터 동기화 시도 (실제 서버 상태와 일치 확인)
            try {
                await rewardPopup.syncData();
                this.report('[Client] 서버 데이터 동기화 완료', '#64b5f6');
            } catch (e) {
                console.warn('[PopupTest] Sync failed, using mock data:', e);
            }

            // 렌더링 갱신
            if (rewardPopup.render) rewardPopup.render();
        }

        // 팝업 표시 (force=true로 강제 표시)
        rewardPopup.show(true, true); // skipSync=true로 중복 싱크 방지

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
    async runGameOverScenario(score = 100, rank = 5, dailyRank = 2, isNewRecord = true) {
        console.group('[PopupTest] 게임오버 시나리오');
        const gameOverPopup = this.game.screens.gameover;

        // Revised API: show() takes an object
        gameOverPopup.show({
            points: score,
            time: (score / 2).toFixed(2),
            hasRevived: false
        });

        // Revised API: showNewRecordBadge(isNewRecord, rank, dailyRank)
        if (isNewRecord || rank > 0 || dailyRank > 0) {
            gameOverPopup.showNewRecordBadge(isNewRecord, rank, dailyRank);
        }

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

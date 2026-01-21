import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authService from '../../services/AuthService.js';

/**
 * Supabase 서버/API 기능 테스트 클래스
 * DB와의 실시간 연동 및 데이터 일관성을 깐깐하게 검증합니다.
 */
export class SupabaseApiTest {
    constructor(testManager) {
        this.testManager = testManager;
    }

    report(msg, color) {
        this.testManager.report(msg, color);
    }

    /**
     * [TDD] Supabase 전체 기능 편집증적 테스트
     */
    async runFullTest() {
        console.group('[TDD] Supabase Full Test Suite');
        this.report('Supabase 깐깐한 테스트 시작...', 'yellow');

        const userId = authService.getUserId();
        if (!userId) {
            this.report('CRITICAL: 로그인되어 있지 않음. 테스트 불가.', 'red');
            console.groupEnd();
            return false;
        }

        try {
            // 1. 유저 초기화 및 프로필 조회 검증
            this.report('1. 프로필 및 초기화 검증 시작', 'gray');
            const profile = await supabaseManager.ensureUserInitialized(userId);
            if (!profile || profile.id !== userId)
                throw new Error('프로필 초기화 실패 또는 ID 불일치');
            this.report('PASSED: ensureUserInitialized', '#00ff00');

            // 2. 실드 개수 조회 및 증감 검증 (Consistency Check)
            this.report('2. 실드 데이터 일관성 검증', 'gray');
            const initialShield = await supabaseManager.getShieldCount(userId);
            this.report(`현재 실드: ${initialShield}`, 'gray');

            const grantRes = await supabaseManager.grantShield(userId, 1);
            if (!grantRes.success || grantRes.shieldCount !== initialShield + 1) {
                throw new Error(
                    `실드 지급 검증 실패 (Expected: ${initialShield + 1}, Actual: ${grantRes.shieldCount})`
                );
            }
            this.report('PASSED: grantShield (+1)', '#00ff00');

            const useRes = await supabaseManager.useShield(userId);
            if (!useRes.success || useRes.shieldCount !== initialShield) {
                throw new Error(
                    `실드 사용 검증 실패 (Expected: ${initialShield}, Actual: ${useRes.shieldCount})`
                );
            }
            this.report('PASSED: useShield (-1)', '#00ff00');

            // 3. 점수 제출 및 신기록 로직 검증
            this.report('3. 점수 제출 기능 검증', 'gray');
            const dummyScore = Math.floor(Math.random() * 10) + 1;
            const scoreRes = await supabaseManager.submitScore(userId, dummyScore);
            if (scoreRes.success === undefined) throw new Error('점수 제출 응답 처리 불가');
            this.report(`PASSED: submitScore (Score: ${dummyScore})`, '#00ff00');

            // 4. 이름 변경 및 횟수 제한 검증
            this.report('4. 이름 변경 로직 검증', 'gray');
            const originalName = profile.player_name || 'Player';
            const testName = `TDD_${Math.floor(Math.random() * 1000)}`;
            const changeCountBefore = await supabaseManager.getNameChangeCount(userId);

            const updateRes = await supabaseManager.updatePlayerName(userId, testName);
            if (!updateRes.success) throw new Error('이름 변경 실패');

            const changeCountAfter = await supabaseManager.getNameChangeCount(userId);
            if (changeCountAfter !== changeCountBefore + 1) {
                this.report(
                    `주의: 이름 변경 횟수가 예상과 다름 (${changeCountBefore} -> ${changeCountAfter})`,
                    'orange'
                );
            }

            // 이름 복구
            await supabaseManager.updatePlayerName(userId, originalName);
            this.report('PASSED: updatePlayerName / getNameChangeCount', '#00ff00');

            // 5. 리더보드 및 내 정보 조회 검증
            this.report('5. 데이터 조회(Leaderboard/Entry) 검증', 'gray');
            const dailyLB = await supabaseManager.getLeaderboard(5, 'daily', userId);
            if (!Array.isArray(dailyLB)) throw new Error('일간 리더보드 데이터 포맷 오류');
            this.report(`PASSED: getLeaderboard (Daily Count: ${dailyLB.length})`, '#00ff00');

            const userEntry = await supabaseManager.getUserEntry(userId, 'all');
            if (!userEntry || userEntry.id !== userId) throw new Error('내 순위 정보 조회 실패');
            this.report(`PASSED: getUserEntry (All-Time Rank: ${userEntry.rank})`, '#00ff00');

            // 6. 보상 관련 상태 조회 검증 (daily / rank)
            this.report('6. 보상 시스템 검증', 'gray');
            const dailyData = await supabaseManager.getDailyRewardData(userId);
            if (!dailyData) throw new Error('일일 보상 데이터 조회 실패');
            this.report('PASSED: getDailyRewardData', '#00ff00');

            const rankStatus = await supabaseManager.getRankRewardStatus(userId);
            if (rankStatus.canClaim === undefined) throw new Error('순위 보상 상태 조회 실패');
            this.report(
                `PASSED: getRankRewardStatus (Can Claim: ${rankStatus.canClaim})`,
                '#00ff00'
            );

            this.report('모든 Supabase TDD 테스트 성공!', '#00ff00');
            console.groupEnd();
            return true;
        } catch (e) {
            this.report(`CRITICAL TDD FAILURE: ${e.message}`, 'red');
            console.error(e);
            console.groupEnd();
            return false;
        }
    }
}

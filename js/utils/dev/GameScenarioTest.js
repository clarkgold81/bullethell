import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import GameState from '../../states/GameState.js';

/**
 * 전 과정 게임 시나리오 테스트 클래스
 * TDD 원칙에 따라 게임의 시작부터 끝, 그리고 각종 팝업 동작을 검증합니다.
 */
export class GameScenarioTest {
    constructor(game) {
        this.game = game;
        this.results = [];
    }

    async log(message, success = true) {
        const status = success ? '✅' : '❌';
        console.log(`[FullGameTest] ${status} ${message}`);
        this.results.push({ message, success });
    }

    /**
     * 전체 시나리오 실행
     */
    async run() {
        console.clear();
        console.log(
            '%c--- 전 과정 게임 시나리오 테스트 시작 ---',
            'color: #00ff00; font-weight: bold; font-size: 1.2em;'
        );

        try {
            await this.testInitialState();
            await this.testGameStartFlow();
            await this.testGameplayAndGameOver();

            console.log('%c--- 모든 테스트 완료 ---', 'color: #00ff00; font-weight: bold;');
            return true;
        } catch (error) {
            console.error('[FullGameTest] 테스트 중 중단됨:', error);
            return false;
        }
    }

    /**
     * 1. 초기 상태 및 시작 화면 검증
     */
    async testInitialState() {
        const isStart = this.game.state === GameState.START;
        await this.log('초기 상태가 START인지 확인', isStart);
        if (!isStart) throw new Error('초기 상태 오류');

        const startScreen = document.getElementById('start-screen');
        await this.log(
            '시작 화면 UI 출력 확인',
            startScreen && !startScreen.classList.contains('hidden')
        );
    }

    /**
     * 4. 게임 진입 플로우 테스트 (START -> INTRO -> PLAYING)
     */
    async testGameStartFlow() {
        // 게임 시작 버튼 클릭 시뮬레이션
        this.game.startGame();
        await this.log('게임 시작 (INTRO 상태 진입) 확인', this.game.state === GameState.INTRO);

        // INTRO 지속 시간 대기 (약 1.5초)
        await new Promise((r) => setTimeout(r, 2000));
        await this.log('PLAYING 상태 전환 확인', this.game.state === GameState.PLAYING);
    }

    /**
     * 5. 게임플레이, 부활 및 종료 플로우 테스트
     */
    async testGameplayAndGameOver() {
        // 5-1. 점수 획득 확인
        await this.wait(1000);
        await this.log('점수 업데이트 확인', this.game.score > 0);

        // 5-2. 첫 번째 게임 오버 발생
        this.game.gameOver();
        await this.log('첫 번째 GAME_OVER 상태 진입 확인', this.game.state === GameState.GAME_OVER);

        // 게임 오버 팝업 애니메이션 및 HUD 전환 대기
        await this.wait(3500);
        await this.log('게임 오버 팝업 노출 대기 완료');

        // 5-3. 부활(Revive) 테스트
        await this.log('부활 버튼 클릭 시도...');
        this.simulateClick('btn-revive');

        // 부활 광고(Mock) 처리
        await this.log('부활용 Mock 광고 대기 중...');
        const adSuccess = await this.handleMockAd();
        await this.log('부활 광고 처리 결과', adSuccess);

        // 부활 후 잠시 대기 (부활 시퀀스 및 상태 전환 대기)
        await this.wait(2000);
        await this.log('부활 후 PLAYING 상태 복구 확인', this.game.state === GameState.PLAYING);

        // 5-4. 두 번째 게임 오버 발생 (최종 종료 대기)
        await this.wait(1000);
        this.game.gameOver();
        await this.log('최종 GAME_OVER 상태 진입 확인', this.game.state === GameState.GAME_OVER);

        // 최종 결과창 등장 및 홈 버튼 활성화 대기 (2초 후 활성화됨 + 여유 시간)
        await this.wait(3500);
        await this.log('최종 결과창 및 홈 버튼 활성화 대기 완료');

        // 5-5. 홈 버튼 클릭 및 시작 화면 복귀 확인
        await this.log('홈 버튼 클릭 시도...');
        this.simulateClick('btn-home');

        await this.wait(1000); // 전환 애니메이션 대기
        await this.log('시작 화면(START) 복귀 확인', this.game.state === GameState.START);

        const startScreen = document.getElementById('start-screen');
        await this.log(
            '시작 화면 UI 출력 확인',
            startScreen && !startScreen.classList.contains('hidden')
        );
    }

    /** 헬퍼: Mock 광고가 뜨면 성공 버튼 클릭 (polling) */
    async handleMockAd() {
        console.log('[GameScenarioTest] Mock 광고 버튼 검색 시작...');
        for (let i = 0; i < 30; i++) {
            // 최대 6초 대기 (30 * 200ms)
            const mockBtn = document.getElementById('mock-ad-success-btn');
            if (mockBtn) {
                await this.log('Mock 광고 감지 성공: 버튼 클릭', true);
                await this.wait(1000);
                mockBtn.click();
                return true;
            }
            await this.wait(200);
        }
        return false;
    }

    /** 헬퍼: 클릭 시뮬레이션 */
    simulateClick(elementId) {
        const btn = document.getElementById(elementId);
        if (btn) {
            // 버튼이 visually-hidden 상태라면 클릭되지 않을 수 있으므로 확인 로그 추가
            if (btn.classList.contains('visually-hidden')) {
                console.warn(
                    `[GameScenarioTest] 경고: 버튼 '${elementId}'가 아직 숨겨진 상태(visually-hidden)입니다.`
                );
            }
            const event = new MouseEvent('mousedown', {
                bubbles: true,
                cancelable: true,
                view: window
            });
            btn.dispatchEvent(event);
            btn.click();
        } else {
            console.warn(`[GameScenarioTest] 버튼을 찾을 수 없음: ${elementId}`);
        }
    }

    /** 헬퍼: 대기 */
    wait(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }
}

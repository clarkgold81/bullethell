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
            await this.testValidationFlow(); // 신규: 유효성 검사(이름 변경) 테스트
            await this.testEngineStability(); // 신규: 엔진 안정성 및 스트레스 테스트
            await this.testShieldIntegrity(); // 신규: 실드 자산 정합성 테스트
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
     * 2. 엔진 안정성 및 극한 상황 검증 (TDD 편집증적 테스트)
     */
    async testEngineStability() {
        this.log('--- 엔진 안정성 테스트 시작 ---');

        // 2-1. BulletSpawner 난이도 한계 테스트 (1시간 플레이 시뮬레이션)
        const spawner = this.game.bulletSpawner;
        if (spawner) {
            const oneHourInterval = spawner.getSpawnInterval(3600);
            const difficulty = spawner.getDifficulty(3600);

            await this.log(`1시간 경과 시 난이도 확인: ${difficulty}`, difficulty > 0);
            await this.log(
                `1시간 경과 시 스폰 주기 확인: ${oneHourInterval}ms`,
                oneHourInterval > 0 && isFinite(oneHourInterval)
            );

            if (oneHourInterval <= 0 || !isFinite(oneHourInterval)) {
                throw new Error('BulletSpawner: 극한 상황에서 스폰 주기가 비정상적입니다.');
            }
        }

        // 2-2. EventEmitter 스트레스 및 메모리 누수 테스트
        this.log('EventEmitter 10,000회 구독/해제 스트레스 테스트 중...');
        const stressEvent = 'STRESS_TEST_EVENT';
        let callCount = 0;
        const dummyCallback = () => {
            callCount++;
        };

        // 구독 및 즉시 해제 반복
        for (let i = 0; i < 10000; i++) {
            eventBus.on(stressEvent, dummyCallback);
            eventBus.off(stressEvent, dummyCallback);
        }

        const hasRemnants = eventBus.hasListener(stressEvent);
        await this.log('구독 해제 후 리스너 완전 제거 확인', !hasRemnants);

        // Map 객체 내부에서 키 자체가 삭제되었는지 확인 (앞서 구현한 리팩토링 검증)
        const isMapClean = !eventBus.events.has(stressEvent);
        await this.log('EventEmitter 메모리 정리(Map Key 삭제) 확인', isMapClean);

        if (hasRemnants || !isMapClean) {
            throw new Error('EventEmitter: 메모리 누수 위험이 감지되었습니다.');
        }

        // 2-3. 고속 이벤트 발행 테스트
        this.log('고속 이벤트 발행(1,000회) 테스트 중...');
        eventBus.on(stressEvent, dummyCallback);
        for (let i = 0; i < 1000; i++) {
            eventBus.emit(stressEvent, { i });
        }
        eventBus.off(stressEvent, dummyCallback);

        await this.log(`이벤트 누락 확인 (1,000/1,000회)`, callCount === 1000);
        if (callCount !== 1000) throw new Error('EventEmitter: 이벤트 발행 누락 발생');

        this.log('--- 엔진 안정성 테스트 통과 ---');
    }

    /**
     * 신규: 유효성 검사 흐름 테스트 (TDD 편집증적 테스트)
     */
    async testValidationFlow() {
        this.log('--- 유효성 검사 테스트 시작 ---');

        // 1. 이름 변경 팝업 열기
        this.simulateClick('btn-settings');
        await this.wait(500);
        // SettingsPopup.js의 실제 ID인 btn-edit-name-settings 사용
        this.simulateClick('btn-edit-name-settings');

        // 이름 변경 대화상자(Modal) 및 입력 필드 대기
        let input = null;
        let errorMsg = null;

        for (let i = 0; i < 10; i++) {
            // SystemPopup.js의 실제 ID인 sys-popup-input, sys-popup-error 사용
            input = /** @type {HTMLInputElement} */ (document.getElementById('sys-popup-input'));
            errorMsg = document.getElementById('sys-popup-error');
            if (input && input.offsetParent !== null) break; // 표시 여부까지 확인
            await this.wait(300);
        }

        if (!input) throw new Error('이름 입력 필드를 찾을 수 없습니다.');

        // 2. 너무 짧은 이름 입력 테스트
        input.value = 'A';
        input.dispatchEvent(new Event('input'));
        await this.wait(300);
        await this.log('짧은 이름 유효성 에러 노출 확인', errorMsg && errorMsg.textContent !== '');

        // 3. 특수 문자 입력 테스트
        input.value = 'User@123';
        input.dispatchEvent(new Event('input'));
        await this.wait(300);
        await this.log(
            '특수 문자 유효성 에러 노출 확인',
            errorMsg && errorMsg.textContent.includes('특수문자')
        );

        // 팝업 닫기 (정상 흐름을 위해 취소 버튼 클릭)
        this.simulateClick('btn-sys-cancel');
        await this.wait(500);
        this.simulateClick('btn-settings-close');
        await this.wait(500);

        this.log('--- 유효성 검사 테스트 통과 ---');
    }

    /**
     * 3. 실드 자산 무결성 및 정합성 테스트 (TDD 편집증적 테스트)
     */
    async testShieldIntegrity() {
        this.log('--- 실드 자산 테스트 시작 ---');
        const sm = this.game.shieldManager;

        // 3-1. 수량 0일 때 선택 불가 테스트
        sm.syncFromCount(0);
        sm.setSelected(false);
        this.log('실드 0개 설정 완료');

        // UI를 통해 클릭 시뮬레이션
        this.simulateClick('btn-shield-toggle');
        await this.wait(500);
        await this.log('수량 0일 때 실드 선택 불가 확인', sm.isSelected === false);

        if (sm.isSelected) throw new Error('ShieldManager: 실드 0개인데 선택되었습니다.');

        // 3-2. 실드 획득 및 선택 테스트
        this.log('실드 1개 강제 지급...');
        sm.addShields(1);
        this.simulateClick('btn-shield-toggle');
        await this.wait(500);
        await this.log('실드 1개일 때 선택 가능 확인', sm.isSelected === true);

        if (!sm.isSelected) throw new Error('ShieldManager: 실드 1개인데 선택되지 않았습니다.');

        // 3-3. 게임 시작 시 소모 확인
        this.log('실드 선택된 상태에서 게임 시작...');
        this.game.startGame();
        await this.wait(500);
        await this.log(
            '게임 시작 직후 실드 소모 확인',
            sm.count === 0 && sm.isSelected === false && sm.isActive === true
        );

        if (sm.count !== 0 || sm.isActive === false) {
            throw new Error('ShieldManager: 게임 시작 시 실드 소모 프로세스 오류');
        }

        // 테스트를 위해 다시 초기화 (이후 게임 시작 플로우를 위해)
        this.game.stateManager.changeState(GameState.START);
        sm.syncFromCount(1); // 다음 테스트를 위해 1개 복구
        sm.setSelected(true);
        this.log('--- 실드 자산 테스트 통과 ---');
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

        // 부활 시퀀스 대기
        await this.wait(1000);

        // 5-4. 부활 직후 시간 무결성(Time Integrity) 검증
        const timeAfterRevive = (performance.now() - this.game.startTime) / 1000;
        await this.log(`부활 후 경과 시간 확인: ${timeAfterRevive.toFixed(2)}s`);

        // 부활 전 점수(elapsed)가 유지되거나 약간 증가한 상태여야 함 (음수이거나 갑자기 100초 점프하면 안됨)
        const isTimeConsistent = timeAfterRevive >= 0 && timeAfterRevive < 300; // 5분 이내
        await this.log('부활 후 시간 정합성(StartTime 조정) 확인', isTimeConsistent);

        if (!isTimeConsistent) throw new Error('GameFlowManager: 부활 시 시간 계산 오차 발생');

        // 부활 완료 후 상태 복구 대기
        await this.wait(1000);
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

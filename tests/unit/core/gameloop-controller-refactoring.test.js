import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameLoopController } from '../../../js/core/GameLoopController.js';
import { Logger } from '../../../js/utils/Logger.js';
import GameState from '../../../js/states/GameState.js';

// ---- Mocks ----
vi.mock('../../../js/states/GameStateManager.js', () => ({
    default: class MockGameStateManager {
        addState() {}
        changeState() {}
        update() {}
        draw() {}
    }
}));
vi.mock('../../../js/states/GameStates.js', () => ({
    StartState: class {},
    IntroState: class {},
    PlayingState: class {},
    GameOverState: class {}
}));

describe('Core/GameLoopController Refactoring', () => {
    let loopController;
    let gameMock;

    beforeEach(() => {
        vi.clearAllMocks();
        gameMock = {
            state: GameState.START,
            player: { x: 0, y: 0 },
            backgroundManager: { update: vi.fn(), draw: vi.fn() },
            camera: {
                update: vi.fn(),
                applyTransform: vi.fn(),
                shakeOffset: { x: 0, y: 0 },
                scale: 1,
                focus: { x: 0, y: 0 }
            },
            gameFlowManager: { showGameOverScreen: vi.fn() },
            uiManager: { update: vi.fn(), draw: vi.fn() },
            effectManager: { update: vi.fn(), draw: vi.fn() },
            ctx: { setTransform: vi.fn(), clearRect: vi.fn(), save: vi.fn(), restore: vi.fn() },
            canvas: { width: 800, height: 600 },
            pixiReady: false
        };

        loopController = new GameLoopController(gameMock);
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        // Red Phase: 리팩토링 전이라 없음
        expect(loopController.logger).toBeDefined();
        expect(loopController.logger).toBeInstanceOf(Logger);
        expect(loopController.logger.className).toBe('GameLoopController');
    });

    it('start/stop 메서드는 Logger를 통해 상태 변경 로그를 남겨야 한다', () => {
        if (!loopController.logger) {
            expect(loopController.logger).toBeDefined();
            return;
        }

        const logSpy = vi.spyOn(loopController.logger, 'log');

        // window.requestAnimationFrame 모킹
        vi.stubGlobal(
            'requestAnimationFrame',
            vi.fn(() => 123)
        );
        vi.stubGlobal('cancelAnimationFrame', vi.fn());

        loopController.start();
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Game Loop Started'));

        loopController.stop();
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Game Loop Stopped'));

        vi.unstubAllGlobals();
    });

    it('심각한 프레임 드랍(Accumulator 클램핑) 발생 시 경고 로그를 남겨야 한다', () => {
        // loop 메서드 직접 호출하여 로직 검증
        if (!loopController.logger) {
            expect(loopController.logger).toBeDefined();
            return;
        }

        loopController.isRunning = true;
        loopController.lastFrameTime = 0;
        loopController.accumulator = 0;

        const warnSpy = vi.spyOn(loopController.logger, 'warn');
        vi.stubGlobal('requestAnimationFrame', vi.fn());

        // 1000ms 점프 -> accumulator가 1000이 됨 -> 250으로 클램핑 로직 동작
        loopController.loop(1000);

        expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Frame drop detected'));

        vi.unstubAllGlobals();
    });
});

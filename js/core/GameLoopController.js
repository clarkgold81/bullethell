import GameState from '../states/GameState.js';
import GameStateManager from '../states/GameStateManager.js';
import { StartState, IntroState, PlayingState, GameOverState } from '../states/GameStates.js';

/**
 * 게임 루프 컨트롤러
 * 게임의 update, draw, 메인 루프를 관리합니다.
 */
export class GameLoopController {
    constructor(game) {
        this.game = game;

        // 상태 매니저 초기화 및 상태 등록
        this.stateManager = new GameStateManager(this.game);
        this.stateManager.addState(GameState.START, new StartState(this.game));
        this.stateManager.addState(GameState.INTRO, new IntroState(this.game));
        this.stateManager.addState(GameState.PLAYING, new PlayingState(this.game));
        this.stateManager.addState(GameState.GAME_OVER, new GameOverState(this.game));

        // 초기 상태 설정
        this.stateManager.changeState(GameState.START);

        // Game 인스턴스에 매니저 노출 (상태 변경용)
        this.game.stateManager = this.stateManager;

        // [Optimization] Loop Binding
        this.boundLoop = this.loop.bind(this);
        this.rafId = null;
        this.isRunning = false;
    }

    /**
     * 루프 시작
     */
    start() {
        if (this.isRunning) return;
        this.isRunning = true;
        this.rafId = requestAnimationFrame(this.boundLoop);
    }

    /**
     * 루프 정지
     */
    stop() {
        this.isRunning = false;
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    /**
     * 게임 상태 업데이트
     */
    update(dt) {
        if (this.game.state === GameState.PAUSED) return;

        const timeScale = dt / (1000 / 60);

        this.game.backgroundManager.update(0.1, timeScale, {
            x: this.game.player.x,
            y: this.game.player.y
        });

        const cameraEvent = this.game.camera.update();
        if (cameraEvent === 'show_gameover') {
            this.game.gameFlowManager.showGameOverScreen();
        }

        // 상태별 업데이트 위임
        this.stateManager.update(dt, timeScale);

        // 공통 요소 업데이트
        this.game.uiManager.update();
        this.game.effectManager.update(timeScale);
    }

    /**
     * 게임 화면 그리기
     */
    draw() {
        this.game.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.game.ctx.clearRect(0, 0, this.game.canvas.width, this.game.canvas.height);

        this.game.ctx.save();
        this.game.camera.applyTransform(this.game.ctx);

        this.game.backgroundManager.draw(this.game.ctx);

        // 상태별 그리기 위임
        this.stateManager.draw(this.game.ctx);

        this.game.bulletManager.draw(this.game.ctx);
        this.game.effectManager.draw(this.game.ctx);

        this.game.ctx.restore();
        this.game.uiManager.draw(this.game.ctx);
    }

    /**
     * 메인 게임 루프
     */
    loop(timestamp) {
        if (!this.isRunning) return;

        // [Optimization] Schedule next frame immediately
        this.rafId = requestAnimationFrame(this.boundLoop);

        if (!this.game.lastTime) this.game.lastTime = timestamp;

        // Calculate dt using the provided high-resolution timestamp
        let dt = timestamp - this.game.lastTime;

        // [Improvement] Remove 60FPS cap to support high refresh rates (90Hz, 120Hz, 144Hz)
        if (dt <= 0) return;

        // Cap dt to prevent time jumps
        if (dt > 100) {
            dt = 16.6;
        }

        this.game.lastTime = timestamp;

        this.update(dt);
        this.draw();
    }
}

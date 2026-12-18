import GameState from '../states/GameState.js';
import GameStateManager from '../states/GameStateManager.js';
import { StartState, IntroState, PlayingState, GameOverState } from '../states/GameStates.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';

/**
 * 게임 루프 컨트롤러
 * 게임의 update, draw, 메인 루프를 관리합니다.
 */
export class GameLoopController {
    constructor(game) {
        this.game = game;
        this.logger = LoggerFactory.create('GameLoopController');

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

        // FPS 제어 및 고정 타임스텝 설정
        this.fps = 60;
        this.fpsInterval = 1000 / this.fps;
        this.lastFrameTime = 0;
        this.accumulator = 0;

        // [Zero-Allocation] GC 방지용 재사용 객체
        this._playerPos = { x: 0, y: 0 };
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
        this.lastFrameTime = performance.now();
        this.accumulator = 0;
        this.rafId = requestAnimationFrame(this.boundLoop);
        this.logger.log('Game Loop Started');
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
        this.logger.log('Game Loop Stopped');
    }

    /**
     * 게임 상태 업데이트
     */
    update(dt) {
        if (this.game.state === GameState.PAUSED) return;

        // dt는 항상 고정된 fpsInterval(16.66ms)이 들어오므로 timeScale은 1.0에 수렴함
        const timeScale = dt / (1000 / 60);

        if (this.game.player) {
            this._playerPos.x = this.game.player.x;
            this._playerPos.y = this.game.player.y;
            this.game.backgroundManager.update(0.1, timeScale, this._playerPos);
        } else {
            this.game.backgroundManager.update(0.1, timeScale, null);
        }

        const cameraEvent = this.game.camera.update();
        if (cameraEvent === 'show_gameover') {
            this.game.gameFlowManager.showGameOverScreen();
        }

        // 상태별 업데이트 위임
        this.stateManager.update(dt, timeScale);

        // 플레이어-HUD 근접 오버랩 체크 (겹칠 시 HUD 희미화)
        if (this.game.player && this.game.uiManager?.hud) {
            this.game.uiManager.hud.updateProximity(
                this.game.player.x,
                this.game.player.y,
                this.game.canvas
            );
        }

        // 공통 요소 업데이트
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

        // Pixi.js GameLayer에만 카메라 transform 적용 (UILayer는 고정)
        if (this.game.pixiReady && this.game.pixiApp && this.game.pixiGameLayer) {
            const camera = this.game.camera;

            // Shake offset 적용
            this.game.pixiGameLayer.x = camera.shakeOffset.x;
            this.game.pixiGameLayer.y = camera.shakeOffset.y;

            // Zoom 적용 (scale과 focus)
            if (camera.scale !== 1.0) {
                this.game.pixiGameLayer.scale.set(camera.scale);
                this.game.pixiGameLayer.pivot.set(camera.focus.x, camera.focus.y);
                this.game.pixiGameLayer.position.set(camera.focus.x, camera.focus.y);
            } else {
                this.game.pixiGameLayer.scale.set(1.0);
                this.game.pixiGameLayer.pivot.set(0, 0);
                this.game.pixiGameLayer.position.set(0, 0);
            }
        }

        this.game.backgroundManager.draw(this.game.ctx);

        // 상태별 그리기 위임
        this.stateManager.draw(this.game.ctx);

        // [Pixi.js] bulletManager.draw는 호출하지 않음
        // PixiBulletManager는 Pixi.js Application이 자동으로 렌더링
        // (Canvas 2D BulletManager는 빈 draw 메서드를 가지므로 호출해도 무방)
        // this.game.bulletManager.draw(this.game.ctx);

        this.game.effectManager.draw(this.game.ctx);

        this.game.ctx.restore();
        this.game.uiManager.draw(this.game.ctx);

        // Pixi's ticker is stopped; render once after the game and Canvas layers are synchronized.
        if (this.game.pixiReady && this.game.pixiApp) {
            this.game.pixiApp.render();
        }
    }

    /**
     * 메인 게임 루프
     */
    loop(timestamp) {
        if (!this.isRunning) return;

        // 다음 프레임 예약
        this.rafId = requestAnimationFrame(this.boundLoop);

        // 경과 시간 계산
        const elapsed = timestamp - this.lastFrameTime;
        this.lastFrameTime = timestamp;

        // 누적 시간에 실제 경과 시간 추가
        this.accumulator += elapsed;

        // [Embedded Optimization] Adaptive FPS
        // If system is lagging (frame time > 20ms) for too long, throttle to 30 FPS.
        const FRAME_BUDGET_60 = 18; // Slightly generous than 16.6ms
        const FRAME_BUDGET_30 = 33;

        if (elapsed > FRAME_BUDGET_60) {
            this.lagFrameCount = (this.lagFrameCount || 0) + 1;
        } else {
            this.lagFrameCount = Math.max(0, (this.lagFrameCount || 0) - 1);
        }

        // Throttle Trigger: sustained lag for ~60 frames (1 sec)
        if (!this.lowPowerMode && this.lagFrameCount > 60) {
            this.lowPowerMode = true;
            this.fps = 30;
            this.fpsInterval = 1000 / 30;
            this.logger.warn('System struggling. Throttling to 30 FPS mode.');
            this.lagFrameCount = 0;
        }
        // Recovery Trigger: sustained good performance for ~120 frames
        else if (this.lowPowerMode && this.lagFrameCount === 0) {
            this.recoveryFrameCount = (this.recoveryFrameCount || 0) + 1;
            if (this.recoveryFrameCount > 120) {
                this.lowPowerMode = false;
                this.fps = 60;
                this.fpsInterval = 1000 / 60;
                this.logger.log('Performance recovered. Restoring 60 FPS mode.');
                this.recoveryFrameCount = 0;
            }
        } else {
            this.recoveryFrameCount = 0;
        }

        // Accumulator Safety Cap (Spiral of Death prevention)
        // Hard cap at 250ms (same as before but explicit)
        if (this.accumulator > 250) {
            this.accumulator = 250;
        }

        // 고정 타임스텝 update
        // lowPowerMode일 때도 update(dt)는 33ms 단위로 호출됨 -> 게임 속도(timeScale)는 자동 보정
        // 단, timeScale 계산 로직이 update 내부에 있으므로 확인 필요
        while (this.accumulator >= this.fpsInterval) {
            this.update(this.fpsInterval);
            this.accumulator -= this.fpsInterval;
        }

        this.game.uiManager.update();
        this.draw();
    }
}

import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import AnalyticsService from '../services/AnalyticsService.js';
import { AnalyticsEvents } from '../config/Constants.js';

/**
 * GameEventHandler.js
 * 게임의 브라우저 이벤트(리사이즈, 가시성 변경 등)를 처리합니다.
 */
export default class GameEventHandler {
    constructor(game) {
        this.game = game;
        this.onResize = this.handleResize.bind(this);
        this.onVisibilityChange = this.handleVisibilityChange.bind(this);
    }

    bindEvents() {
        window.addEventListener('resize', this.onResize);
        document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    unbindEvents() {
        window.removeEventListener('resize', this.onResize);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }

    handleResize() {
        // 입력 기능 활성화 중 리사이즈(키보드 등) 무시
        if (
            document.activeElement &&
            (document.activeElement.tagName === 'INPUT' ||
                document.activeElement.tagName === 'TEXTAREA')
        ) {
            return;
        }

        // [Toss Fix] 토스 플랫폼에서는 키보드 팝업 등으로 인한 리사이즈를 무시함
        if (
            CONFIG.PLATFORM === 'TOSS' &&
            typeof window['game'] !== 'undefined' &&
            window['game'].initialized
        ) {
            return;
        }

        if (this.game.camera) this.game.camera.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
        if (this.game.backgroundManager)
            this.game.backgroundManager.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
        if (this.game.pixiNebula)
            this.game.pixiNebula.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
        if (this.game.screens?.start?.pixiScreen) {
            this.game.screens.start.pixiScreen.layout();
        }
        if (this.game.uiManager?.hud?.pixiHUD) {
            this.game.uiManager.hud.pixiHUD.layout();
        }
        if (this.game.screens?.gameover?.pixiGameOver) {
            this.game.screens.gameover.pixiGameOver.layout();
        }
        if (this.game.uiController) this.game.uiController.recalcStartScreenPosition();
    }

    handleVisibilityChange() {
        if (document.hidden) {
            AnalyticsService.logEvent(AnalyticsEvents.GAME_PAUSE);
            this.game.soundManager.suspendContext();
            this.game.soundManager.stopBGM();
            this.game.pauseStartTime = performance.now();
        } else {
            AnalyticsService.logEvent(AnalyticsEvents.GAME_RESUME);
            this.game.soundManager.resumeContext();

            if (this.game.pauseStartTime > 0) {
                const pauseDuration = performance.now() - this.game.pauseStartTime;

                if (this.game.state === GameState.PLAYING || this.game.state === GameState.INTRO) {
                    this.game.startTime += pauseDuration;
                    this.game.introStartTime += pauseDuration;
                }
                this.game.pauseStartTime = 0;

                if (this.game.state === GameState.PLAYING || this.game.state === GameState.INTRO) {
                    this.game.soundManager.playBGM('bgm', 0.1);
                } else if (this.game.state === GameState.START) {
                    // Home screen BGM was stopped while the page was hidden.
                    this.game.soundManager.playBGM('bgm_lobby');
                }
            }
        }
    }
}

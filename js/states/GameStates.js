/**
 * GameStates.js
 * 각 게임 상태별 구체적인 로직을 정의합니다.
 */
import BaseState from './BaseState.js';
import CONFIG from '../config/Config.js';
import GameState from './GameState.js';
import { hapticManager } from '../services/HapticManager.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';

/**
 * START: 시작 화면 상태
 */
export class StartState extends BaseState {
    update(dt, timeScale) {
        // UI 컨트롤러를 통해 플레이어 부유 위치 업데이트
        this.game.updateStartScreenPlayerPosition();
    }
    draw(ctx) {
        // 시작 화면용 거대 플레이어 출력
        this.game.screens.start.drawVirtualPlayer(2.0);
    }
}

/**
 * INTRO: 게임 시작 전 출현 연출 상태
 */
export class IntroState extends BaseState {
    onEnter() {
        this.game.introStartTime = performance.now();
    }
    update(dt, timeScale) {
        const now = performance.now();
        const introDuration = CONFIG.gameplay.introDuration;
        const elapsedIntro = now - this.game.introStartTime;
        const progress = Math.min(elapsedIntro / introDuration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);

        const targetX = CONFIG.canvasWidth / 2;
        const targetY = CONFIG.canvasHeight - CONFIG.gameplay.playerStartYOffset;

        this.game.player.x = this.game.introStartX + (targetX - this.game.introStartX) * ease;
        this.game.player.y = this.game.introStartY + (targetY - this.game.introStartY) * ease;
        this.game.player.targetX = this.game.player.x;
        this.game.player.targetY = this.game.player.y;

        if (progress >= 1) {
            this.game.stateManager.changeState(GameState.PLAYING);
        }
    }
    draw(ctx) {
        const progress = Math.min((performance.now() - this.game.introStartTime) / CONFIG.gameplay.introDuration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);
        const scale = 2.0 - (1.0 * ease);
        this.game.player.draw(ctx, scale);
    }
}

/**
 * PLAYING: 실제 게임 진행 상태
 */
export class PlayingState extends BaseState {
    onEnter() {
        // 부활한 경우가 아닐 때만 시작 시간을 재설정 (부활 시에는 기존 시간에 일시정지 시간을 더해서 보정함)
        if (!this.game.hasRevived) {
            this.game.startTime = performance.now();
        }
        this.game.inputHandler.resetPlayerAnchor();
    }
    update(dt, timeScale) {
        const now = performance.now();
        const elapsed = (now - this.game.startTime) / 1000;

        this.game.player.update(dt, timeScale);

        // Trail 효과
        if (Math.random() < CONFIG.effects.trail.chance * timeScale) {
            this.game.effectManager.createTrail(this.game.player.x, this.game.player.y + 10);
        }

        this.game.bulletSpawner.update(dt, elapsed, this.game.player);
        this.game.bulletManager.update(dt, this.game.player, () => {
            if (this.game.player.isShieldActive) {
                this.game.player.isShieldActive = false;
                this.game.player.setInvincible(true, 1500);
                this.game.soundManager.playSFX('revive');
                hapticManager.medium();
                this.game.effectManager.createExplosion(this.game.player.x, this.game.player.y, CONFIG.colors.god);
                return;
            }
            if (this.game.player.isInvincible) return;

            this.game.soundManager.playSFX('explosion');
            hapticManager.heavy();
            this.game.gameOver();

            setTimeout(() => {
                this.game.soundManager.playSFX('gameover');
            }, 2500);
        }, timeScale);

        const roundedTime = Math.floor(elapsed * 100) / 100;
        const score = Math.floor(roundedTime * CONFIG.gameplay.scoreMultiplier);
        
        if (this.game.score !== score) {
            this.game.score = score;
            // 점수 변경 이벤트 발행
            eventBus.emit(EVENTS.GAME.SCORE_UPDATED, {
                score,
                time: roundedTime
            });
        }
    }
    draw(ctx) {
        this.game.player.draw(ctx, 1.0);
    }
}

/**
 * GAME_OVER: 게임 오버 상태
 */
export class GameOverState extends BaseState {
    update(dt, timeScale) {
        this.game.bulletManager.update(dt, null, null, timeScale);
    }
    draw(ctx) {
        // 플레이어는 그리지 않음 (폭발 효과만 남음)
    }
}

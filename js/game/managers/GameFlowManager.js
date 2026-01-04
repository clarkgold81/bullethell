import CONFIG from '../../config/Config.js';
import GameState from '../../states/GameState.js';
import { GameConfig, SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authManager from '../../services/AuthManager.js';

/**
 * 게임 흐름 관리 클래스
 * 게임 오버, 부활 등의 게임 흐름을 관리합니다.
 */

export default class GameFlowManager {
    constructor(game) {
        this.game = game;
    }

    handleGameOver() {
        this.game.stateManager.changeState(GameState.GAME_OVER);
        this.game.deathTime = performance.now();

        // Release Back Event
        if (this.game.backEventCleanup) {
            this.game.backEventCleanup();
            this.game.backEventCleanup = null;
        }

        // UI Updates (Keep dev mode status if active)
        this.game.uiManager.setDevMode(CONFIG.isDev);

        // Camera Zoom
        this.game.camera.startZoomSequence('gameover', this.game.player.x, this.game.player.y);

        // Visual Effects
        this.game.effectManager.createExplosion(
            this.game.player.x,
            this.game.player.y,
            CONFIG.colors.primary,
            CONFIG.effects.explosionCount * 2,
            2.5
        );
        this.game.effectManager.shakeScreen();

        // Audio
        this.game.soundManager.fadeOutBGM(0.5);
    }

    async showGameOverScreen() {
        const elapsed = (this.game.deathTime - this.game.startTime) / 1000; // Update Score
        const finalScore = Math.floor(Math.max(0, elapsed) * CONFIG.gameplay.scoreMultiplier);

        // Sync game score
        this.game.score = finalScore;

        this.game.screens.gameover.show({
            points: finalScore,
            time: elapsed.toFixed(2),
            hasRevived: this.game.hasRevived
        });

        // 리더보드 점수 제출 (Direct Call to SupabaseManager)
        // 백그라운드 비동기 처리
        const userId = authManager.getUserId();
        if (userId) {
            supabaseManager
                .submitScore(userId, finalScore, {
                    duration_sec: elapsed.toFixed(2),
                    used_shield: this.game.hasRevived // 부활 여부 등 메타데이터 전달
                })
                .then((result) => {
                    // 리더보드 팝업 캐시 무효화 (데이터 변경됨)
                    this.game.uiManager.popupManager.leaderboardPopup.invalidateCache();

                    if (result) {
                        // 1. 신기록 뱃지 표시
                        this.game.screens.gameover.showNewRecordBadge(
                            result.isNewRecord,
                            result.rank,
                            result.dailyRank
                        );

                        // 2. Rank 업데이트
                        if (result.rank !== undefined && result.rank !== null) {
                            this.game.screens.gameover.updateRank(result.rank, result.dailyRank);

                            // [Analytics] 유저 랭크 속성 업데이트
                            AnalyticsManager.setUserRank(result.rank);
                        }
                    }
                })
                .catch((e) => {
                    console.warn('Leaderboard submission logic error:', e);
                });
        }

        // Randomize Sparkle Positions
        const sparkles = document.querySelectorAll('.sparkle');
        sparkles.forEach((sparkle) => {
            const sparkleEl = /** @type {any} */ (sparkle);
            // Random Top/Left within container (-20% to 120%)
            const randomTop = Math.random() * 140 - 20;
            const randomLeft = Math.random() * 140 - 20;
            const randomDelay = Math.random() * 2; // 0~2s random delay

            sparkleEl.style.top = `${randomTop}%`;
            sparkleEl.style.left = `${randomLeft}%`;
            sparkleEl.style.animationDelay = `${randomDelay}s`;
        });
    }

    async handleRevive() {
        // Prevent concurrent/re-entrant revive attempts
        if (this.game.hasRevived) return;
        if (this._reviveInProgress) return;
        this._reviveInProgress = true;

        if (this.game.uiManager) {
            this.game.uiManager.setInteractionLocked(true);
        }

        try {
            // 부활 버튼 클릭 시 잔여 SFX(폭발음 등) 즉시 중단
            this.game.soundManager.stopAllSFX();
            // AnalyticsManager.logReviveClick(); // Moved to UI layer (GameOverPopup)

            const success = await this.game.adsManager.showRewardedAd('revive'); // 부활용 광고
            if (success) {
                // Ensure only applied once
                if (!this.game.hasRevived) {
                    this.game.hasRevived = true;

                    // Camera & UI
                    this.game.camera.startZoomSequence(
                        'revive',
                        this.game.player.x,
                        this.game.player.y
                    );
                    this.game.screens.gameover.hide();

                    // Reset Field
                    this.game.bulletManager.reset();
                    this.game.bulletSpawner.reset();
                    this.game.effectManager.reset();

                    // Effects
                    this.game.soundManager.playSFX(SoundKeys.REVIVE);
                    this.game.effectManager.createImplosion(
                        this.game.player.x,
                        this.game.player.y,
                        CONFIG.colors.god, // Gold에서 Cyan으로 변경
                        CONFIG.effects.explosionCount * 2,
                        2.5
                    );

                    // Resume Timer
                    setTimeout(() => {
                        this.game.soundManager.playSFX(SoundKeys.IMPLOSION);
                        AnalyticsManager.logEvent(AnalyticsEvents.GAME_REVIVE_SUCCESS); // [Analytics] Revive Success
                        this.resumeGameAfterRevive();
                    }, GameConfig.Animation.REVIVE_PROCESS_WAIT);
                }
            } else {
                this.game.screens.gameover.onReviveFailed();
            }
        } finally {
            this._reviveInProgress = false;
            if (this.game.uiManager) {
                this.game.uiManager.setInteractionLocked(false);
            }
        }
    }

    resumeGameAfterRevive() {
        this.game.uiManager.setGameUI(true);

        this.game.player.targetX = this.game.player.x;
        this.game.player.targetY = this.game.player.y;
        this.game.player.setInvincible(true, GameConfig.Physics.PLAYER_INVINCIBLE_DURATION);

        this.game.stateManager.changeState(GameState.PLAYING);
        this.game.soundManager.playBGM();

        // Adjust Start Time to account for pause
        const now = performance.now();
        let pauseDuration = now - this.game.deathTime;

        console.log(`[Revive Debug] DeathTime: ${this.game.deathTime}, Now: ${now}`);
        console.log(`[Revive Debug] Raw Pause Duration: ${pauseDuration}`);

        // 안전장치: 일시 정지 시간이 음수이거나 비정상적이면 보정
        if (pauseDuration < 0) {
            console.warn(`[Revive Debug] Negative pause duration detected! Resetting to 0.`);
            pauseDuration = 0;
        }

        const oldStartTime = this.game.startTime;
        this.game.startTime += pauseDuration;
        console.log(`[Revive Debug] Valid PauseDuration: ${pauseDuration}`);
        console.log(`[Revive Debug] StartTime Adjusted: ${oldStartTime} -> ${this.game.startTime}`);

        // BulletSpawner의 시간도 동기화 (패턴이 갑자기 건너뛰지 않도록)
        if (this.game.bulletSpawner) {
            // Older implementations tracked `lastSpawnTime`. Newer `BulletSpawner` uses `timer` and
            // `totalElapsed`. Only adjust `lastSpawnTime` if it exists and is numeric. Otherwise
            // reset `timer` to avoid an immediate spawn burst and update `totalElapsed` (seconds).
            if (typeof this.game.bulletSpawner.lastSpawnTime === 'number') {
                const oldSpawnTime = this.game.bulletSpawner.lastSpawnTime;
                this.game.bulletSpawner.lastSpawnTime += pauseDuration;
                console.log(
                    `[Revive Debug] BulletSpawner logic adjusted: ${oldSpawnTime} -> ${this.game.bulletSpawner.lastSpawnTime}`
                );
            } else {
                console.log(
                    '[Revive Debug] BulletSpawner.lastSpawnTime not present - resetting timer and adjusting totalElapsed.'
                );
                if (typeof this.game.bulletSpawner.timer === 'number') {
                    this.game.bulletSpawner.timer = 0;
                }
                if (typeof this.game.bulletSpawner.totalElapsed === 'number') {
                    this.game.bulletSpawner.totalElapsed += pauseDuration / 1000;
                }
            }
        }
    }
}

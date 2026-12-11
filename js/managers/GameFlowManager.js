import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import { SoundKeys, AnalyticsEvents } from '../config/Constants.js';
import AnalyticsService from '../services/AnalyticsService.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import authService from '../services/AuthService.js';
import { dailyMissionService } from '../services/DailyMissionService.js';
import { tournamentService } from '../services/TournamentService.js';
import { seasonPassService } from '../services/SeasonPassService.js';
import { BaseManager } from '../core/BaseManager.js';

/**
 * 게임 흐름 관리 클래스
 * 게임 오버, 부활 등의 게임 흐름을 관리합니다.
 */

export default class GameFlowManager extends BaseManager {
    constructor(game) {
        super('GameFlowManager');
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

        // 최고 기록 갱신 및 데이터 저장 (로컬 SSoT)
        let isNewRecord = false;
        try {
            const { persistenceService } = await import('../services/PersistenceService.js');
            isNewRecord = persistenceService.updateBestScore(finalScore);
            persistenceService.incrementPlayCount();
        } catch (e) {
            console.error('Persistence update error:', e);
        }

        // 데일리 미션 진행도 기록 (코인 경제는 랭킹 스코어와 무관)
        try {
            dailyMissionService.recordRun({
                elapsedSec: elapsed,
                grazeCount: this.game.bulletManager?.grazeCount ?? 0,
                score: finalScore
            });
        } catch (e) {
            console.error('Daily mission recordRun error:', e);
        }

        // 시즌 패스 XP 적립
        try {
            seasonPassService.recordRun({ elapsedSec: elapsed, score: finalScore });
        } catch (e) {
            console.error('Season pass recordRun error:', e);
        }

        // 토너먼트 판이면 주차 최고 기록 갱신 후 테마 해제 (다음 판은 일반 규칙)
        const tournamentTheme = this.game.tournamentTheme ?? null;
        if (tournamentTheme) {
            try {
                tournamentService.recordBest(finalScore, elapsed);
            } catch (e) {
                console.error('Tournament recordBest error:', e);
            }
            this.game.tournamentTheme = null;
        }

        this.game.screens.gameover.show({
            points: finalScore,
            time: elapsed.toFixed(2)
        });

        // 신기록 뱃지 표시 (로컬 데이터 기준)
        if (isNewRecord) {
            this.game.screens.gameover.showNewRecordBadge({ isNewRecord: true });
        }

        // 리더보드 점수 제출 (로깅용)
        const userId = authService.getUserId();
        if (userId) {
            this.game.scoreSyncPromise = supabaseManager
                .submitScore(userId, finalScore, {
                    duration_sec: elapsed.toFixed(2),
                    // 부활 기능 없음 (공정성 원칙). 실드 사용 여부만 구분한다.
                    used_revive: false,
                    shield_used: !!this.game.shieldUsedThisRun,
                    ...(tournamentTheme
                        ? {
                              tournament_week: tournamentTheme.weekKey,
                              tournament_theme: tournamentTheme.id
                          }
                        : {})
                })
                .then(() => {
                    // 리더보드 팝업 캐시 무효화 및 순위 스냅샷 갱신
                    this.game.uiManager.popupManager.leaderboardPopup?.invalidateCache();
                    return supabaseManager.preloadRankSnapshot(true);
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
}

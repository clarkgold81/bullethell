/**
 * GameStates.js
 * 각 게임 상태별 구체적인 로직을 정의합니다.
 */
import BaseState from './BaseState.js';
import CONFIG from '../config/Config.js';
import GameState from './GameState.js';
import { hapticService } from '../services/HapticService.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';
import AnalyticsService from '../services/AnalyticsService.js';
import { platformService } from '../services/PlatformService.js';
import { SoundKeys, AnalyticsEvents } from '../config/Constants.js';
import { gsap } from 'gsap';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import authService from '../services/AuthService.js';
import { persistenceService } from '../services/PersistenceService.js';
import { STORAGE_KEYS } from '../utils/StorageKeys.js';
import GrazeScorer from '../utils/GrazeScorer.js';

/**
 * START: 시작 화면 상태
 */
export class StartState extends BaseState {
    onEnter() {
        this.game.setPixiUIInteractive?.(true);
        supabaseManager.preloadRankSnapshot().catch((error) => {
            this.logger.warn('Rank snapshot unavailable for this session:', error);
        });

        this.game.screens.gameover.hide();
        this.game.screens.start.show();

        // 게임 종료 후 제출한 점수가 반영되면 순위 뱃지와 리더보드를 갱신
        const pendingSync = this.game.scoreSyncPromise;
        if (pendingSync) {
            pendingSync.finally(() => {
                this.game.uiManager.popupManager.leaderboardPopup?.invalidateCache();
                this.game.screens.start.updateMyRank();
            });
        }

        if (this.game.adService) {
            this.game.adService.showBanner();
        }

        // 리더보드 등에서 돌아올 때 상호작용 잠금 해제 안전장치
        this.game.uiManager.setInteractionLocked(false);

        // 로비 BGM 재생
        this.game.soundManager.playBGM(SoundKeys.BGM_LOBBY);

        // 게임 종료 후 홈 화면 복귀 시 대기 중인 업데이트 팝업이 있으면 즉시 표시
        /** @type {any} */ (window).__showPendingAppUpdate?.();

        // [Fix] 카메라 리셋 (게임 오버 줌 상태가 남아있을 수 있음)
        this.game.camera.reset();

        // [Fix] 플레이어 상태 리셋 (가시성, 알파, 위치 초기화 보장)
        const savedShield = !!(this.game.isShieldEquipped || this.game.player.hasShield);
        this.game.player.reset();
        this.game.player.hasShield = savedShield;
        if (this.game.player.renderer) {
            this.game.player.renderer.setVisible(true);
        }
        this.game.player.blinkAlpha = 1;
    }

    update(dt, timeScale) {
        // UI 컨트롤러를 통해 플레이어 부유 위치 업데이트
        this.game.updateStartScreenPlayerPosition();

        // [Fix] 기존 총알들이 자연스럽게 화면 밖으로 사라지도록 업데이트 호출 (충돌 체크는 제외)
        if (this.game.bulletManager) {
            this.game.bulletManager.update(dt, null, null, timeScale);
        }
    }

    draw(ctx) {
        // 시작 화면용 거대 플레이어 출력 (Pixi/Canvas 공용) - 홈 화면 크기 20% 확대 (2.0 -> 2.4)
        this.game.player.draw(ctx, 2.4);
    }
}

/**
 * INTRO: 게임 시작 전 출현 연출 상태
 */
export class IntroState extends BaseState {
    onEnter(data = { invincible: false }) {
        const { invincible = false } = data;

        this.logger.log('[IntroState] Initializing game setup');
        this.game.setPixiUIInteractive?.(false);

        if (this.game.adService) {
            this.game.adService.hideBanner();
        }

        // 분석
        AnalyticsService.logEvent(AnalyticsEvents.GAME_START);

        // 게임 시작 시 play_count 증가 (단순화)
        this.game.playCount++;
        // 서버에 play_count 동기화
        const userId = authService.getUserId();
        if (userId) {
            supabaseManager
                .incrementPlayCount(userId)
                .then((newCount) => {
                    if (newCount) {
                        this.game.persistentPlayCount = newCount;
                    }
                })
                .catch((err) => {
                    // Fallback: 오프라인 시 로컬 카운트 사용
                    this.game.persistentPlayCount = (this.game.persistentPlayCount || 0) + 1;
                });
        } else {
            // 비로그인: 로컬 카운트만 증가
            this.game.persistentPlayCount = (this.game.persistentPlayCount || 0) + 1;
        }

        // 사운드 페이드아웃 및 시작음
        this.game.soundManager.playSFX(SoundKeys.START, 1.0, 1.8);
        this.game.soundManager.fadeOutBGM(1.5);

        // UI 정리 (게임오버만 먼저 숨김)
        this.game.screens.gameover.hide();

        // 카메라 및 플레이어 초기 위치 설정
        this.game.camera.reset();

        // [Fix] StartScreen을 숨기기 전에 위치를 계산해야 getBoundingClientRect가 정상 작동함
        const currentPlaceholderPos = this.game.uiController.recalcStartScreenPosition();
        if (currentPlaceholderPos) {
            this.game.player.x = currentPlaceholderPos.x;
            this.game.player.y = currentPlaceholderPos.y;
        }

        // 위치 계산 후 시작 화면 숨김
        this.game.screens.start.hide();

        const startX = this.game.player.x;
        const startY = this.game.player.y;
        const savedShield = !!(this.game.isShieldEquipped || this.game.player.hasShield);
        this.game.shieldUsedThisRun = savedShield;

        // 플레이어 리셋
        this.game.player.reset();
        this.game.player.hasShield = savedShield;
        this.game.isShieldEquipped = false;
        persistenceService.setItem(STORAGE_KEYS.SHIELD_EQUIPPED, false);

        this.game.player.x = startX;
        this.game.player.y = startY;
        this.game.introStartX = startX;
        this.game.introStartY = startY;

        this.game.player.setInvincible(invincible);

        // 매니저들 리셋
        this.game.bulletManager.reset();
        this.game.bulletSpawner.reset();
        this.game.bulletSpawner.setModifiers?.(null);
        this.game.effectManager.reset();

        this.game.hasRevived = false;
        this.game.score = 0;
        this.game.pauseStartTime = 0;
        this.game.startTime = performance.now();
        this.game.introStartTime = performance.now();
        if (
            this.game.eventHandler?.isPaused &&
            (typeof document === 'undefined' || !document.hidden)
        ) {
            this.game.eventHandler.resumeFromBackground?.();
        }

        // UI 메시지
        this.game.uiManager.reset();
        this.game.uiManager.setGameUI(true);
        this.game.uiManager.setDevMode(CONFIG.isDev);

        const msg = this.game.localization.get('start_message');
        this.game.uiManager.showStartMessage(msg);

        // 히스토리 관리 (웹)
        if (!platformService.isNative) {
            try {
                history.pushState(null, '', location.href);
            } catch (e) {
                console.error('History API not supported', e);
            }
        }
    }

    update(dt, timeScale) {
        const now = performance.now();
        const introDuration = CONFIG.gameplay.introDuration;
        const elapsedIntro = now - this.game.introStartTime;
        const progress = Math.max(0, Math.min(elapsedIntro / introDuration, 1));
        const ease = 1 - Math.pow(1 - progress, 3);

        const targetX = CONFIG.canvasWidth / 2;
        const targetY = CONFIG.canvasHeight - CONFIG.gameplay.playerStartYOffset;

        this.game.player.x = this.game.introStartX + (targetX - this.game.introStartX) * ease;
        this.game.player.y = this.game.introStartY + (targetY - this.game.introStartY) * ease;
        this.game.player.targetX = this.game.player.x;
        this.game.player.targetY = this.game.player.y;

        if (progress >= 1) {
            this.logger.log('[IntroState] Animation complete. Switching to PLAYING.');
            this.game.stateManager.changeState(GameState.PLAYING);
        }
    }

    draw(ctx) {
        const progress = Math.max(
            0,
            Math.min(
                (performance.now() - this.game.introStartTime) / CONFIG.gameplay.introDuration,
                1
            )
        );
        const ease = 1 - Math.pow(1 - progress, 3);
        const scale = 2.4 - 1.4 * ease;
        this.game.player.draw(ctx, scale);
    }
}

/**
 * PLAYING: 실제 게임 진행 상태
 */
export class PlayingState extends BaseState {
    onEnter() {
        this.logger.log('[PlayingState] Game started! Input fully enabled.');
        if (!this.game.hasRevived) {
            this.game.pauseStartTime = 0;
            this.game.startTime = performance.now();
            // 근접 회피 보너스 초기화
            if (!this.game.grazeScorer) {
                this.game.grazeScorer = new GrazeScorer(CONFIG.gameplay.graze);
            }
            this.game.grazeScorer.reset();
            this.game.grazeBonus = 0;
            this._lastGrazeCount = this.game.bulletManager.grazeCount ?? 0;
        }
        this.game.inputHandler.resetPlayerAnchor();

        // BGM 재생 연출 (인트로 직후)
        gsap.delayedCall(0.3, () => {
            if (this.game.state === GameState.PLAYING) {
                this.game.soundManager.playBGM(SoundKeys.BGM_MAIN, 0.1);
            }
        });
    }

    update(dt, timeScale) {
        const now = performance.now();
        const elapsed = (now - this.game.startTime) / 1000;

        this.game.player.update(dt, timeScale);

        // 플레이어 주변 랜덤 파티클 효과 (Pop Effect)
        if (Math.random() < CONFIG.effects.pop.chance * timeScale) {
            const player = this.game.player;
            const color = player.isInvincible ? CONFIG.colors.god : CONFIG.colors.primary;

            // EffectManager 내부에서 무작위 분산을 처리함
            this.game.effectManager.createPop(player.x, player.y, player.vx, player.vy, color);
        }
        this.game.bulletSpawner.update(dt, elapsed, this.game.player);
        this.game.bulletManager.update(
            dt,
            this.game.player,
            () => {
                if (this.game.player.isInvincible) return;

                // 🛡️ 실드가 있는 경우: 1회 피격 방어
                if (this.game.player.hasShield) {
                    this.game.player.hasShield = false;
                    this.game.soundManager.playSFX(SoundKeys.IMPLOSION);
                    this.game.effectManager.createExplosion(
                        this.game.player.x,
                        this.game.player.y,
                        CONFIG.colors.god,
                        25,
                        2.0
                    );
                    this.game.effectManager.shakeScreen();
                    // 1.5초(1500ms) 무적 부여 (연속 피격 방지)
                    this.game.player.setInvincible(true, 1500);
                    return;
                }

                // 충돌 발생 -> 게임 오버 상태로 전환
                this.game.stateManager.changeState(GameState.GAME_OVER);
            },
            timeScale
        );

        this._handleGrazes(now);

        const roundedTime = Math.floor(elapsed * 100) / 100;
        const score =
            Math.floor(roundedTime * CONFIG.gameplay.scoreMultiplier) + (this.game.grazeBonus || 0);

        if (this.game.score !== score) {
            this.game.score = score;
            eventBus.emit(EVENTS.GAME.SCORE_UPDATED, {
                score,
                time: roundedTime
            });
        }
    }

    /**
     * 이번 프레임의 근접 회피를 보너스 점수로 바꾸고 화면 연출 이벤트를 보낸다.
     * @param {number} now
     */
    _handleGrazes(now) {
        const scorer = this.game.grazeScorer;
        if (!scorer) return;
        const count = this.game.bulletManager.grazeCount ?? 0;
        const delta = count - (this._lastGrazeCount ?? 0);
        this._lastGrazeCount = count;

        if (delta > 0 && this.game.state === GameState.PLAYING) {
            const result = scorer.register(delta, now);
            this.game.grazeBonus = result.total;
            const player = this.game.player;
            this.game.effectManager.createPop(player.x, player.y, 0, 0, CONFIG.colors.white);
            this.game.effectManager.createPop(player.x, player.y, 0, 0, CONFIG.colors.primary);
            this.game.soundManager.playSFX(SoundKeys.GRAZE, 0.5, 1.05);
            hapticService.light();
            eventBus.emit(EVENTS.GAME.GRAZE, {
                ...result,
                count,
                x: player.x,
                y: player.y
            });
        } else if (scorer.expire(now)) {
            eventBus.emit(EVENTS.GAME.GRAZE, { points: 0, chain: 0, total: scorer.total, count });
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
    onEnter() {
        this.logger.log('[GameOverState] Processing game over');
        this.game.setPixiUIInteractive?.(true);

        this.game.uiManager.setGameUI(false);
        this.game.deathTime = performance.now();

        // 카메라 연출 및 상태 리셋 (줌 상태에서 메인으로 돌아올 때 보장)
        this.game.camera.reset();

        // [Pixi.js] 죽었을 때 플레이어 숨김
        if (this.game.player.renderer.isPixi) {
            this.game.player.renderer.setVisible(false);
        }

        // 효과 및 사운드
        this.game.soundManager.playSFX(SoundKeys.EXPLOSION);
        hapticService.heavy();
        this.game.soundManager.fadeOutBGM(0.5);

        gsap.delayedCall(2.2, () => {
            this.game.soundManager.playSFX(SoundKeys.GAMEOVER);
        });

        // 카메라 연출
        this.game.camera.startZoomSequence('gameover', this.game.player.x, this.game.player.y);

        // 폭발 이펙트 (충격파, 플래시, 쉐이크가 매니저 내부에서 통합 실행됨)
        this.game.effectManager.createExplosion(
            this.game.player.x,
            this.game.player.y,
            CONFIG.colors.primary,
            CONFIG.effects.explosionCount * 2,
            2.0
        );

        // 점수 계산 및 분석
        const finalElapsed = (this.game.deathTime - this.game.startTime) / 1000;
        this.game.score =
            Math.round(finalElapsed * CONFIG.gameplay.scoreMultiplier) + (this.game.grazeBonus || 0);

        AnalyticsService.logEvent(AnalyticsEvents.GAME_OVER, {
            score: this.game.score,
            survival_time: parseFloat(finalElapsed.toFixed(2))
        });
        // 팝업 표시 지연 실행 (GameFlowManager에서 수행하므로 여기서는 UI 상태만 정리)
    }

    update(dt, timeScale) {
        this.game.bulletManager.update(dt, null, null, timeScale);
    }

    draw(ctx) {
        // 죽었을 때는 플레이어를 그리지 않음
    }
}

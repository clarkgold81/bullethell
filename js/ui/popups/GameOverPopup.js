import BasePopup from './BasePopup.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import CONFIG from '../../config/Config.js';
import { AnalyticsEvents } from '../../config/Constants.js';
import { delay } from '../../utils/AsyncUtils.js';
import { gsap } from 'gsap';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authService from '../../services/AuthService.js';
import PixiGameOver from '../pixi/PixiGameOver.js';

/**
 * 게임 오버 팝업 클래스
 * 게임 종료 시 결과와 재시작/홈 옵션을 제공합니다.
 */
export default class GameOverPopup extends BasePopup {
    constructor(elementId, popupManager, game, localization, callbacks) {
        super(elementId, popupManager);
        this.game = game;
        this.localization = localization;
        this.callbacks = callbacks;

        this.titleElement = this.qs('h2');
        this.pixiGameOver = null;

        // 게임 오버 팝업은 홈 이동 선택이 필수적이므로 바깥 클릭으로 닫히지 않게 설정
        this.closeOnOutsideClick = false;

        this.mount();
        if (this.game?.pixiReady && this.game?.pixiUILayer) {
            this.pixiGameOver = new PixiGameOver(this.game.pixiUILayer, {
                onRestart: () => {
                    this.logAnalyticsEvent(AnalyticsEvents.GAMEOVER_RESTART_CLICK);
                    this.callbacks.onRestart?.();
                },
                onHome: () => {
                    this.logAnalyticsEvent(AnalyticsEvents.GAMEOVER_HOME_CLICK);
                    this.callbacks.onHome?.();
                }
            });
            if (this.element) this.element.style.display = 'none';
        }
    }

    onUnmount() {
    }

    bindEvents() {
        const btnRestart = this.qs('#btn-restart');
        if (btnRestart) {
            this.bindFastClick(btnRestart, () => {
                this.logAnalyticsEvent(AnalyticsEvents.GAMEOVER_RESTART_CLICK); // [Analytics] Restart Click
                if (this.callbacks.onRestart) this.callbacks.onRestart();
            });
        }

        const btnHome = this.qs('#btn-home');

        if (btnHome) {
            this.bindFastClick(btnHome, () => {
                this.logAnalyticsEvent(AnalyticsEvents.GAMEOVER_HOME_CLICK); // [Analytics] Home Click
                if (this.callbacks.onHome) this.callbacks.onHome();
            });
        }
    }

    show(data) {
        const { points, time } = data;

        if (this.pixiGameOver) {
            const suffix = this.localization?.get('points_suffix') || '';
            this.pixiGameOver.setLabels({
                title: this.localization?.get('game_over_title') || 'Game Over',
                restartLabel: this.localization?.get('btn_restart') || '다시 도전',
                homeLabel: this.localization?.get('btn_home') || '처음 화면으로'
            });
            this.pixiGameOver.show();
            this.pixiGameOver.animateScore(points, CONFIG.animation.scoreCount, suffix);

            const rank = supabaseManager.getScoreRankFromSnapshot(points, authService.getUserId());
            if (rank !== null && points > 0) {
                this.pixiGameOver.setRankText(
                    (this.localization?.get('label_current_rank') || 'Rank #{rank}').replace(
                        '{rank}',
                        rank.toLocaleString()
                    )
                );
            }
            if (this.element) this.element.style.display = 'none';
            return;
        }

        if (this.element) {
            gsap.killTweensOf(this.element);
            gsap.set(this.element, {
                opacity: 1,
                visibility: 'visible',
                display: 'flex',
                clearProps: 'transform' // 트랜스폼 초기화
            });

            // 초기화
            const badge = this.qs('#new-best-badge');
            if (badge) badge.classList.add('hidden');

            const rankEl = this.qs('#final-rank');
            if (rankEl) {
                const rank = supabaseManager.getScoreRankFromSnapshot(
                    points,
                    authService.getUserId()
                );
                gsap.killTweensOf(rankEl);
                if (rank !== null && points > 0) {
                    rankEl.textContent = (
                        this.localization.get('label_current_rank') || 'Rank #{rank}'
                    ).replace('{rank}', rank.toLocaleString());
                    rankEl.style.display = 'block';
                    gsap.fromTo(
                        rankEl,
                        { opacity: 0, y: 10 },
                        { opacity: 1, y: 0, duration: 0.5, delay: 0.7, ease: 'power2.out' }
                    );
                } else {
                    rankEl.style.display = 'none';
                }
            }

            // 1. 데이터 렌더링
            this.render(data);

            // 2. 팝업 매니저를 통한 표준 등장 애니메이션 실행 (DOM 이동 포함)
            super.show(data);

            // 글로벌 게임 오버 상태 설정
            document.body.classList.add('game-over-active');

            // 시작 배경 오버레이 숨김 보장
            const startOverlay = document.getElementById('start-bg-overlay');
            if (startOverlay) startOverlay.classList.add('hidden');
        }
    }

    render(data) {
        if (!data) return;
        this.updateScore(data.points, data.time);
        this.updateButtons();
    }

    hide() {
        if (this.pixiGameOver) {
            this.pixiGameOver.hide();
            this.game.uiManager?.hud?.killTweens();
            document.body.classList.remove('game-over-active');
            return;
        }
        // Kill active tweens
        gsap.killTweensOf(this.element);
        if (this.game.uiManager.hud) {
            this.game.uiManager.hud.killTweens();
        }
        // 오버레이 페이드 아웃 (표준 팝업 애니메이션과 병렬 실행)
        gsap.to(this.element, { opacity: 0, duration: 0.2 });

        // 표준 팝업 퇴장 애니메이션 실행
        super.hide(() => {
            document.body.classList.remove('game-over-active');
            this.unmount();
            gsap.set(this.element, { clearProps: 'all' });
        });
    }

    updateScore(points, time) {
        const pointsEl = this.qs('#final-points');
        if (pointsEl && this.localization) {
            const suffix = this.localization.get('points_suffix') || '';
            this.animateValue(pointsEl, 0, points, CONFIG.animation.scoreCount, suffix);
        }
    }

    animateValue(element, start, end, duration, suffix = '') {
        const startTime = performance.now();
        element.classList.add('counting');

        const step = (currentTime) => {
            const progress = Math.min((currentTime - startTime) / duration, 1);
            const easeOutQuart = 1 - Math.pow(1 - progress, 4);
            const value = Math.floor(easeOutQuart * (end - start) + start);

            element.innerText = `${value.toLocaleString()}${suffix}`;

            if (progress < 1) {
                requestAnimationFrame(step);
            } else {
                const safeEnd = end || 0;
                element.innerText = `${safeEnd.toLocaleString()}${suffix}`;
                element.classList.remove('counting');
            }
        };

        requestAnimationFrame(step);
    }

    updateButtons() {
        const btnRestart = this.qs('#btn-restart');
        if (btnRestart) {
            btnRestart.style.display = 'block';
            btnRestart.classList.remove('visually-hidden');
        }
        const btnHome = this.qs('#btn-home');
        if (btnHome) {
            btnHome.style.display = 'block';
            btnHome.classList.remove('visually-hidden');
        }
        this.updateTitle();
    }

    showNewRecordBadge(result) {
        if (this.pixiGameOver && result) {
            const { isNewRecord, isDailyNewRecord } = result;
            const currentRank = parseInt(result.currentScoreRank || result.rank) || 0;
            const currentDailyRank = parseInt(result.currentScoreDailyRank || result.dailyRank) || 0;

            if (currentDailyRank > 0) {
                this.pixiGameOver.setRankText(
                    (this.localization?.get('label_daily_rank_simple') || '오늘 {rank}위').replace(
                        '{rank}',
                        currentDailyRank.toString()
                    )
                );
            }

            let badgeText = '';
            let isTodayStyle = false;
            if (currentRank > 0 && (isNewRecord || currentRank <= 10)) {
                badgeText =
                    isNewRecord && currentRank > 10
                        ? this.localization?.get('label_new_best') || 'NEW BEST!'
                        : (this.localization?.get('label_all_time_rank') || 'Rank #{rank}').replace(
                              '{rank}',
                              currentRank.toString()
                          );
            } else if (currentDailyRank > 0 && (isDailyNewRecord || currentDailyRank <= 10)) {
                badgeText =
                    isDailyNewRecord && currentDailyRank > 10
                        ? this.localization?.get('label_daily_best') || 'DAILY BEST!'
                        : (this.localization?.get('label_daily_rank') || 'Today Rank #{rank}').replace(
                              '{rank}',
                              currentDailyRank.toString()
                          );
                isTodayStyle = true;
            }
            this.pixiGameOver.setBadge(badgeText, isTodayStyle);
            return;
        }

        const badge = this.qs('#new-best-badge');
        if (!badge || !result) return;

        // [Update] Use ranks of the CURRENT score, not just the best score
        const { isNewRecord, isDailyNewRecord } = result;
        const currentRank = parseInt(result.currentScoreRank || result.rank) || 0;
        const currentDailyRank = parseInt(result.currentScoreDailyRank || result.dailyRank) || 0;

        const rankEl = this.qs('#final-rank');
        if (rankEl && currentDailyRank > 0) {
            rankEl.style.display = 'block';
            // "오늘 {rank}위" (Based on THIS score)
            const dailyRankText = (
                this.localization.get('label_daily_rank_simple') || '오늘 {rank}위'
            ).replace('{rank}', currentDailyRank.toString());
            rankEl.textContent = dailyRankText;

            // 기존 점수 카운팅 애니메이션과 자연스럽게 연결되도록 지연 노출
            gsap.fromTo(
                rankEl,
                { opacity: 0, y: 10 },
                {
                    opacity: 1,
                    y: 0,
                    duration: 0.5,
                    delay: 0.7, // 점수 애니메이션 이후
                    ease: 'power2.out'
                }
            );
        }

        let badgeText = '';
        let isTodayStyle = false;

        // 뱃지 노출 조건 (전체 10위 이내만 표시)
        // 1. 전체 랭킹 (신기록 또는 상위 10위 이내)
        if (currentRank > 0 && (isNewRecord || currentRank <= 10)) {
            if (isNewRecord && currentRank > 10) {
                // 10위 밖이지만 신기록임
                badgeText = this.localization.get('label_new_best') || 'NEW BEST!';
            } else {
                // 10위 이내 (신기록 여부 무관하게 현재 점수가 훌륭함)
                badgeText = (
                    this.localization.get('label_all_time_rank') || 'Rank #{rank}'
                ).replace('{rank}', currentRank.toString());
            }
            isTodayStyle = false; // Gold Theme
        }
        // 2. 일일 랭킹 (전체 랭킹 조건 미달 시, 일일 신기록 또는 일일 상위 10위 이내)
        else if (currentDailyRank > 0 && (isDailyNewRecord || currentDailyRank <= 10)) {
            if (isDailyNewRecord && currentDailyRank > 10) {
                badgeText = this.localization.get('label_daily_best') || 'DAILY BEST!';
            } else {
                badgeText = (
                    this.localization.get('label_daily_rank') || 'Today Rank #{rank}'
                ).replace('{rank}', currentDailyRank.toString());
            }
            isTodayStyle = true; // Blue Theme
        }

        // 조건에 맞지 않으면 뱃지 숨김
        if (!badgeText) {
            badge.classList.add('hidden');
            return;
        }

        if (badgeText) {
            badge.classList.remove('hidden');
            badge.textContent = badgeText;
            badge.classList.toggle('today', isTodayStyle);
            badge.classList.toggle('gold', !isTodayStyle);

            // GSAP Badge Animation (single entrance, no looping pulse)
            gsap.fromTo(
                badge,
                { scale: 0.6, opacity: 0, y: -20 },
                {
                    scale: 1,
                    opacity: 1,
                    y: -50,
                    duration: 0.35,
                    ease: 'back.out(1.7)',
                    delay: 0.5
                }
            );
        }
    }

    updateTitle() {
        if (!this.titleElement || !this.localization) return;
        this.titleElement.innerText = this.localization.get('game_over_title') || '';
    }

    updateLocalization() {
        this.updateTitle();
    }
}

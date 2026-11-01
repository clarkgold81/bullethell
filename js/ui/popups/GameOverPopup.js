import BasePopup from './BasePopup.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import CONFIG from '../../config/Config.js';
import { AnalyticsEvents } from '../../config/Constants.js';
import { delay } from '../../utils/AsyncUtils.js';
import { gsap } from 'gsap';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authService from '../../services/AuthService.js';

/**
 * 게임 오버 팝업 클래스
 * 게임 종료 시 결과와 부활 옵션을 제공합니다.
 */
export default class GameOverPopup extends BasePopup {
    constructor(elementId, popupManager, game, localization, callbacks) {
        super(elementId, popupManager);
        this.game = game;
        this.localization = localization;
        this.callbacks = callbacks;
        this.homeTimer = null;
        this.reviveCountdownTimer = null;
        this.reviveTimeLeft = 0;
        this.revivePausedAt = 0; // 타이머 일시정지 시점 기록

        this.sparkles = this.qsa('.sparkle');
        this.titleElement = this.qs('h2');
        this.timerElement = this.qs('.virtual-timer');

        // 게임 오버 팝업은 부활/홈 이동 선택이 필수적이므로 바깥 클릭으로 닫히지 않게 설정
        this.closeOnOutsideClick = false;

        this.mount();
    }

    onUnmount() {
        if (this.homeTimer) {
            clearTimeout(this.homeTimer);
            this.homeTimer = null;
        }
        if (this.reviveCountdownTimer) {
            clearInterval(this.reviveCountdownTimer);
            this.reviveCountdownTimer = null;
        }
    }

    bindEvents() {
        const btnHome = this.qs('#btn-home');
        const btnRevive = this.qs('#btn-revive');

        if (btnHome) {
            this.bindFastClick(btnHome, () => {
                this.logAnalyticsEvent(AnalyticsEvents.GAMEOVER_HOME_CLICK); // [Analytics] Home Click
                if (this.callbacks.onHome) this.callbacks.onHome();
            });
        }

        if (btnRevive) {
            this.bindFastClick(btnRevive, () => {
                this.logAnalyticsEvent(AnalyticsEvents.GAMEOVER_REVIVE_CLICK); // [Analytics] Revive Click

                // 부활 버튼 클릭 시 타이머 즉시 정지 및 UI 처리
                this.pauseReviveTimer();
                btnRevive.style.opacity = '0.5';
                btnRevive.style.pointerEvents = 'none';

                if (this.homeTimer) {
                    // clearTimeout(this.homeTimer); // Replaced by delay().then()
                    this.homeTimer = null;
                }
                if (this.callbacks.onRevive) this.callbacks.onRevive();
            });
        }

        // 각 애니메이션 주기마다 불꽃 위치 랜덤화
        this.sparkles.forEach((sparkle) => {
            this.addListener(sparkle, 'animationiteration', () => this.randomizeSparkle(sparkle));
        });
    }

    randomizeSparkle(sparkle) {
        const top = Math.random() * 80 + 10;
        const left = Math.random() * 80 + 10;
        sparkle.style.top = `${top}%`;
        sparkle.style.left = `${left}%`;

        const size = 15 + Math.random() * 15;
        sparkle.style.width = `${size}px`;
        sparkle.style.height = `${size}px`;
    }

    onReviveFailed() {
        const btnHome = this.qs('#btn-home');
        const btnRevive = this.qs('#btn-revive');

        if (btnHome) {
            btnHome.classList.remove('visually-hidden');
        }

        if (btnRevive) {
            btnRevive.style.opacity = '';
            btnRevive.style.pointerEvents = 'auto';
        }
    }

    /**
     * @param {Object} data
     * @param {number} data.points
     * @param {number} data.time
     * @param {boolean} data.hasRevived
     */
    show(data) {
        const { points, time, hasRevived } = data;
        this.hasRevived = hasRevived;

        if (this.element) {
            // [Fix] 부활 후 재생성 시 가시성 강제 복구 (이전 트윈이나 상태가 남아있을 수 있음)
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

            // 표시 전 불꽃 위치 랜덤화
            this.sparkles.forEach((s) => this.randomizeSparkle(s));

            // 1. 데이터 렌더링
            this.render(data);

            // 2. 초기 상태 즉시 숨김
            const reviveBtn = this.qs('#btn-revive');

            // 3. 팝업 매니저를 통한 표준 등장 애니메이션 실행 (DOM 이동 포함)
            super.show(data);

            // 4. 커스텀 요소 애니메이션
            requestAnimationFrame(() => {
                // 부활 버튼 후광 효과만 유지 (나타나는 애니메이션 삭제)
                if (reviveBtn && !this.hasRevived) {
                    gsap.to(reviveBtn, {
                        boxShadow: '0 0 25px rgba(255, 215, 0, 0.8)',
                        duration: 0.8,
                        repeat: -1,
                        yoyo: true,
                        ease: 'sine.inOut',
                        delay: 0.5 // 팝업이 뜨고 나서 자연스럽게 시작
                    });
                }
            });

            // Sparkles Loop (작아질 때마다 위치 이동)
            if (this.sparkles.length > 0) {
                this.sparkles.forEach((s) => {
                    const pulse = () => {
                        gsap.to(s, {
                            scale: 0.1,
                            opacity: 0,
                            duration: gsap.utils.random(1.0, 2.0),
                            ease: 'sine.inOut',
                            onComplete: () => {
                                this.randomizeSparkle(s);
                                gsap.to(s, {
                                    scale: gsap.utils.random(0.5, 1.2),
                                    opacity: gsap.utils.random(0.5, 1.0),
                                    duration: gsap.utils.random(1.0, 2.0),
                                    ease: 'sine.inOut',
                                    onComplete: pulse
                                });
                            }
                        });
                    };
                    pulse();
                });
            }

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
        // Kill active tweens
        gsap.killTweensOf(this.element);
        if (this.game.uiManager.hud) {
            this.game.uiManager.hud.killTweens();
        }
        this.sparkles.forEach((s) => gsap.killTweensOf(s));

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
        const btnRevive = this.qs('#btn-revive');
        const btnHome = this.qs('#btn-home');

        if (this.homeTimer) {
            // clearTimeout(this.homeTimer); // Replaced by delay().then()
            this.homeTimer = null;
        }

        if (btnHome) {
            btnHome.style.display = 'block';
            btnHome.classList.add('visually-hidden');
        }

        this.updateTitle(!this.hasRevived);

        if (btnRevive) {
            if (this.reviveCountdownTimer) {
                clearInterval(this.reviveCountdownTimer);
                this.reviveCountdownTimer = null;
            }

            if (!this.hasRevived) {
                btnRevive.style.display = 'block';
                btnRevive.classList.remove('revive-fade-out');
                btnRevive.style.opacity = '1'; // Force reset opacity
                btnRevive.style.pointerEvents = 'auto'; // Force reset pointer events
                if (this.timerElement) {
                    this.timerElement.classList.remove('timer-fade-out');
                    this.timerElement.style.opacity = '';
                }

                this.reviveTimeLeft = CONFIG.animation.reviveCountdown;
                const questionText = this.localization.get('revive_question') || '';

                this.updateReviveTimerDisplay(questionText);

                this.startReviveTimer(questionText);
            } else {
                btnRevive.style.display = 'none';
                if (this.timerElement) this.timerElement.textContent = '';
            }
        }

        if (btnHome) {
            this.homeTimer = delay(2000).then(() => {
                if (btnHome) btnHome.classList.remove('visually-hidden');
                this.homeTimer = null; // Clear the timer reference after it resolves
            });
        }
    }

    startReviveTimer(questionText) {
        if (this.reviveCountdownTimer) clearInterval(this.reviveCountdownTimer);

        this.reviveCountdownTimer = setInterval(() => {
            this.reviveTimeLeft--;
            this.updateReviveTimerDisplay(questionText);

            if (this.reviveTimeLeft <= 0) {
                this.stopReviveTimer();

                const btnRevive = this.qs('#btn-revive');
                delay(CONFIG.animation.reviveWaitZero).then(() => {
                    const duration = CONFIG.animation.reviveFade / 1000;

                    const tl = gsap.timeline({
                        onComplete: () => {
                            if (btnRevive) btnRevive.style.display = 'none';
                            if (this.timerElement) this.timerElement.textContent = '';
                            this.updateTitle(false);
                        }
                    });

                    if (btnRevive) tl.to(btnRevive, { opacity: 0, duration: duration }, 0);
                    if (this.timerElement) {
                        tl.to(this.timerElement, { opacity: 0, duration: duration }, 0);
                    }
                });
            }
        }, 1000);
    }

    stopReviveTimer() {
        if (this.reviveCountdownTimer) {
            clearInterval(this.reviveCountdownTimer);
            this.reviveCountdownTimer = null;
        }
    }

    pauseReviveTimer() {
        this.stopReviveTimer();
        this.revivePausedAt = Date.now(); // 일시정지 시점 기록
    }

    resumeReviveTimer() {
        if (this.reviveTimeLeft > 0 && this.revivePausedAt > 0) {
            // 경과 시간 계산 (초 단위)
            const elapsedSeconds = Math.floor((Date.now() - this.revivePausedAt) / 1000);
            this.reviveTimeLeft -= elapsedSeconds;
            this.revivePausedAt = 0;

            // 남은 시간이 0 이하면 즉시 버튼 페이드아웃
            if (this.reviveTimeLeft <= 0) {
                this.reviveTimeLeft = 0;
                const btnRevive = this.qs('#btn-revive');

                delay(CONFIG.animation.reviveWaitZero).then(() => {
                    const duration = CONFIG.animation.reviveFade / 1000;

                    const tl = gsap.timeline({
                        onComplete: () => {
                            if (btnRevive) btnRevive.style.display = 'none';
                            if (this.timerElement) this.timerElement.textContent = '';
                            this.updateTitle(false);
                        }
                    });

                    if (btnRevive) tl.to(btnRevive, { opacity: 0, duration: duration }, 0);
                    if (this.timerElement) {
                        tl.to(this.timerElement, { opacity: 0, duration: duration }, 0);
                    }
                });
            } else {
                // 남은 시간이 있으면 타이머 재개
                const questionText = this.localization.get('revive_question') || '';
                this.updateReviveTimerDisplay(questionText);
                this.startReviveTimer(questionText);
            }
        }
    }

    updateReviveTimerDisplay(questionText) {
        if (this.timerElement) {
            this.timerElement.innerHTML =
                this.reviveTimeLeft > 0
                    ? `<span class="timer-text">${questionText}</span><span class="timer-count">${this.reviveTimeLeft}</span>`
                    : '';
        }
    }

    showNewRecordBadge(result) {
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

            // GSAP Badge Animation
            gsap.fromTo(
                badge,
                { scale: 0, opacity: 0, y: 50 },
                {
                    scale: 1,
                    opacity: 1,
                    y: -50,
                    duration: 0.6,
                    ease: 'elastic.out(1.2, 0.6)',
                    delay: 0.5
                }
            );

            // Continuous Pulse
            gsap.to(badge, {
                scale: 1.1,
                boxShadow: isTodayStyle
                    ? '0 0 30px rgba(0, 191, 255, 1)' // Today (Blue)
                    : '0 0 30px rgba(255, 215, 0, 1)', // Gold
                duration: 0.8,
                repeat: -1,
                yoyo: true,
                ease: 'sine.inOut',
                delay: 1.1 // 등장이 끝난 후
            });
        }
    }

    updateTitle(hasReviveButton) {
        if (!this.titleElement || !this.localization) return;
        const key = hasReviveButton ? 'game_over_title' : 'game_over_title_no_revive';
        this.titleElement.innerText = this.localization.get(key) || '';
    }

    updateLocalization() {
        const btnRevive = this.qs('#btn-revive');
        const isReviveVisible =
            btnRevive &&
            btnRevive.style.display !== 'none' &&
            !btnRevive.classList.contains('revive-fade-out');
        this.updateTitle(isReviveVisible);
    }
}

import BaseComponent from '../BaseComponent.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';
import { UIUtils } from '../../utils/UIUtils.js';
import { GameConfig, AnalyticsEvents } from '../../config/Constants.js';
import { delay } from '../../utils/AsyncUtils.js';
import { gsap } from 'gsap';

/**
 * 게임 오버 팝업 클래스
 * 게임 종료 시 결과와 부활 옵션을 제공합니다.
 */
export default class GameOverPopup extends BaseComponent {
    constructor(elementId, game, localization, callbacks) {
        super(elementId);
        this.game = game;
        this.localization = localization;
        this.callbacks = callbacks;
        this.homeTimer = null;
        this.reviveCountdownTimer = null;

        this.sparkles = this.qsa('.sparkle');
        this.titleElement = this.qs('h2');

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
                AnalyticsManager.logEvent(AnalyticsEvents.GAMEOVER_HOME_CLICK); // [Analytics] Home Click
                if (this.callbacks.onHome) this.callbacks.onHome();
            });
        }

        if (btnRevive) {
            this.bindFastClick(btnRevive, () => {
                AnalyticsManager.logEvent(AnalyticsEvents.GAMEOVER_REVIVE_CLICK); // [Analytics] Revive Click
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
        if (btnHome) {
            btnHome.classList.remove('visually-hidden');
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
            // 초기화
            const badge = this.qs('#new-best-badge');
            if (badge) badge.classList.add('hidden');

            const rankEl = this.qs('#final-rank');
            if (rankEl) rankEl.style.display = 'none';

            // 표시 전 불꽃 위치 랜덤화
            this.sparkles.forEach((s) => this.randomizeSparkle(s));

            // 1. 데이터 렌더링
            this.render(data);

            // 2. 초기 상태 즉시 숨김 (HUD 유지)
            const hud = document.getElementById('hud');
            const reviveBtn = this.qs('#btn-revive');
            if (hud) gsap.set(hud, { opacity: 0, y: -50 });

            // 3. 팝업 매니저를 통한 표준 등장 애니메이션 실행 (DOM 이동 포함)
            const pm = this.game.uiManager.popupManager;
            pm.showPopup(this.element);

            // 4. 커스텀 요소 애니메이션
            requestAnimationFrame(() => {
                // HUD 등장
                if (hud) {
                    gsap.fromTo(
                        hud,
                        { y: -50, opacity: 0 },
                        {
                            y: 0,
                            opacity: 1,
                            duration: 0.6,
                            ease: 'back.out(1.2)',
                            delay: 0.1,
                            immediateRender: true
                        }
                    );
                }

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
        const pm = this.game.uiManager.popupManager;
        const hud = document.getElementById('hud');

        // Kill active tweens
        gsap.killTweensOf(this.element);
        if (hud) gsap.killTweensOf(hud);
        this.sparkles.forEach((s) => gsap.killTweensOf(s));

        // 오버레이 페이드 아웃 (표준 팝업 애니메이션과 병렬 실행)
        gsap.to(this.element, { opacity: 0, duration: 0.2 });

        // 표준 팝업 퇴장 애니메이션 실행
        pm.hidePopup(this.element, () => {
            super.hide();
            document.body.classList.remove('game-over-active');
            this.unmount();
            gsap.set(this.element, { clearProps: 'all' });
        });
    }

    updateScore(points, time) {
        const pointsEl = this.qs('#final-points');
        if (pointsEl && this.localization) {
            const suffix = this.localization.get('points_suffix') || '';
            this.animateValue(pointsEl, 0, points, GameConfig.Animation.SCORE_COUNT, suffix);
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

            const existingTimer = btnRevive.parentNode?.querySelector('.virtual-timer');
            if (existingTimer) existingTimer.remove();

            if (!this.hasRevived) {
                btnRevive.style.display = 'block';
                btnRevive.classList.remove('revive-fade-out');
                btnRevive.style.opacity = '';

                let timerEl = /** @type {HTMLElement | null} */ (
                    btnRevive.parentNode?.querySelector('.virtual-timer')
                );
                if (!timerEl && btnRevive.parentNode) {
                    timerEl = document.createElement('div');
                    timerEl.className = 'virtual-timer';
                    btnRevive.parentNode.insertBefore(timerEl, btnRevive);
                }
                const startCount = GameConfig.Animation.REVIVE_COUNTDOWN;
                const question = this.localization.get('revive_question') || '';
                if (timerEl) timerEl.innerText = `${question}${startCount}`;

                let timeLeft = startCount;
                this.reviveCountdownTimer = setInterval(() => {
                    timeLeft--;
                    if (timeLeft >= 0 && timerEl) {
                        timerEl.innerText = `${question}${timeLeft}`;
                    }
                    if (timeLeft <= 0) {
                        if (this.reviveCountdownTimer) clearInterval(this.reviveCountdownTimer);
                        this.reviveCountdownTimer = null;

                        delay(GameConfig.Animation.REVIVE_WAIT_ZERO).then(() => {
                            const duration = GameConfig.Animation.REVIVE_FADE / 1000;

                            const tl = gsap.timeline({
                                onComplete: () => {
                                    btnRevive.style.display = 'none';
                                    if (timerEl) timerEl.remove();
                                    this.updateTitle(false);
                                }
                            });

                            if (timerEl) {
                                tl.to(timerEl, { opacity: 0, duration: duration }, 0);
                            }
                            tl.to(btnRevive, { opacity: 0, duration: duration }, 0);
                        });
                    }
                }, 1000);
            } else {
                btnRevive.style.display = 'none';
            }
        }

        if (btnHome) {
            this.homeTimer = delay(2000).then(() => {
                if (btnHome) btnHome.classList.remove('visually-hidden');
                this.homeTimer = null; // Clear the timer reference after it resolves
            });
        }
    }

    showNewRecordBadge(isNewRecord, rank, dailyRank) {
        const badge = this.qs('#new-best-badge');
        if (!badge) return;

        if (!isNewRecord) {
            badge.classList.add('hidden');
            return;
        }

        // Parse inputs safely
        const rankNum = rank !== undefined && rank !== null ? parseInt(rank) : 0;
        const dailyRankNum =
            dailyRank !== undefined && dailyRank !== null ? parseInt(dailyRank) : 0;
        const safeRank = isNaN(rankNum) ? 0 : rankNum;
        const safeDailyRank = isNaN(dailyRankNum) ? 0 : dailyRankNum;

        let badgeText = '';
        let isTodayStyle = false;

        if (safeRank > 0 && safeRank <= 10) {
            badgeText = (this.localization.get('label_all_time_rank') || 'Rank #{rank}').replace(
                '{rank}',
                safeRank.toString()
            );
        } else if (safeDailyRank > 0 && safeDailyRank <= 10) {
            badgeText = (this.localization.get('label_daily_rank') || 'Today Rank #{rank}').replace(
                '{rank}',
                safeDailyRank.toString()
            );
            isTodayStyle = true;
        } else if (isNewRecord) {
            badgeText = this.localization.get('label_new_best') || 'NEW BEST!';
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
                boxShadow: '0 0 30px rgba(255, 215, 0, 1)',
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

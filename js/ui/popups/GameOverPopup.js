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
    constructor(elementId, localization, callbacks) {
        super(elementId);
        this.localization = localization;
        this.callbacks = callbacks;
        this.homeTimer = null;
        this.hasRevived = false;
        this.reviveCountdownTimer = null;
        this.currentRank = 0;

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
        this.currentRank = 0;

        if (this.element) {
            // 초기화
            const badge = this.qs('#new-best-badge');
            if (badge) badge.classList.add('hidden');

            const rankEl = this.qs('#final-rank');
            if (rankEl) {
                rankEl.textContent = '';
                rankEl.classList.remove('show');
            }

            // 표시 전 불꽃 위치 랜덤화
            this.sparkles.forEach((s) => this.randomizeSparkle(s));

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
        super.hide();
        document.body.classList.remove('game-over-active');
        this.unmount();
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
                                    if (this.currentRank > 0) this.updateRank(this.currentRank);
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

    updateRank(rank, dailyRank) {
        let rankNum = parseInt(rank);
        let dailyRankNum = dailyRank !== undefined ? parseInt(dailyRank) : 0;
        if (isNaN(rankNum)) return;
        if (rankNum === 0) rankNum = 1;
        if (dailyRankNum === 0) dailyRankNum = 1;

        this.currentRank = rankNum;
        const rankEl = this.qs('#final-rank');
        if (!rankEl) return;

        if (rankNum > 0) {
            const btnRevive = this.qs('#btn-revive');
            const isReviveActive =
                btnRevive &&
                btnRevive.style.display !== 'none' &&
                !btnRevive.classList.contains('revive-fade-out');

            if (isReviveActive && (rankNum <= 10 || dailyRankNum <= 10)) {
                let msg = '';
                if (rankNum <= 10) {
                    if (rankNum === 1) {
                        msg = this.localization.get('rank_first_message');
                    } else {
                        msg = (this.localization.get('rank_cheer_message') || '').replace(
                            '{rank}',
                            rankNum.toString()
                        );
                    }
                } else if (dailyRankNum <= 10) {
                    if (dailyRankNum === 1) {
                        msg = this.localization.get('rank_daily_first_message');
                    } else {
                        msg = (this.localization.get('rank_daily_cheer_message') || '').replace(
                            '{dailyRank}',
                            dailyRankNum.toString()
                        );
                    }
                }
                rankEl.innerText = msg;
                rankEl.style.color = 'var(--color-primary)';
                rankEl.style.textShadow = 'var(--shadow-neon-cyan)';
            } else {
                const prefix = this.localization.get('rank_prefix') || '';
                const suffix = this.localization.get('rank_suffix') || '';
                rankEl.innerText = `${prefix}${rankNum}${suffix}`;
                rankEl.style.color = '';
                rankEl.style.textShadow = '';
            }
            rankEl.classList.add('show');
        } else {
            rankEl.innerText = '';
            rankEl.classList.remove('show');
        }
    }

    showNewRecordBadge(isNewRecord, rank, dailyRank) {
        const badge = this.qs('#new-best-badge');
        if (!badge) return;

        let badgeText = '';
        let isTodayStyle = false;

        if (rank && rank <= 3) {
            badgeText = (
                this.localization.get('label_all_time_rank') || 'Top {rank} All Time'
            ).replace('{rank}', rank.toString());
        } else if (dailyRank && dailyRank <= 3) {
            badgeText = (this.localization.get('label_daily_rank') || 'Top {rank} Today').replace(
                '{rank}',
                dailyRank.toString()
            );
            isTodayStyle = true;
        } else if (isNewRecord) {
            badgeText = this.localization.get('label_new_best') || 'NEW BEST!';
        }

        if (badgeText) {
            badge.classList.remove('hidden');
            badge.innerText = badgeText;
            badge.classList.toggle('today', isTodayStyle);
            badge.classList.toggle('gold', !isTodayStyle);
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

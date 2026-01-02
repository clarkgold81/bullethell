import { UIUtils } from '../../utils/UIUtils.js';
import { GameConfig } from '../../config/Constants.js';

/**
 * 게임 오버 팝업 클래스
 * 게임 종료 시 결과와 부활 옵션을 제공합니다.
 */
export default class GameOverPopup {
    constructor(elementId, localization, callbacks) {
        this.element = document.getElementById(elementId);
        this.localization = localization;
        this.callbacks = callbacks;
        this.homeTimer = null;
        this.hasRevived = false;
        this.reviveCountdownTimer = null;
        this.currentRank = 0;

        this.sparkles = this.element.querySelectorAll('.sparkle');
        this.titleElement = this.element.querySelector('h2');
        this.bindEvents();
    }

    bindEvents() {
        const btnHome = (/** @type {any} */ (this.element.querySelector('#btn-home')));
        const btnRevive = (/** @type {any} */ (this.element.querySelector('#btn-revive')));
        this.reviveCountdownTimer = null; // 카운트다운용 타이머 ID

        if (btnHome) {
            UIUtils.bindFastClick(btnHome, () => {
                if (this.callbacks.onHome) this.callbacks.onHome();
            });
        }

        if (btnRevive) {
            UIUtils.bindFastClick(btnRevive, () => {
                // 부활 시 홈 버튼 예약된 것 취소
                if (this.homeTimer) {
                    clearTimeout(this.homeTimer);
                    this.homeTimer = null;
                }
                if (this.callbacks.onRevive) this.callbacks.onRevive();
            });
        }

        // 각 애니메이션 주기마다 불꽃 위치 랜덤화
        this.sparkles.forEach(sparkle => {
            sparkle.addEventListener('animationiteration', () => {
                this.randomizeSparkle(sparkle);
            });
        });
    }

    randomizeSparkle(sparkle) {
        // score-container 기준 위치 계산
        const top = Math.random() * 80 + 10; // 10% ~ 90%
        const left = Math.random() * 80 + 10; // 10% ~ 90%
        sparkle.style.top = `${top}%`;
        sparkle.style.left = `${left}%`;

        // 크기 랜덤화
        const size = 15 + Math.random() * 15; // 15px ~ 30px
        sparkle.style.width = `${size}px`;
        sparkle.style.height = `${size}px`;
    }

    onReviveFailed() {
        // 광고 시청 실패 시 즉시 홈 버튼 노출
        const btnHome = this.element.querySelector('#btn-home');
        if (btnHome) {
            btnHome.classList.remove('visually-hidden');
        }
    }

    show(finalPoints, finalTime, hasRevived) {
        this.hasRevived = hasRevived;
        this.currentRank = 0;

        if (this.element) {
            // 신기록 배지 리셋
            const badge = this.element.querySelector('#new-best-badge');
            if (badge) badge.classList.add('hidden');

            // 순위 텍스트 리셋
            const rankEl = this.element.querySelector('#final-rank');
            if (rankEl) {
                rankEl.textContent = '';
                rankEl.classList.remove('show');
            }

            this.updateScore(finalPoints, finalTime);
            this.updateButtons();

            // 표시 전 불꽃 위치 랜덤화
            this.sparkles.forEach(s => this.randomizeSparkle(s));

            this.element.classList.remove('hidden');

            // 글로벌 게임 오버 상태 설정 (HUD 애니메이션 등용)
            document.body.classList.add('game-over-active');

            // 시작 배경 오버레이 숨김 보장
            const startOverlay = document.getElementById('start-bg-overlay');
            if (startOverlay) startOverlay.classList.add('hidden');
        }
    }

    hide() {
        if (this.element) {
            this.element.classList.add('hidden');
        }

        document.body.classList.remove('game-over-active');

        if (this.homeTimer) {
            clearTimeout(this.homeTimer);
            this.homeTimer = null;
        }
    }

    updateScore(points, time) {
        const pointsEl = this.element.querySelector('#final-points');

        if (pointsEl && this.localization) {
            const suffix = this.localization.get('points_suffix') || '';
            // 점수 카운팅 애니메이션 실행
            this.animateValue(pointsEl, 0, points, GameConfig.Animation.SCORE_COUNT, suffix);
        }
    }

    /**
     * 숫자가 올라가는 애니메이션을 처리합니다.
     */
    animateValue(element, start, end, duration, suffix = '') {
        const startTime = performance.now();

        element.classList.add('counting');

        const step = (currentTime) => {
            const progress = Math.min((currentTime - startTime) / duration, 1);
            const easeOutQuart = 1 - Math.pow(1 - progress, 4);
            const value = Math.floor(easeOutQuart * (end - start) + start);

            (/** @type {any} */ (element)).innerText = `${value.toLocaleString()}${suffix}`;

            if (progress < 1) {
                requestAnimationFrame(step);
            } else {
                (/** @type {any} */ (element)).innerText = `${end.toLocaleString()}${suffix}`;
                element.classList.remove('counting');
            }
        };

        requestAnimationFrame(step);
    }

    updateButtons() {
        const btnRevive = this.element.querySelector('#btn-revive');
        const btnHome = this.element.querySelector('#btn-home');

        if (this.homeTimer) {
            clearTimeout(this.homeTimer);
            this.homeTimer = null;
        }

        // 홈 버튼 초기 비표시
        if (btnHome) {
            (/** @type {any} */ (btnHome)).style.display = 'block';
            btnHome.classList.add('visually-hidden');
        }

        this.updateTitle(!this.hasRevived);

        // 부활 버튼 처리
        if (btnRevive) {
            if (this.reviveCountdownTimer) {
                clearInterval(this.reviveCountdownTimer);
                this.reviveCountdownTimer = null;
            }

            if (btnRevive.parentNode) {
                const existingTimer = btnRevive.parentNode.querySelector('.virtual-timer');
                if (existingTimer) existingTimer.remove();
            }

            if (!this.hasRevived) {
                (/** @type {any} */ (btnRevive)).style.display = 'block';
                btnRevive.classList.remove('revive-fade-out');
                (/** @type {any} */ (btnRevive)).style.opacity = '';

                // 타이머 생성
                let timerEl = btnRevive.parentNode ? btnRevive.parentNode.querySelector('.virtual-timer') : null;
                if (!timerEl && btnRevive.parentNode) {
                    timerEl = document.createElement('div');
                    timerEl.className = 'virtual-timer';
                    btnRevive.parentNode.insertBefore(timerEl, btnRevive);
                }
                const startCount = GameConfig.Animation.REVIVE_COUNTDOWN;
                const question = this.localization.get('revive_question') || '';
                (/** @type {any} */ (timerEl)).innerText = `${question}${startCount}`;

                // 카운트다운 시작
                let timeLeft = startCount;
                this.reviveCountdownTimer = setInterval(() => {
                    timeLeft--;

                    if (timeLeft >= 0) {
                        (/** @type {any} */ (timerEl)).innerText = `${question}${timeLeft}`;
                    }

                    if (timeLeft <= 0) {
                        if (this.reviveCountdownTimer) clearInterval(this.reviveCountdownTimer);
                        this.reviveCountdownTimer = null;

                        setTimeout(() => {
                            void (/** @type {any} */ (btnRevive)).offsetWidth; // 리플로우 강제
                            timerEl.classList.add('timer-fade-out');
                            btnRevive.classList.add('revive-fade-out');

                            setTimeout(() => {
                                (/** @type {any} */ (btnRevive)).style.display = 'none';
                                if (timerEl) timerEl.remove();

                                this.updateTitle(false);
                                if (this.currentRank > 0) {
                                    this.updateRank(this.currentRank);
                                }
                            }, GameConfig.Animation.REVIVE_FADE);
                        }, GameConfig.Animation.REVIVE_WAIT_ZERO);
                    }
                }, 1000);

            } else {
                (/** @type {any} */ (btnRevive)).style.display = 'none';
            }
        }

        // 2초 뒤 홈 버튼 표시
        if (btnHome) {
            this.homeTimer = setTimeout(() => {
                if (btnHome) {
                    btnHome.classList.remove('visually-hidden');
                }
            }, 2000);
        }
    }

    updateRank(rank, dailyRank) {
        let rankNum = parseInt(rank);
        let dailyRankNum = dailyRank !== undefined ? parseInt(dailyRank) : 0;

        if (isNaN(rankNum)) {
            console.warn('GameOverPopup: Invalid rank received:', rank);
            return;
        }

        if (rankNum === 0) rankNum = 1;
        if (dailyRankNum === 0) dailyRankNum = 1;

        this.currentRank = rankNum;
        const rankEl = this.element.querySelector('#final-rank');
        if (!rankEl) return;

        if (rankNum > 0) {
            const btnRevive = this.element.querySelector('#btn-revive');
            const isReviveActive = btnRevive &&
                (/** @type {any} */ (btnRevive)).style.display !== 'none' &&
                !btnRevive.classList.contains('revive-fade-out');

            if (isReviveActive && (rankNum <= 10 || dailyRankNum <= 10)) {
                let msg = '';

                if (rankNum <= 10) {
                    if (rankNum === 1) {
                        msg = this.localization.get('rank_first_message');
                    } else {
                        msg = this.localization.get('rank_cheer_message');
                        msg = msg.replace('{rank}', rankNum.toString());
                    }
                }
                else if (dailyRankNum <= 10) {
                    if (dailyRankNum === 1) {
                        msg = this.localization.get('rank_daily_first_message');
                    } else {
                        msg = this.localization.get('rank_daily_cheer_message');
                        msg = msg.replace('{dailyRank}', dailyRankNum.toString());
                    }
                }

                (/** @type {any} */ (rankEl)).innerText = msg;
                (/** @type {any} */ (rankEl)).style.color = 'var(--color-primary)';
                (/** @type {any} */ (rankEl)).style.textShadow = 'var(--shadow-neon-cyan)';
            } else {
                const prefix = this.localization.get('rank_prefix') || '';
                const suffix = this.localization.get('rank_suffix') || '';
                (/** @type {any} */ (rankEl)).innerText = `${prefix}${rankNum}${suffix}`;

                (/** @type {any} */ (rankEl)).style.color = '';
                (/** @type {any} */ (rankEl)).style.textShadow = '';
            }

            rankEl.classList.add('show');
        } else {
            (/** @type {any} */ (rankEl)).innerText = '';
            rankEl.classList.remove('show');
        }
    }

    /**
     * 신기록 또는 높은 순위 달성 시 뱃지를 표시합니다.
     */
    showNewRecordBadge(isNewRecord, rank, dailyRank) {
        const badge = this.element.querySelector('#new-best-badge');
        if (!badge) return;

        let badgeText = '';
        let isTodayStyle = false;

        if (rank && rank <= 3) {
            badgeText = (this.localization.get('label_all_time_rank') || 'Top {rank} All Time').replace('{rank}', rank.toString());
            isTodayStyle = false;
        }
        else if (dailyRank && dailyRank <= 3) {
            badgeText = (this.localization.get('label_daily_rank') || 'Top {rank} Today').replace('{rank}', dailyRank.toString());
            isTodayStyle = true;
        }
        else if (isNewRecord) {
            badgeText = this.localization.get('label_new_best') || 'NEW BEST!';
            isTodayStyle = false;
        }

        if (badgeText) {
            badge.classList.remove('hidden');
            (/** @type {any} */ (badge)).innerText = badgeText;

            if (isTodayStyle) {
                badge.classList.add('today');
                badge.classList.remove('gold');
            } else {
                badge.classList.add('gold');
                badge.classList.remove('today');
            }
        }
    }

    /**
     * 상황에 맞게 타이틀 텍스트를 변경합니다.
     */
    updateTitle(hasReviveButton) {
        if (!this.titleElement || !this.localization) return;

        const key = hasReviveButton ? 'game_over_title' : 'game_over_title_no_revive';
        this.titleElement.innerText = this.localization.get(key) || '';
    }

    /**
     * 언어 변경 시 호출되어 UI 텍스트를 갱신합니다.
     */
    updateLocalization() {
        const btnRevive = this.element.querySelector('#btn-revive');
        const isReviveVisible = btnRevive &&
            (/** @type {any} */ (btnRevive)).style.display !== 'none' &&
            !btnRevive.classList.contains('revive-fade-out');

        this.updateTitle(isReviveVisible);
    }
}

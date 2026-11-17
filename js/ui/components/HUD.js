import BaseComponent from '../BaseComponent.js';
import { EVENTS } from '../../config/Events.js';
import { gsap } from 'gsap';
import CONFIG from '../../config/Config.js';
import registry from '../../core/Registry.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import authService from '../../services/AuthService.js';

const RANK_UPDATE_INTERVAL_MS = 1000;

/**
 * 게임 중 시간을 표시하는 HUD 컴포넌트
 */
export default class HUD extends BaseComponent {
    constructor() {
        super('hud');
        this.lastTimeText = '';
        this.bulletCountEl = null;
        this.rankTrackerEl = null;
        this.rankValueEl = null;
        this.rankChangeEl = null;
        this.previousRank = null;
        this.currentScore = null;
        this.lastRankRenderAt = 0;
        this.isActive = false;

        // Proximity 캐시 변수
        this._lastRectCacheTime = 0;
        this._canvasRect = null;
        this._hudRect = null;
        this._rankRect = null;

        this.mount();

        // 초기 상태: 숨김
        if (this.element) {
            this.element.style.opacity = '0';
            this.element.style.transform = 'translate(-50%, -50px)';
        }
    }

    onMount() {
        super.onMount();
        this.subscribeEvent(EVENTS.GAME.SCORE_UPDATED, (data) => {
            this.currentScore = data?.score;
            this.render(data);
            const now = Date.now();
            if (now - this.lastRankRenderAt >= RANK_UPDATE_INTERVAL_MS) {
                this.renderRank(this.currentScore);
            }
        });
        this.subscribeEvent(EVENTS.GAME.RANK_SNAPSHOT_UPDATED, () => {
            this.renderRank(this.currentScore);
        });

        // Bullet count 요소 찾기
        this.bulletCountEl = document.getElementById('bullet-count');
        this.rankTrackerEl = document.getElementById('rank-tracker');
        this.rankValueEl = document.getElementById('rank-tracker-value');
        this.rankChangeEl = document.getElementById('rank-tracker-change');
    }

    /**
     * @param {Object} data
     * @param {number} data.time
     */
    render(data) {
        if (!data || !this.element) return;

        const newText = `${data.time.toFixed(2)}s`;
        if (newText !== this.lastTimeText) {
            this.element.innerText = newText;
            this.lastTimeText = newText;
        }

        // Bullet count 업데이트 (bulletTestMode일 때만)
        if (CONFIG.bulletTestMode && this.bulletCountEl) {
            const bulletManager = registry.get('bullet');
            if (bulletManager && bulletManager.bullets) {
                const count = bulletManager.bullets.length;
                this.bulletCountEl.textContent = `Bullets: ${count}`;
                this.bulletCountEl.style.display = 'block';
            }
        } else if (this.bulletCountEl) {
            this.bulletCountEl.style.display = 'none';
        }
    }

    /**
     * HUD를 화면에 표시 (애니메이션 포함)
     */
    show() {
        if (!this.element) return;
        gsap.fromTo(
            this.element,
            { y: -50, opacity: 0 },
            {
                y: 0,
                opacity: 1,
                duration: 0.6,
                ease: 'back.out(1.2)',
                immediateRender: true
            }
        );
    }

    /**
     * HUD를 화면에서 숨김 (애니메이션 포함)
     */
    hide() {
        if (this.element) {
            this.element.classList.remove('is-dimmed');
            gsap.to(this.element, {
                y: -50,
                opacity: 0,
                duration: 0.4,
                ease: 'power2.in'
            });
        }
        if (this.rankTrackerEl) {
            this.rankTrackerEl.classList.remove('is-dimmed');
        }
    }

    /**
     * 플레이어 위치에 따른 HUD 희미화 (Proximity Dimming)
     * 플레이어가 HUD 요소와 겹치면 시야 확보를 위해 opacity를 0.15로 페이드
     * @param {number} playerX
     * @param {number} playerY
     * @param {HTMLCanvasElement} canvas
     */
    updateProximity(playerX, playerY, canvas) {
        if (!this.isActive || !this.element || !canvas) return;

        const now = performance.now();
        // 200ms마다 DOM Rect 갱신 (Layout Thrashing 방지)
        if (now - this._lastRectCacheTime > 200) {
            this._lastRectCacheTime = now;
            this._canvasRect = canvas.getBoundingClientRect();
            this._hudRect = this.element.getBoundingClientRect();
            this._rankRect = this.rankTrackerEl ? this.rankTrackerEl.getBoundingClientRect() : null;
        }

        if (!this._canvasRect || this._canvasRect.width === 0) return;

        const scaleX = this._canvasRect.width / CONFIG.canvasWidth;
        const scaleY = this._canvasRect.height / CONFIG.canvasHeight;
        const screenPx = this._canvasRect.left + playerX * scaleX;
        const screenPy = this._canvasRect.top + playerY * scaleY;
        const margin = 35 * scaleX;

        // 1. HUD 타이머 겹침 체크
        if (this._hudRect) {
            const overlapHud =
                screenPx >= this._hudRect.left - margin &&
                screenPx <= this._hudRect.right + margin &&
                screenPy >= this._hudRect.top - margin &&
                screenPy <= this._hudRect.bottom + margin;

            this.element.classList.toggle('is-dimmed', overlapHud);
        }

        // 2. Rank Tracker 겹침 체크
        if (this._rankRect && this.rankTrackerEl) {
            const overlapRank =
                screenPx >= this._rankRect.left - margin &&
                screenPx <= this._rankRect.right + margin &&
                screenPy >= this._rankRect.top - margin &&
                screenPy <= this._rankRect.bottom + margin;

            this.rankTrackerEl.classList.toggle('is-dimmed', overlapRank);
        }
    }

    setActive(visible) {
        if (visible && !this.isActive) {
            this.previousRank = null;
            this.currentScore = null;
            this.lastRankRenderAt = 0;
            if (this.rankValueEl) this.rankValueEl.textContent = '--';
            if (this.rankChangeEl) {
                this.rankChangeEl.textContent = '';
                this.rankChangeEl.className = '';
            }
        }

        this.isActive = visible;
        if (this.rankTrackerEl) {
            this.rankTrackerEl.classList.toggle('is-visible', visible);
        }

        if (visible) {
            this.show();
        } else {
            this.hide();
        }
    }

    /**
     * 세이프 에리어 적용
     */
    applySafeArea(insets) {
        if (!this.element || !insets) return;

        const hudEl = /** @type {any} */ (this.element);
        const safeAreaTop = insets.top;

        hudEl.style.top = '';
        if (safeAreaTop > 0) {
            const hudBaseOffset = parseInt(getComputedStyle(hudEl).top) || 20;
            hudEl.style.top = `${safeAreaTop + hudBaseOffset}px`;
        }

    }

    renderRank(score) {
        if (!this.isActive || !this.rankValueEl || !Number.isFinite(score)) return;

        const rank = supabaseManager.getScoreRankFromSnapshot(score, authService.getUserId());
        if (rank === null) return;
        this.lastRankRenderAt = Date.now();

        const rankText = `${rank.toLocaleString()}`;
        this.rankValueEl.textContent = rankText;
        if (this.previousRank !== null && rank !== this.previousRank && this.rankChangeEl) {
            const improvedBy = this.previousRank - rank;
            const improved = improvedBy > 0;
            this.rankChangeEl.textContent = `${improved ? '↑' : '↓'} ${Math.abs(improvedBy)}`;
            this.rankChangeEl.className = improved ? 'rank-up' : 'rank-down';

            if (improved) {
                this.animateRankSurge(this.previousRank);
            }
        }
        this.previousRank = rank;
    }

    animateRankSurge(previousRank) {
        if (!this.rankTrackerEl || !this.rankValueEl) return;

        const scoreContainer = this.rankValueEl.parentElement;
        if (!scoreContainer) return;

        const previousGhost = scoreContainer.querySelector('.rank-tracker-value-ghost');
        if (previousGhost) previousGhost.remove();

        const ghost = document.createElement('span');
        ghost.className = 'rank-tracker-value-ghost';
        ghost.textContent = previousRank.toLocaleString();
        scoreContainer.appendChild(ghost);

        gsap.killTweensOf([this.rankValueEl, ghost]);
        gsap.set(ghost, { y: 0, opacity: 0.8, filter: 'blur(0px)' });
        gsap.fromTo(
            ghost,
            { y: 0, opacity: 0.8, filter: 'blur(0px)' },
            {
                y: -52,
                opacity: 0,
                filter: 'blur(7px)',
                duration: 0.6,
                ease: 'power2.inOut',
                onComplete: () => ghost.remove()
            }
        );
        gsap.fromTo(
            this.rankValueEl,
            { y: 30, opacity: 0.2, filter: 'blur(8px)' },
            {
                y: 0,
                opacity: 1,
                filter: 'blur(0px)',
                duration: 0.7,
                ease: 'power2.inOut',
                overwrite: true
            }
        );

        this.rankTrackerEl.classList.remove('is-surging');
        void this.rankTrackerEl.offsetWidth;
        this.rankTrackerEl.classList.add('is-surging');
        clearTimeout(this.rankSurgeTimer);
        this.rankSurgeTimer = setTimeout(() => {
            this.rankTrackerEl?.classList.remove('is-surging');
        }, 900);
    }

    /**
     * 애니메이션 중단
     */
    killTweens() {
        if (this.element) {
            gsap.killTweensOf(this.element);
        }
    }

    destroy() {
        clearTimeout(this.rankSurgeTimer);
        this.killTweens();
        super.destroy();
    }
}

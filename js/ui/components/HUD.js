import BaseComponent from '../BaseComponent.js';
import { EVENTS } from '../../config/Events.js';
import { gsap } from 'gsap';
import CONFIG from '../../config/Config.js';
import registry from '../../core/Registry.js';

/**
 * 게임 중 시간을 표시하는 HUD 컴포넌트
 */
export default class HUD extends BaseComponent {
    constructor() {
        super('hud');
        this.lastTimeText = '';
        this.bulletCountEl = null;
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
            this.render(data);
        });

        // Bullet count 요소 찾기
        this.bulletCountEl = document.getElementById('bullet-count');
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
        if (!this.element) return;
        gsap.to(this.element, {
            y: -50,
            opacity: 0,
            duration: 0.4,
            ease: 'power2.in'
        });
    }

    setActive(visible) {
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

    /**
     * 애니메이션 중단
     */
    killTweens() {
        if (this.element) {
            gsap.killTweensOf(this.element);
        }
    }

    destroy() {
        this.killTweens();
        super.destroy();
    }
}

import BaseComponent from '../BaseComponent.js';

/**
 * 게임 중 시간을 표시하는 HUD 컴포넌트
 */
export default class HUD extends BaseComponent {
    constructor() {
        super('hud');
        this.lastTimeText = '';
        this.mount();
    }

    /**
     * @param {Object} data
     * @param {number} data.time
     */
    render(data) {
        if (!data || !this.element) return;

        const safeTime = typeof data.time === 'number' ? Math.max(0, data.time) : 0;
        const newText = `${safeTime.toFixed(2)}s`;
        if (newText !== this.lastTimeText) {
            this.element.innerText = newText;
            this.lastTimeText = newText;
        }
    }

    setActive(visible) {
        if (this.element) {
            this.element.classList.toggle('active', visible);
        }
    }
}

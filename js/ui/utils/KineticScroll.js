import { Logger } from '../../utils/Logger.js';

/**
 * KineticScroll.js
 * 관성 스크롤 구현 유틸리티
 *
 * 터치 및 마우스 이벤트를 캡처하여 관성 있는 스크롤 동작을 제공합니다.
 * 모든 내부 로깅은 표준 Logger를 사용합니다.
 */
export class KineticScroll {
    /**
     * @param {HTMLElement} element - 스크롤을 적용할 DOM 요소
     * @param {object} [options={}] - 스크롤 옵션
     */
    constructor(element, options = {}) {
        this.logger = new Logger('KineticScroll');
        this.element = element;
        this.options = {
            friction: 0.95,
            velocityMultiplier: 1.0,
            ...options
        };

        this.isDragging = false;
        this.startY = 0;
        this.lastY = 0;
        this.lastTime = 0;
        this.velocity = 0;
        this.animationFrameId = null;

        this.bindEvents();
        this.logger.log('KineticScroll Initialized');
    }

    bindEvents() {
        this.element.addEventListener('touchstart', this.onTouchStart.bind(this), {
            passive: false
        });
        this.element.addEventListener('touchmove', this.onTouchMove.bind(this), { passive: false });
        this.element.addEventListener('touchend', this.onTouchEnd.bind(this));

        // PC 테스트를 위한 마우스 지원
        this.element.addEventListener('mousedown', this.onMouseDown.bind(this));
        document.addEventListener('mousemove', this.onMouseMove.bind(this));
        document.addEventListener('mouseup', this.onMouseUp.bind(this));
    }

    onTouchStart(e) {
        this.startDrag(e.touches[0].clientY);
    }

    onTouchMove(e) {
        if (e.cancelable) e.preventDefault();
        this.moveDrag(e.touches[0].clientY);
    }

    onTouchEnd() {
        this.endDrag();
    }

    onMouseDown(e) {
        this.startDrag(e.clientY);
    }

    onMouseMove(e) {
        if (!this.isDragging) return;
        e.preventDefault();
        this.moveDrag(e.clientY);
    }

    onMouseUp() {
        if (this.isDragging) {
            this.endDrag();
        }
    }

    startDrag(y) {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        this.isDragging = true;
        this.startY = y;
        this.lastY = y;
        this.lastTime = Date.now();
        this.velocity = 0;
    }

    moveDrag(y) {
        if (!this.isDragging) return;

        const now = Date.now();
        const deltaY = y - this.lastY;
        const dt = now - this.lastTime;

        this.element.scrollTop -= deltaY;

        if (dt > 0) {
            this.velocity = deltaY / dt;
        }

        this.lastY = y;
        this.lastTime = now;
    }

    endDrag() {
        this.isDragging = false;
        const multiplier = this.options.velocityMultiplier || 1.0;
        this.velocity *= multiplier;
        this.startMomentum();
    }

    startMomentum() {
        const step = () => {
            if (Math.abs(this.velocity) < 0.1) {
                this.animationFrameId = null;
                return;
            }

            const friction = this.options.friction || 0.95;
            this.velocity *= friction;
            this.element.scrollTop -= this.velocity * 16;

            if (this.element.scrollTop <= 0 && this.velocity > 0) {
                this.velocity = 0;
            }
            if (
                this.element.scrollTop >= this.element.scrollHeight - this.element.clientHeight &&
                this.velocity < 0
            ) {
                this.velocity = 0;
            }

            this.animationFrameId = requestAnimationFrame(step);
        };

        this.animationFrameId = requestAnimationFrame(step);
    }

    /**
     * 상태 업데이트 및 로깅 (테스트/디버그용)
     */
    update() {
        this.logger.log('Updating KineticScroll state', {
            scrollTop: this.element.scrollTop,
            velocity: this.velocity
        });
    }

    refresh() {
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
        this.velocity = 0;
        this.isDragging = false;
    }

    destroy() {
        this.refresh();
        // 실제 운영 환경에서는 이벤트 리스너 제거 로직이 추가되어야 함
    }
}

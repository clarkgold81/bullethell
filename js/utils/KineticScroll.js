export class KineticScroll {
    constructor(element, options = {}) {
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
        this.isScrollActive = false;

        this.bindEvents();
    }

    bindEvents() {
        this.element.addEventListener('touchstart', this.onTouchStart.bind(this), {
            passive: false
        });
        this.element.addEventListener('touchmove', this.onTouchMove.bind(this), { passive: false });
        this.element.addEventListener('touchend', this.onTouchEnd.bind(this));

        // Mouse support for testing on PC (optional, can be removed)
        this.element.addEventListener('mousedown', this.onMouseDown.bind(this));
        document.addEventListener('mousemove', this.onMouseMove.bind(this));
        document.addEventListener('mouseup', this.onMouseUp.bind(this));
    }

    onTouchStart(e) {
        this.startDrag(e.touches[0].clientY);
    }

    onTouchMove(e) {
        // Prevent native scroll to take full control
        if (e.cancelable) e.preventDefault();
        this.moveDrag(e.touches[0].clientY);
    }

    onTouchEnd(e) {
        this.endDrag();
    }

    // Mouse handlers
    onMouseDown(e) {
        this.startDrag(e.clientY);
    }

    onMouseMove(e) {
        if (!this.isDragging) return;
        e.preventDefault();
        this.moveDrag(e.clientY);
    }

    onMouseUp(e) {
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

        // Move scroll immediately
        this.element.scrollTop -= deltaY;

        // Calculate velocity (pixels per ms)
        if (dt > 0) {
            this.velocity = deltaY / dt;
        }

        this.lastY = y;
        this.lastTime = now;
    }

    endDrag() {
        this.isDragging = false;

        // Apply multiplier requested by user ("faster speed when releasing")
        const multiplier = this.options.velocityMultiplier || 1.0;
        this.velocity *= multiplier;

        // Start momentum
        this.startMomentum();
    }

    startMomentum() {
        const step = () => {
            if (Math.abs(this.velocity) < 0.1) {
                this.animationFrameId = null;
                return;
            }

            // Apply friction
            const friction = this.options.friction || 0.95;
            this.velocity *= friction;

            // Apply movement
            this.element.scrollTop -= this.velocity * 16; // approximate per frame (16ms)

            // Boundary checks (optional, scrollTop handles it natively mostly)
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
     * 현재 스크롤 애니메이션 중지 및 상태 초기화
     */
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
    }
}

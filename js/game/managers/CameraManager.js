/**
 * 카메라 관리 클래스
 * 줌 인/아웃 효과를 관리합니다.
 */

export default class CameraManager {
    constructor(canvasWidth, canvasHeight) {
        this.width = canvasWidth;
        this.height = canvasHeight;

        // Zoom State
        this.scale = 1.0;
        this.focus = { x: canvasWidth / 2, y: canvasHeight / 2 };
        this.phase = 'none'; // 'none', 'in', 'out', 'revive_in', 'revive_out'
        this.startTime = 0;

        // Shake State (Optional integration later, currently in EffectManager)
    }

    resize(width, height) {
        this.width = width;
        this.height = height;
        // 필요하다면 focus 재설정 등을 할 수 있으나, 현재 focus는 동적으로 설정되므로 크기만 갱신.
    }

    startZoomSequence(type, targetX, targetY) {
        this.startTime = performance.now();
        this.focus = { x: targetX, y: targetY };

        if (type === 'gameover') {
            this.phase = 'in';
        } else if (type === 'revive') {
            this.phase = 'revive_in';
            this.scale = 1.0;
        }
    }

    reset() {
        this.scale = 1.0;
        this.phase = 'none';
        this.focus = { x: this.width / 2, y: this.height / 2 };
    }

    update() {
        if (this.phase === 'none') return null;

        const now = performance.now();
        const elapsed = (now - this.startTime) / 1000;
        let result = null; // Return value to signal events (e.g., show game over screen)

        if (this.phase === 'in') {
            const duration = 2.5;
            if (elapsed >= duration) {
                this.phase = 'out';
                this.startTime = now;
                this.scale = 2.0;
            } else {
                // Ease out cubic
                const t = elapsed / duration;
                const ease = 1 - Math.pow(1 - t, 3);
                this.scale = 1.0 + (1.0 * ease);
            }
        } else if (this.phase === 'out') {
            const duration = 0.5;
            if (elapsed >= duration) {
                this.phase = 'finished';
                this.scale = 1.0;
                result = 'show_gameover';
            } else {
                // Linear return
                const t = elapsed / duration;
                this.scale = 2.0 - (1.0 * t);
            }
        }

        // Revive Sequence
        else if (this.phase === 'revive_in') {
            const duration = 2.5;
            if (elapsed >= duration) {
                this.phase = 'revive_out';
                this.startTime = now;
                this.scale = 2.0;
            } else {
                // Ease In Cubic
                const t = elapsed / duration;
                const ease = t * t * t;
                this.scale = 1.0 + (1.0 * ease);
            }
        } else if (this.phase === 'revive_out') {
            const duration = 0.5;
            if (elapsed >= duration) {
                this.phase = 'none';
                this.scale = 1.0;
                result = 'revive_complete';
            } else {
                const t = elapsed / duration;
                this.scale = 2.0 - (1.0 * t);
            }
        }

        return result;
    }

    applyTransform(ctx) {
        if (this.scale !== 1.0) {
            ctx.translate(this.focus.x, this.focus.y);
            ctx.scale(this.scale, this.scale);
            ctx.translate(-this.focus.x, -this.focus.y);
        }
    }
}

/**
 * StartMessage.js
 * "DODGE!" 등의 시작 메시지 애니메이션 연출을 담당합니다.
 * 제자리에서 페이드/스케일만 사용 — 오프스크린 슬라이드, 스큐, 글로우 없음.
 */
import CONFIG from '../../config/Config.js';

export default class StartMessage {
    constructor() {
        this.reset();
    }

    reset() {
        this.active = false;
        this.text = '';
        this.phase = 'in'; // 'in', 'stay', 'out'
        this.timer = 0;
        this.alpha = 0;
        this.scale = 0.92;
    }

    show(text) {
        this.active = true;
        this.text = text;
        this.phase = 'in';
        this.timer = 0;
        this.alpha = 0;
        this.scale = 0.92;
    }

    update() {
        if (!this.active) return;

        if (this.phase === 'in') {
            // Ease toward full opacity / scale 1 in place
            this.alpha += (1 - this.alpha) * 0.25;
            this.scale += (1 - this.scale) * 0.25;
            if (this.alpha > 0.95) {
                this.alpha = 1;
                this.scale = 1;
                this.phase = 'stay';
                this.timer = 0;
            }
        } else if (this.phase === 'stay') {
            this.timer++;
            if (this.timer > CONFIG.animation.startMessageHold) {
                this.phase = 'out';
            }
        } else if (this.phase === 'out') {
            this.alpha -= 0.12;
            if (this.alpha <= 0) {
                this.alpha = 0;
                this.active = false;
            }
        }
    }

    draw(ctx) {
        if (!this.active) return;

        ctx.save();
        ctx.translate(CONFIG.canvasWidth / 2, CONFIG.canvasHeight / 2);
        ctx.scale(this.scale, this.scale);

        ctx.fillStyle = `rgba(0, 242, 255, ${this.alpha})`;
        ctx.shadowBlur = 0;
        ctx.font = "800 84px 'Outfit', sans-serif";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.text, 0, 0);

        // White core
        ctx.fillStyle = `rgba(255, 255, 255, ${this.alpha * 0.85})`;
        ctx.fillText(this.text, 0, 0);

        ctx.restore();
    }

    destroy() {
        this.active = false;
        this.text = '';
    }
}

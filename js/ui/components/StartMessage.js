/**
 * StartMessage.js
 * "DODGE!" 등의 시작 메시지 애니메이션 연출을 담당합니다.
 */
import CONFIG from '../../config/Config.js';
import { GameConfig } from '../../config/Constants.js';

export default class StartMessage {
    constructor() {
        this.reset();
    }

    reset() {
        this.active = false;
        this.text = '';
        this.phase = 'in'; // 'in', 'stay', 'out'
        this.timer = 0;
        this.x = 0;
        this.skew = 0;
        this.alpha = 1;
        this.scale = 0.5;
    }

    show(text) {
        this.active = true;
        this.text = text;
        this.phase = 'in';
        this.timer = 0;
        this.x = -CONFIG.canvasWidth * 0.5;
        this.skew = -20;
        this.alpha = 1;
        this.scale = 0.5;
    }

    update() {
        if (!this.active) return;

        const centerX = CONFIG.canvasWidth / 2;

        if (this.phase === 'in') {
            this.x += (centerX - this.x) * 0.35;
            this.skew = -25 * (Math.abs(centerX - this.x) / 300);

            if (Math.abs(centerX - this.x) < 5) {
                this.x = centerX;
                this.skew = 0;
                this.phase = 'stay';
                this.timer = 0;
            }
        } else if (this.phase === 'stay') {
            this.timer++;
            this.skew = 0;
            if (this.timer > GameConfig.Animation.START_MESSAGE_HOLD) {
                this.phase = 'out';
            }
        } else if (this.phase === 'out') {
            this.x += (this.x - (centerX - 200)) * 0.35;
            if (this.x < centerX) this.x += 40;
            this.skew = 25;

            if (this.x > CONFIG.canvasWidth + 500) {
                this.active = false;
            }
        }
    }

    draw(ctx) {
        if (!this.active) return;

        ctx.save();
        ctx.translate(this.x, CONFIG.canvasHeight / 2);

        const skewRad = (this.skew * Math.PI) / 180;
        ctx.transform(1, 0, Math.tan(skewRad), 1, 0, 0);

        ctx.fillStyle = `rgba(0, 242, 255, ${this.alpha})`;
        ctx.shadowBlur = 20;
        ctx.shadowColor = CONFIG.colors.primary;
        ctx.font = "italic 900 100px 'Outfit', sans-serif";
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.text, 0, 0);

        // White core
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.shadowBlur = 0;
        ctx.fillText(this.text, 0, 0);

        ctx.restore();
    }

    destroy() {
        this.active = false;
        this.text = '';
    }
}

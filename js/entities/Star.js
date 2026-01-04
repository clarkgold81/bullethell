import CONFIG from '../config/Config.js';

/**
 * 배경 별 엔터티
 * 배경에 떠다니는 별을 표현합니다.
 */
export default class Star {
    constructor(w, h) {
        this.x = Math.random() * w;
        this.y = Math.random() * h;
        this.size = Math.random() * 2 + 0.5;
        this.blinkSpeed = Math.random() * 0.05 + 0.01;
        this.alpha = Math.random();
        this.direction = 1;
    }

    update(h, moveAmount, timeScale = 1.0, nx = 0, ny = 0) {
        this.y += moveAmount; // Base Vertical Flow

        // Horizontal Parallax based on Player Position (Very Subtle)
        // Set weights very low so they don't seem overly sensitive to player movement.
        const parallaxWeight = this.size * this.size;
        this.parallaxX = nx * -parallaxWeight;
        this.parallaxY = ny * -parallaxWeight;

        if (this.y > h) {
            this.y = -Math.random() * 20; // 0 대신 약간 위쪽(랜덤)에서 생성하여 일렬 현상 방지
            this.x = Math.random() * CONFIG.canvasWidth;
        }

        // Apply timeScale to blink speed
        this.alpha += this.blinkSpeed * this.direction * timeScale;
        if (this.alpha >= 1) {
            this.alpha = 1;
            this.direction = -1;
        }
        if (this.alpha <= 0.2) {
            this.alpha = 0.2;
            this.direction = 1;
        }
    }

    draw(ctx) {
        // Optimized: fillStyle은 BackgroundManager에서 batch 설정
        // Use Precomputed Parallax Offset
        const x = this.x + (this.parallaxX || 0);
        const y = this.y + (this.parallaxY || 0);

        ctx.rect(x, y, this.size, this.size);
    }
}

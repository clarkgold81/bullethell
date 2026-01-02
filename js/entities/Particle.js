/**
 * 파티클 엔터티
 * 폭발 효과 등에 사용되는 파티클을 표현합니다.
 */

export default class Particle {
    constructor(x, y, color, size, vx, vy, life) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.size = size;
        this.vx = vx;
        this.vy = vy;
        this.life = life; // 0.0 to 1.0
        this.decay = Math.random() * 0.03 + 0.01;
        this.shrink = 0.95;
        this.friction = 1.0;
        this.target = null; // {x, y}
        this.attraction = 0; // 끌어당기는 힘의 강도
    }

    update(timeScale = 1.0) {
        // Apply friction (velocity damping)
        const damping = Math.pow(this.friction, timeScale);
        this.vx *= damping;
        this.vy *= damping;

        // Apply attraction to target
        if (this.target && this.attraction > 0) {
            const dx = this.target.x - this.x;
            const dy = this.target.y - this.y;
            // 타겟으로 향하는 가속도 부여
            this.vx += dx * this.attraction * timeScale;
            this.vy += dy * this.attraction * timeScale;
        }

        this.x += this.vx * timeScale;
        this.y += this.vy * timeScale;
        this.life -= this.decay * timeScale;

        this.size *= Math.pow(this.shrink, timeScale);
    }

    draw(ctx, skipFillStyle = false) {
        ctx.globalAlpha = this.life;
        if (!skipFillStyle) ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
    }
}

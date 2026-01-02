import CONFIG from '../../config/Config.js';
import ObjectPool from '../../utils/ObjectPool.js';

/**
 * 총알 관리 클래스
 * 총알의 생성, 업데이트, 충돌 감지를 담당합니다.
 */

// 최적화: 상수 캐싱
const TWO_PI = Math.PI * 2;

export default class BulletManager {
    constructor() {
        this.bullets = [];

        // Initialize Object Pool
        this.pool = new ObjectPool(
            () => ({ x: 0, y: 0, dx: 0, dy: 0, radius: 0, color: '' }), // Factory
            (b, x, y, dx, dy, radius, color) => { // Reset
                b.x = x; b.y = y;
                b.dx = dx; b.dy = dy;
                b.radius = radius;
                b.color = color;
            },
            200 // Initial Size
        );

        // 메모리 최적화: 그룹 객체 재사용
        this._colorGroups = {};
        this._colorKeys = [];
    }

    reset() {
        // Release all active bullets back to pool
        for (let i = 0; i < this.bullets.length; i++) {
            this.pool.release(this.bullets[i]);
        }
        this.bullets = [];
    }

    spawn(x, y, dx, dy, radius, color) {
        const bullet = this.pool.get(x, y, dx, dy, radius, color);
        this.bullets.push(bullet);
    }

    update(dt, player, onHit, timeScale = 1.0) {
        // Update Bullets
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];

            // Replaced manual dt/16 with timeScale
            b.x += b.dx * timeScale;
            b.y += b.dy * timeScale;

            // Collision Check - Only if player exists (skip in Game Over)
            if (player && onHit) {
                const dx = player.x - b.x;
                const dy = player.y - b.y;
                // 최적화: Math.sqrt 제거, 거리 제곱 비교
                const distSq = dx * dx + dy * dy;
                const radiusSum = CONFIG.playerSize / 2 + b.radius;

                if (distSq < radiusSum * radiusSum) {
                    if (!player.isInvincible) {
                        // Remove bullet immediately
                        this.pool.release(b);
                        this.bullets.splice(i, 1);

                        onHit();
                    }
                }
            }

            // Boundary Check
            if (b.x < -50 || b.x > CONFIG.canvasWidth + 50 || b.y < -50 || b.y > CONFIG.canvasHeight + 50) {
                this.pool.release(b); // Release to pool
                this.bullets.splice(i, 1);
            }
        }
    }

    draw(ctx) {
        const len = this.bullets.length;
        if (len === 0) return;

        // 메모리 최적화: 그룹 객체 재사용 (매 프레임 새 객체 생성 방지)
        const groups = this._colorGroups;
        const colorKeys = this._colorKeys;

        // 기존 그룹 초기화 (키는 유지, 배열만 비움)
        for (let i = 0; i < colorKeys.length; i++) {
            if (groups[colorKeys[i]]) groups[colorKeys[i]].length = 0;
        }

        // Group bullets by color for batching
        for (let i = 0; i < len; i++) {
            const b = this.bullets[i];
            if (!groups[b.color]) {
                groups[b.color] = [];
                colorKeys.push(b.color);
            }
            groups[b.color].push(b);
        }

        for (let c = 0; c < colorKeys.length; c++) {
            const color = colorKeys[c];
            const list = groups[color];
            const listLen = list.length;
            if (listLen === 0) continue;

            // 성능 최적화: shadowBlur 제거
            // 대신 반투명한 큰 원(Glow)을 먼저 그리고, 본체를 그립니다.

            // 1. Fake Glow (Larger, Transparent)
            ctx.shadowBlur = 0; // 명시적 해제
            ctx.globalAlpha = 0.3; // 반투명
            ctx.fillStyle = color;
            ctx.beginPath();
            for (let j = 0; j < listLen; j++) {
                const b = list[j];
                const glowRadius = b.radius * 1.6; // 1.6배 크기의 글로우
                ctx.moveTo(b.x + glowRadius, b.y);
                ctx.arc(b.x, b.y, glowRadius, 0, TWO_PI);
            }
            ctx.fill();

            // 2. Main Color Body (Original Size)
            ctx.globalAlpha = 1.0; // 투명도 복구
            ctx.fillStyle = color;
            ctx.beginPath();
            for (let j = 0; j < listLen; j++) {
                const b = list[j];
                ctx.moveTo(b.x + b.radius, b.y);
                ctx.arc(b.x, b.y, b.radius, 0, TWO_PI);
            }
            ctx.fill();

            // 3. Draw White Cores
            ctx.fillStyle = CONFIG.colors.white;
            ctx.beginPath();
            for (let j = 0; j < listLen; j++) {
                const b = list[j];
                const r = b.radius * 0.6;
                ctx.moveTo(b.x + r, b.y);
                ctx.arc(b.x, b.y, r, 0, TWO_PI);
            }
            ctx.fill();
        }
    }
}

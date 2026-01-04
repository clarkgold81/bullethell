import CONFIG from '../../config/Config.js';
import ObjectPool from '../../utils/ObjectPool.js';

/**
 * 총알 관리 클래스
 * 총알의 생성, 업데이트, 충돌 감지를 담당합니다.
 */

// 최적화: 상수 캐싱
const TWO_PI = Math.PI * 2;

export default class BulletManager {
    constructor(textureAtlasManager) {
        this.bullets = [];
        this.atlas = textureAtlasManager;

        // Initialize Object Pool
        this.pool = new ObjectPool(
            () => ({ x: 0, y: 0, dx: 0, dy: 0, radius: 0, color: '' }), // Factory
            (b, x, y, dx, dy, radius, color) => {
                // Reset
                b.x = x;
                b.y = y;
                b.dx = dx;
                b.dy = dy;
                b.radius = radius;
                b.color = color;
            },
            200 // Initial Size
        );

        // 메모리 최적화: 그룹 객체 재사용
        this._colorGroups = {};
        this._colorKeys = [];

        // 스프라이트 생성 여부 캐싱
        this._definedSprites = new Set();

        // 베이스 스프라이트 크기 (반지름 20 -> 지름 40 + 여유분)
        this.BASE_RADIUS = 20;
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
            if (
                b.x < -50 ||
                b.x > CONFIG.canvasWidth + 50 ||
                b.y < -50 ||
                b.y > CONFIG.canvasHeight + 50
            ) {
                this.pool.release(b); // Release to pool
                this.bullets.splice(i, 1);
            }
        }
    }

    /**
     * 지정된 색상의 총알 스프라이트를 아틀라스에 정의합니다.
     */
    _defineBulletSprite(color) {
        const r = this.BASE_RADIUS;
        // 글로우를 포함하기 위해 캔버스 크기를 넉넉하게 잡음 (지름 * 2 정도)
        const size = r * 4;
        const spriteName = `bullet_${color}`;

        this.atlas.defineSprite(spriteName, size, size, (ctx, cx, cy) => {
            // 1. Glow (Large, Transparent)
            const glowRadius = r * 1.6;
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 0.3;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
            ctx.fill();

            // 2. Main Body
            ctx.globalAlpha = 1.0;
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();

            // 3. White Core
            const coreRadius = r * 0.6;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
            ctx.fill();
        });

        this._definedSprites.add(color);
    }

    draw(ctx) {
        const len = this.bullets.length;
        if (len === 0) return;

        // 그룹핑 로직 (기존 유지)
        const groups = this._colorGroups;
        const colorKeys = this._colorKeys;

        for (let i = 0; i < colorKeys.length; i++) {
            if (groups[colorKeys[i]]) groups[colorKeys[i]].length = 0;
        }

        for (let i = 0; i < len; i++) {
            const b = this.bullets[i];
            if (!groups[b.color]) {
                groups[b.color] = [];
                colorKeys.push(b.color);
            }
            groups[b.color].push(b);
        }

        // Draw Batches using Atlas
        for (let c = 0; c < colorKeys.length; c++) {
            const color = colorKeys[c];
            const list = groups[color];
            const listLen = list.length;
            if (listLen === 0) continue;

            // Lazy Definition
            if (!this._definedSprites.has(color)) {
                this._defineBulletSprite(color);
            }

            const spriteName = `bullet_${color}`;

            // Draw all bullets of this color
            for (let j = 0; j < listLen; j++) {
                const b = list[j];
                // 스케일 계산: 현재 총알 반지름 / 베이스 반지름
                const scale = b.radius / this.BASE_RADIUS;

                this.atlas.drawSprite(ctx, spriteName, b.x, b.y, scale);
            }
        }

        // 디버깅용 (필요시 주석 해제)
        // if (!window.atlasDebug) { window.atlasDebug = true; this.atlas.debugRender(); }
    }
}

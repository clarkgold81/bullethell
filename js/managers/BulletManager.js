import CONFIG from '../config/Config.js';
import ObjectPool from '../utils/ObjectPool.js';
import { BaseManager } from '../core/BaseManager.js';

/**
 * 총알 관리 클래스
 * 총알의 생성, 업데이트, 충돌 감지를 담당합니다.
 */

// 최적화: 상수 캐싱
const TWO_PI = Math.PI * 2;

export default class BulletManager extends BaseManager {
    constructor(textureAtlasManager) {
        super('BulletManager');
        this.bullets = [];
        this.atlas = textureAtlasManager;

        // Initialize Object Pool
        this.pool = new ObjectPool(
            () => ({ x: 0, y: 0, dx: 0, dy: 0, radius: 0, color: '', type: '', grazed: false }), // Factory
            (b, x, y, dx, dy, radius, color, type) => {
                // Reset
                b.x = x;
                b.y = y;
                b.dx = dx;
                b.dy = dy;
                b.radius = radius;
                b.color = color;
                b.type = type;
                b.grazed = false;
            },
            200 // Initial Size
        );

        // 근접 회피(graze) 카운트 — 데일리 미션 진행도용
        this.grazeCount = 0;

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
        this.grazeCount = 0;
    }

    spawn(x, y, dx, dy, radius, color, type = '') {
        const bullet = this.pool.get(x, y, dx, dy, radius, color, type);
        this.bullets.push(bullet);
    }

    update(dt, player, onHit, timeScale = 1.0) {
        // [최적화] 플레이어 크기는 자주 바뀌지 않으므로 미리 계산 가능성 있음 (현재는 매번 계산)
        const playerRadius = CONFIG.playerSize / 2;

        // Update Bullets
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];

            b.x += b.dx * timeScale;
            b.y += b.dy * timeScale;

            // Collision Check
            // 🔫 Bullet Test 모드: 충돌 무시 (무적)
            if (player && onHit && !CONFIG.bulletTestMode) {
                const dx = player.x - b.x;
                const dy = player.y - b.y;
                // [최적화] 거리 제곱 비교 (Math.sqrt 제거 상태 유지)
                const distSq = dx * dx + dy * dy;
                const radiusSum = playerRadius + b.radius;
                const radiusSumSq = radiusSum * radiusSum; // 매번 b.radius가 다를 수 있으므로 여기까지만 최적화

                if (distSq < radiusSumSq) {
                    if (!player.isInvincible) {
                        this.pool.release(b);
                        this.bullets.splice(i, 1);
                        onHit();
                    }
                } else if (!b.grazed) {
                    // 충돌 반경 +30 이내를 아슬아슬하게 피하면 graze로 1회만 카운트
                    const grazeRadius = radiusSum + 30;
                    if (distSq < grazeRadius * grazeRadius) {
                        b.grazed = true;
                        this.grazeCount++;
                    }
                }
            }

            // Boundary Check (캔버스 밖으로 나간 총알 제거)
            if (
                b.x < -100 ||
                b.x > CONFIG.canvasWidth + 100 ||
                b.y < -100 ||
                b.y > CONFIG.canvasHeight + 100
            ) {
                this.pool.release(b);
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

        // [최적화] 매 프레임 그룹화(Grouping)하는 오버헤드 제거.
        // 아틀라스(Atlas)를 사용하므로 소스 이미지가 동일하여 순차 드로잉의 성능 차이가 거의 없음.
        for (let i = 0; i < len; i++) {
            const b = this.bullets[i];
            const color = b.color;

            // Lazy Sprite Definition
            if (!this._definedSprites.has(color)) {
                this._defineBulletSprite(color);
            }

            const spriteName = `bullet_${color}`;
            const scale = b.radius / this.BASE_RADIUS;

            // Blink 효과 처리
            // Blink 효과 처리 (b.type 뿐만 아니라 색상으로도 확인하여 HMR 등에서 속성이 누락되는 이슈 방지)
            const isBlink = b.type === 'blink' || b.color === CONFIG.colors.blink;
            
            // 깜빡이는 총알은 400ms 주기로 200ms 동안은 아예 렌더링을 스킵하여 완전히 사라지게 함
            if (isBlink && Date.now() % 400 < 200) {
                continue;
            }

            // TextureAtlasManager의 최적화된 drawSprite 호출 (angle=0)
            this.atlas.drawSprite(ctx, spriteName, b.x, b.y, scale);
        }
    }
}

import * as PIXI from 'pixi.js';
import CONFIG from '../config/Config.js';
import { BaseManager } from '../core/BaseManager.js';
import { parseColorToNumber } from '../utils/ColorUtils.js';

/**
 * Pixi.js 기반 총알 관리 클래스 (DOD 최적화 버전)
 * WebGL 렌더링을 통해 수천 개의 총알을 60fps로 처리합니다.
 *
 * [Algorithmic Optimization] Data-Oriented Design (SOA) 적용
 * - Array of Objects (AOS) -> Structure of Arrays (SOA)
 * - Float32Array 사용으로 메모리 레이아웃 최적화 및 GC 제거
 */
export default class PixiBulletManager extends BaseManager {
    constructor(pixiApp) {
        super('PixiBulletManager');
        this.app = pixiApp;

        // [Optimization] SOA (Structure of Arrays)
        this.MAX_BULLETS = 2000;
        this.count = 0;

        // Physics Data (TypedArrays for continuous memory)
        this.x = new Float32Array(this.MAX_BULLETS);
        this.y = new Float32Array(this.MAX_BULLETS);
        this.dx = new Float32Array(this.MAX_BULLETS);
        this.dy = new Float32Array(this.MAX_BULLETS);
        this.radius = new Float32Array(this.MAX_BULLETS);

        // Object Data (Sparse/References)
        this.sprites = new Array(this.MAX_BULLETS);
        this.types = new Array(this.MAX_BULLETS); // 총알 타입 추적용
        this.grazed = new Uint8Array(this.MAX_BULLETS); // graze 카운트 완료 여부 (총알당 1회)
        this.grazeCount = 0; // 근접 회피 누적 횟수 — 데일리 미션 진행도용
        this.colors = new Uint32Array(this.MAX_BULLETS); // Optional: if we need to track color

        // Main Container
        this.container = new PIXI.Container();
        this.container.label = 'BulletsContainer';
        this.container.sortableChildren = false;

        const gameLayer = this.app.stage.getChildByLabel('GameLayer');
        if (gameLayer) {
            gameLayer.addChild(this.container);
        } else {
            this.app.stage.addChild(this.container);
        }

        // Sprite Pool
        this.spritePool = [];
        this.SPRITE_POOL_SIZE = 500;

        // Texture Management
        this.textures = new Map();
        this.BASE_RADIUS = 20;
        this.colorMap = {};

        this._preloadTextures();

        this._frameCount = 0;
        this.logger.log('initialized (SOA Mode)');
    }

    _preloadTextures() {
        const colors = [
            0x00f2ff, // cyan
            0xff0055, // pink
            0xff9900, // orange
            0xbf00ff // purple
        ];
        colors.forEach((color) => this._createBulletTexture(color));
    }

    _createBulletTexture(color) {
        if (this.textures.has(color)) return this.textures.get(color);

        const r = this.BASE_RADIUS;
        const size = r * 4;
        const graphics = new PIXI.Graphics();

        // [v8] Graphics.fill now accepts color objects and improved options
        graphics.circle(size / 2, size / 2, r * 1.6);
        graphics.fill({ color: color, alpha: 0.3 });

        graphics.circle(size / 2, size / 2, r);
        graphics.fill({ color: color });

        graphics.circle(size / 2, size / 2, r * 0.6);
        graphics.fill({ color: 0xffffff });

        const texture = this.app.renderer.generateTexture({
            target: graphics,
            resolution: 2,
            antialias: true
        });

        this.textures.set(color, texture);
        graphics.destroy();
        return texture;
    }

    reset() {
        // 모든 활성 스프라이트 반환 (씬그래프 유지, 가시성만 해제)
        for (let i = 0; i < this.count; i++) {
            const sprite = this.sprites[i];
            if (sprite) {
                sprite.visible = false;
                this.spritePool.push(sprite);
                this.sprites[i] = null;
            }
        }
        this.count = 0;
        this.grazeCount = 0;
    }

    _getSprite(texture) {
        let sprite;
        if (this.spritePool.length > 0) {
            sprite = this.spritePool.pop();
            sprite.texture = texture;
            sprite.visible = true;
        } else {
            sprite = new PIXI.Sprite(texture);
            sprite.anchor.set(0.5);
            // 최초 생성 시 한 번만 컨테이너에 추가 (이후 visible만 토글하여 씬그래프 변이 제거)
            this.container.addChild(sprite);
        }
        return sprite;
    }

    spawn(x, y, dx, dy, radius, color, type = '') {
        if (this.count >= this.MAX_BULLETS) {
            // Pool overflow safety: ignore or expand (ignore is safer for perf)
            return;
        }

        const i = this.count;
        this.count++;

        // 1. Data Write (Sequential Access)
        this.x[i] = x;
        this.y[i] = y;
        this.dx[i] = dx;
        this.dy[i] = dy;
        this.radius[i] = radius;
        this.types[i] = type; // 타입 저장
        this.grazed[i] = 0;

        // 2. Visual Setup
        const colorHex = parseColorToNumber(color);
        const texture = this._createBulletTexture(colorHex);
        const sprite = this._getSprite(texture);

        sprite.position.set(x, y);
        const scale = radius / this.BASE_RADIUS;
        sprite.scale.set(scale);

        this.sprites[i] = sprite; // Store reference
    }

    update(dt, player, onHit, timeScale = 1.0) {
        const playerRadius = CONFIG.playerSize / 2;
        const canvasW = CONFIG.canvasWidth + 100;
        const canvasH = CONFIG.canvasHeight + 100;
        const bulletTestMode = CONFIG.bulletTestMode;

        // [Algorithmic Optimization] Data-Oriented Loop
        // Iterate only active count. No "active" flag checks.
        // Forward iteration is fine because we use Swap-Remove which handles indices carefully.
        // NOTE: When removing, we swap with end, so we must decrement i to re-check the swapped element.

        for (let i = 0; i < this.count; i++) {
            // 1. Physics Update
            this.x[i] += this.dx[i] * timeScale;
            this.y[i] += this.dy[i] * timeScale;

            const bx = this.x[i];
            const by = this.y[i];

            // 2. Sprite Sync
            const sprite = this.sprites[i];
            // Direct property access is faster than function call
            sprite.x = bx;
            sprite.y = by;

            if (this.types[i] === 'blink') {
                sprite.visible = (Date.now() % 400 >= 200);
            }

            // 3. Collision Logic
            if (player && onHit && !bulletTestMode) {
                const pdx = player.x - bx;
                const pdy = player.y - by;
                // Pre-check basic bounding box (branch prediction optimization) before square root/mul
                if (Math.abs(pdx) < 64 && Math.abs(pdy) < 64) {
                    const distSq = pdx * pdx + pdy * pdy;
                    const rSum = playerRadius + this.radius[i];
                    if (distSq < rSum * rSum) {
                        if (!player.isInvincible) {
                            this._removeBullet(i);
                            onHit();
                            i--; // Re-check this index (it now holds the swapped bullet)
                            continue;
                        }
                    } else if (!this.grazed[i]) {
                        // 충돌 반경 +30 이내를 아슬아슬하게 피하면 graze로 1회만 카운트
                        const grazeRadius = rSum + 30;
                        if (distSq < grazeRadius * grazeRadius) {
                            this.grazed[i] = 1;
                            this.grazeCount++;
                        }
                    }
                }
            }

            // 4. Boundary Check
            if (bx < -100 || bx > canvasW || by < -100 || by > canvasH) {
                this._removeBullet(i);
                i--; // Re-check
                continue;
            }
        }

        // Logging (Sampled)
        // this._frameCount++;
        // if (this._frameCount >= 600) { this._frameCount = 0; }
    }

    _removeBullet(index) {
        const lastIndex = this.count - 1;
        const spriteToRemove = this.sprites[index];

        // 1. Cleanup Sprite (가시성만 끄고 풀에 보관, 씬그래프 자식 유지)
        if (spriteToRemove) {
            spriteToRemove.visible = false;
            this.spritePool.push(spriteToRemove);
        }

        // 2. Data Swap (Move last element to current hole)
        if (index < lastIndex) {
            this.x[index] = this.x[lastIndex];
            this.y[index] = this.y[lastIndex];
            this.dx[index] = this.dx[lastIndex];
            this.dy[index] = this.dy[lastIndex];
            this.radius[index] = this.radius[lastIndex];
            this.sprites[index] = this.sprites[lastIndex];
            this.types[index] = this.types[lastIndex]; // 타입도 스왑
            this.grazed[index] = this.grazed[lastIndex];
        }

        // 3. Clear Last Slot (to avoid holding references)
        this.sprites[lastIndex] = null;
        this.count--;
    }

    // [Remv] Manual color parsing replaced by PIXI.Color

    draw(ctx) {} // Pixi handles rendering

    destroy() {
        this.spritePool.forEach((s) => s.destroy());
        this.spritePool = [];
        this.reset();
        this.container.destroy({ children: true });
        for (const t of this.textures.values()) t.destroy(true);
        this.textures.clear();

        // TypedArrays are GC'd automatically
        this.x = null;
    }
}

import * as PIXI from 'pixi.js';
import CONFIG from '../../config/Config.js';
import ObjectPool from '../../utils/ObjectPool.js';
import { delay } from '../../utils/AsyncUtils.js';

/**
 * Pixi.js 기반 이펙트(파티클) 매니저
 * EffectManager.js의 WebGL 버전
 */
export default class PixiEffectManager {
    constructor(pixiApp) {
        this.app = pixiApp;
        this.container = new PIXI.Container();
        this.container.label = 'EffectContainer';
        this.app.stage.addChild(this.container);

        this.particles = [];
        this.pool = []; // 비활성 스프라이트 저장소

        // 충격파용 배열 및 컨테이너
        this.shockwaves = [];
        this.shockwavePool = [];
        this.specialContainer = new PIXI.Container();
        this.specialContainer.label = 'SpecialEffectContainer';
        this.app.stage.addChildAt(
            this.specialContainer,
            this.app.stage.getChildIndex(this.container)
        );

        // 화면 플래시용 오버레이
        this.flashOverlay = new PIXI.Graphics();
        this.flashOverlay.rect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
        this.flashOverlay.fill(0xffffff);
        this.flashOverlay.alpha = 0;
        this.flashOverlay.visible = false;
        this.app.stage.addChild(this.flashOverlay);

        // 텍스처 캐시
        this.textures = new Map();

        // 카메라 참조 (Game Loop에서 주입됨)
        this.camera = null;

        this.BASE_RADIUS = 10;
    }

    /**
     * 색상별 텍스처 생성 및 캐싱
     */
    getTexture(color) {
        let hexColor = 0xffffff;
        if (typeof color === 'string' && color.startsWith('#')) {
            hexColor = parseInt(color.substring(1), 16);
        } else if (typeof color === 'number') {
            hexColor = color;
        }

        const key = color;
        if (this.textures.has(key)) {
            return this.textures.get(key);
        }

        const graphics = new PIXI.Graphics();
        graphics.circle(0, 0, this.BASE_RADIUS);
        graphics.fill(0xffffff);

        const texture = this.app.renderer.generateTexture(graphics);
        this.textures.set(key, texture);
        graphics.destroy();

        return texture;
    }

    /**
     * 파티클 생성 (풀링)
     */
    spawn(x, y, color, size, vx, vy, life, shrink, decay, friction, target = null, isGlow = false) {
        let sprite = this.pool.pop();
        if (!sprite) {
            sprite = new PIXI.Sprite();
            sprite.anchor.set(0.5);
            this.container.addChild(sprite);
        } else {
            sprite.visible = true;
        }

        sprite.blendMode = isGlow ? 'add' : 'normal';

        if (!this.commonTexture) {
            this.commonTexture = this.getTexture('#FFFFFF');
        }
        sprite.texture = this.commonTexture;

        let tint = 0xffffff;
        if (typeof color === 'string' && color.startsWith('#')) {
            tint = parseInt(color.substring(1), 16);
        }
        sprite.targetTint = tint;
        sprite.tint = isGlow ? 0xffffff : tint;

        sprite.x = x;
        sprite.y = y;
        sprite.vx = vx;
        sprite.vy = vy;
        sprite.life = life;
        sprite.initialLife = life;
        sprite.shrink = shrink !== undefined ? shrink : 0.95;
        sprite.decay = decay !== undefined && decay !== null ? decay : Math.random() * 0.03 + 0.01;
        sprite.friction = friction !== undefined ? friction : 1.0;
        sprite.target = target;
        sprite.isGlow = isGlow;
        sprite.isShockwave = false;

        sprite.baseScale = size / this.BASE_RADIUS;
        sprite.scale.set(sprite.baseScale);

        this.particles.push(sprite);
    }

    update(timeScale = 1.0) {
        // 1. 파티클 업데이트
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];

            p.vx *= p.friction;
            p.vy *= p.friction;

            p.x += p.vx * timeScale;
            p.y += p.vy * timeScale;

            p.life -= p.decay * timeScale;

            if (p.isShockwave) {
                p.scale.x += 0.3 * timeScale;
                p.scale.y = p.scale.x;
            } else if (p.shrink !== 1.0) {
                const currentScale = p.scale.x;
                const newScale = currentScale * Math.pow(p.shrink, timeScale);
                p.scale.set(newScale);
            }

            // 색상 보간 (흰색 -> 타겟 색상)
            if (p.isGlow && p.life > 0.4) {
                const ratio = Math.max(0, (p.life - 0.4) / 0.6); // 1.0(시작) -> 0.0(끝)
                p.tint = this._lerpColor(p.targetTint, 0xffffff, ratio);
            }

            p.alpha = Math.max(0, Math.min(1, p.life));

            if (p.life <= 0 || p.scale.x < 0.01) {
                this.remove(i);
            }
        }

        // 2. 충격파 업데이트 (그래픽스 기반)
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const sw = this.shockwaves[i];
            sw.life -= 0.04 * timeScale; // 0.06 -> 0.04 (더 천천히 사라짐)
            const progress = 1 - sw.life;
            sw.scale.set(sw.baseScale * (1 + progress * 8));
            sw.alpha = Math.pow(sw.life, 1.5);

            if (sw.life <= 0) {
                sw.visible = false;
                this.shockwavePool.push(sw);
                this.shockwaves.splice(i, 1);
            }
        }

        // 3. 플래시 업데이트
        if (this.flashOverlay.visible) {
            this.flashOverlay.alpha -= 0.05 * timeScale; // 0.08 -> 0.05 (더 천천히 사라짐)
            if (this.flashOverlay.alpha <= 0) {
                this.flashOverlay.visible = false;
            }
        }
    }

    remove(index) {
        const p = this.particles[index];
        p.visible = false;
        this.pool.push(p);
        this.particles.splice(index, 1);
    }

    reset() {
        for (let p of this.particles) {
            p.visible = false;
            this.pool.push(p);
        }
        this.particles = [];

        for (let sw of this.shockwaves) {
            sw.visible = false;
            this.shockwavePool.push(sw);
        }
        this.shockwaves = [];
        this.flashOverlay.visible = false;
    }

    async createExplosion(x, y, color, count = CONFIG.effects.explosionCount, duration = 0.8) {
        // 충격파 및 플래시
        this.createShockwave(x, y, color);
        this.createFlash(0.5);

        const fps = 60;
        const frames = duration * fps;
        const decay = 1.0 / frames;
        const TWO_PI = Math.PI * 2;

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const speed = Math.random() * 16 + 8;
            const friction = 0.9 + Math.random() * 0.06;
            const size = Math.random() * 8 + 4;

            this.spawn(
                x,
                y,
                color,
                size,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                1.0,
                0.94,
                decay,
                friction,
                null,
                true // Glow(ADD) 적용
            );
        }

        this.shakeScreen();
        await delay(duration * 1000);
    }

    async createImplosion(x, y, color, count = 40, duration = 0.8) {
        const fps = 60;
        const frames = duration * fps;
        const decay = 1.0 / frames;
        const TWO_PI = Math.PI * 2;

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const distance = Math.random() * 200 + 400;
            const startX = x + Math.cos(angle) * distance;
            const startY = y + Math.sin(angle) * distance;
            const velX = (x - startX) / frames;
            const velY = (y - startY) / frames;

            this.spawn(
                startX,
                startY,
                color,
                Math.random() * 3 + 2,
                velX,
                velY,
                1.0,
                1.0,
                decay,
                1.0,
                null,
                true
            );
        }
        await delay(duration * 1000);
    }

    createPop(x, y, pvx = 0, pvy = 0, color = CONFIG.colors.primary) {
        const count = 2;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * 20;
            const speed = Math.random() * 2 + 1;

            this.spawn(
                x + Math.cos(angle) * dist,
                y + Math.sin(angle) * dist,
                color,
                Math.random() * 3 + 1,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                0.8,
                0.85,
                0.03 + Math.random() * 0.02,
                0.95
            );
        }
    }

    setCamera(camera) {
        this.camera = camera;
    }

    async shakeScreen() {
        if (this.camera) {
            this.camera.shake(12, 0.4);
        }
    }

    createShockwave(x, y, color) {
        let sw = this.shockwavePool.pop();
        if (!sw) {
            sw = new PIXI.Graphics();
            this.specialContainer.addChild(sw);
        } else {
            sw.visible = true;
        }

        let tint = 0x00f2ff;
        if (typeof color === 'string' && color.startsWith('#')) {
            tint = parseInt(color.substring(1), 16);
        }

        sw.clear();
        sw.circle(0, 0, 40);
        sw.stroke({ width: 8, color: 0xffffff, alpha: 0.8 });
        sw.stroke({ width: 20, color: tint, alpha: 0.4 });

        sw.x = x;
        sw.y = y;
        sw.baseScale = 0.5;
        sw.scale.set(0.5);
        sw.life = 1.0;
        sw.alpha = 1.0;
        sw.blendMode = 'add';

        this.shockwaves.push(sw);
    }

    createFlash(intensity = 0.5) {
        this.flashOverlay.visible = true;
        this.flashOverlay.alpha = intensity;
    }

    _lerpColor(start, end, amount) {
        const sr = (start >> 16) & 0xff;
        const sg = (start >> 8) & 0xff;
        const sb = start & 0xff;
        const er = (end >> 16) & 0xff;
        const eg = (end >> 8) & 0xff;
        const eb = end & 0xff;

        const r = Math.round(sr + (er - sr) * amount);
        const g = Math.round(sg + (eg - sg) * amount);
        const b = Math.round(sb + (eb - sb) * amount);

        return (r << 16) | (g << 8) | b;
    }

    draw(ctx) {}
}

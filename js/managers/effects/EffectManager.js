import ObjectPool from '../../utils/ObjectPool.js';
import Particle from '../../entities/Particle.js';
import CONFIG from '../../config/Config.js';
import { delay } from '../../utils/AsyncUtils.js';
import { BaseManager } from '../../core/BaseManager.js';

/**
 * 이펙트 관리 클래스
 * 파티클 효과와 화면 흔들림 등을 관리합니다.
 */

export default class EffectManager extends BaseManager {
    constructor(textureAtlasManager, camera = null) {
        super('EffectManager');
        this.atlas = textureAtlasManager;
        this.camera = camera;

        this.particlePool = new ObjectPool(
            () => new Particle(0, 0, '', 0, 0, 0, 0),
            (
                p,
                x,
                y,
                color,
                size,
                vx,
                vy,
                life,
                shrink,
                decay,
                friction,
                target = null,
                attraction = 0
            ) => {
                p.x = x;
                p.y = y;
                p.color = color;
                p.size = size;
                p.vx = vx;
                p.vy = vy;
                p.life = life;
                p.decay =
                    decay !== undefined && decay !== null ? decay : Math.random() * 0.03 + 0.01;
                p.shrink = shrink !== undefined ? shrink : 0.95;
                p.friction = friction !== undefined ? friction : 1.0;
                p.target = target;
                p.attraction = attraction;
                p.noFade = false; // 추가
            },
            100
        );

        this.particles = [];
        this.shockwaves = [];
        // [Optimization] Shockwave Pooling
        this.shockwavePool = new ObjectPool(
            () => ({
                x: 0,
                y: 0,
                color: '',
                life: 0,
                size: 0,
                baseSize: 0,
                isInverse: false,
                decay: 0,
                expandSpeed: 0
            }),
            (sw, x, y, color, life, size, baseSize, isInverse, decay, expandSpeed) => {
                sw.x = x;
                sw.y = y;
                sw.color = color;
                sw.life = life;
                sw.size = size;
                sw.baseSize = baseSize; // For inverse
                sw.isInverse = isInverse;
                sw.decay = decay;
                sw.expandSpeed = expandSpeed || 15;
            },
            20 // Initial size
        );

        this.flashAlpha = 0;
        this.flashDecay = 0.05;

        this._definedSprites = new Set();
        this.BASE_PARTICLE_RADIUS = 10;
    }

    reset() {
        for (let i = 0; i < this.particles.length; i++) {
            this.particlePool.release(this.particles[i]);
        }
        this.particles = [];

        // Release shockwaves
        for (let i = 0; i < this.shockwaves.length; i++) {
            this.shockwavePool.release(this.shockwaves[i]);
        }
        this.shockwaves = [];

        this.flashAlpha = 0;
    }

    update(timeScale = 1.0) {
        // 1. 파티클 업데이트
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];

            p.update(timeScale);
            // [수정] noFade일 경우 알파 고정 (Particle 클래스 수정 대신 여기서 덮어씌움)
            if (p.noFade) {
                p.life = Math.max(0.1, p.life); // 생존하되 투명도는 명시적으로 draw에서 처리
            }

            if ((!p.noFade && p.life <= 0) || p.size < 0.1) {
                this.particlePool.release(p);
                this.particles.splice(i, 1);
            }
        }

        // 2. 충격파 업데이트
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const sw = this.shockwaves[i];
            sw.life -= sw.decay * timeScale;
            if (sw.isInverse) {
                sw.size = sw.baseSize * sw.life;
            } else {
                sw.size += (sw.expandSpeed || 15) * timeScale;
            }

            if (sw.life <= 0) {
                this.shockwavePool.release(sw);
                this.shockwaves.splice(i, 1);
            }
        }

        // 3. 플래시 업데이트
        if (this.flashAlpha > 0) {
            this.flashAlpha -= this.flashDecay * timeScale;
        }
    }

    _defineParticleSprite(color) {
        const r = this.BASE_PARTICLE_RADIUS;
        const size = r * 2 + 4;
        const spriteName = `particle_${color}`;

        this.atlas.defineSprite(spriteName, size, size, (ctx, cx, cy) => {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
        });

        this._definedSprites.add(color);
    }

    draw(ctx) {
        // 1. 충격파 그리기
        for (const sw of this.shockwaves) {
            ctx.save();
            ctx.globalAlpha = Math.pow(sw.life, sw.isInverse ? 1.0 : 1.5);

            if (sw.isInverse) {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 3;
                ctx.shadowBlur = 10;
                ctx.shadowColor = '#ffffff';
                ctx.beginPath();
                ctx.arc(sw.x, sw.y, sw.size, 0, Math.PI * 2);
                ctx.stroke();
            } else {
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 4;
                ctx.shadowBlur = 15;
                ctx.shadowColor = '#ffffff';
                ctx.beginPath();
                ctx.arc(sw.x, sw.y, sw.size, 0, Math.PI * 2);
                ctx.stroke();

                ctx.strokeStyle = sw.color;
                ctx.lineWidth = 15;
                ctx.shadowBlur = 20;
                ctx.shadowColor = sw.color;
                ctx.globalAlpha *= 0.4;
                ctx.beginPath();
                ctx.arc(sw.x, sw.y, sw.size, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }

        // 2. 파티클 그리기
        const len = this.particles.length;
        for (let i = 0; i < len; i++) {
            const p = this.particles[i];
            const color = p.color;

            if (!this._definedSprites.has(color)) {
                this._defineParticleSprite(color);
            }

            const spriteName = `particle_${color}`;
            const scale = p.size / this.BASE_PARTICLE_RADIUS;

            // [수정] noFade일 경우 알파 1.0 유지
            ctx.globalAlpha = p.noFade ? 1.0 : Math.max(0, Math.min(1, p.life));
            this.atlas.drawSprite(ctx, spriteName, p.x, p.y, scale);
        }

        // 3. 플래시 그리기
        if (this.flashAlpha > 0) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.fillStyle = `rgba(255, 255, 255, ${this.flashAlpha})`;
            ctx.fillRect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
            ctx.restore();
        }

        ctx.globalAlpha = 1.0;
    }

    async createExplosion(x, y, color, count = CONFIG.effects.explosionCount, duration = 0.8) {
        const fps = 60;
        const frames = duration * fps;
        const decay = 1.0 / frames;

        const sw = this.shockwavePool.get(
            x,
            y,
            color,
            1.0, // life
            20, // size
            0, // baseSize (not used)
            false, // isInverse
            decay * 2,
            undefined // expandSpeed (default)
        );
        this.shockwaves.push(sw);
        this.flashAlpha = 0.5;
        this.flashDecay = decay;

        const TWO_PI = Math.PI * 2;

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const speed = Math.random() * 15 + 8;
            const friction = 0.9 + Math.random() * 0.05;
            const p = this.particlePool.get(
                x,
                y,
                color,
                Math.random() * 8 + 4,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                1.0,
                0.94,
                decay,
                friction
            );
            this.particles.push(p);
        }

        this.shakeScreen();
        await delay(duration * 1000);
    }

    async createImplosion(x, y, color, count = 40, duration = 0.8) {
        const fps = 60;
        const frames = duration * fps;
        const decay = 1.0 / frames;

        // 1. 역충격파 (시간 절반 단축)
        const sw = this.shockwavePool.get(
            x,
            y,
            color,
            1.0,
            400, // size initial (plays role of baseSize for inverse? logic in update: size = baseSize * life)
            400, // baseSize
            true, // isInverse
            decay * 2,
            undefined
        );
        this.shockwaves.push(sw);

        const TWO_PI = Math.PI * 2;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const distance = Math.random() * 200 + 400;
            const startX = x + Math.cos(angle) * distance;
            const startY = y + Math.sin(angle) * distance;

            const spiralOffset = (Math.random() - 0.5) * 1.5;
            const velX = (x - startX) / frames;
            const velY = (y - startY) / frames;

            const p = this.particlePool.get(
                startX,
                startY,
                color,
                Math.random() * 4 + 2,
                velX + Math.cos(angle + Math.PI / 2) * spiralOffset * 5,
                velY + Math.sin(angle + Math.PI / 2) * spiralOffset * 5,
                1.0,
                1.0,
                decay,
                1.0
            );
            p.noFade = true; // [수정] 투명해지지 않음
            this.particles.push(p);
        }

        await delay(duration * 1000);

        // 2. 피날레
        this.flashAlpha = 0.3;
        this.flashDecay = 0.08;

        const finaleSw = this.shockwavePool.get(
            x,
            y,
            '#FFFFFF',
            1.0,
            10,
            0,
            false,
            0.1, // decay
            undefined
        );
        this.shockwaves.push(finaleSw);
    }

    createPop(x, y, pvx = 0, pvy = 0, color = CONFIG.colors.primary) {
        const count = 2;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = Math.random() * 20;
            const speed = Math.random() * 2 + 1;

            const p = this.particlePool.get(
                x + Math.cos(angle) * dist,
                y + Math.sin(angle) * dist,
                color,
                Math.random() * 3 + 1,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                0.8
            );
            p.decay = 0.03 + Math.random() * 0.02;
            p.shrink = 0.85;
            this.particles.push(p);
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
}

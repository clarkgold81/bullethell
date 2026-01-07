import ObjectPool from '../../utils/ObjectPool.js';
import Particle from '../../entities/Particle.js';
import CONFIG from '../../config/Config.js';
import { delay } from '../../utils/AsyncUtils.js';

/**
 * 이펙트 관리 클래스
 * 파티클 효과와 화면 흔들림 등을 관리합니다.
 */

export default class EffectManager {
    constructor(textureAtlasManager) {
        this.atlas = textureAtlasManager;

        // Particle Pool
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
            },
            100
        );

        this.particles = [];
        this.screenShakeTimer = null;

        // 메모리 최적화: 그룹 객체 재사용
        this._colorGroups = {};
        this._colorKeys = [];

        // 스프라이트 정의 캐싱
        this._definedSprites = new Set();
        this.BASE_PARTICLE_RADIUS = 10;
    }

    reset() {
        // 최적화: forEach → for 루프
        for (let i = 0; i < this.particles.length; i++) {
            this.particlePool.release(this.particles[i]);
        }
        this.particles = [];
    }

    update(timeScale = 1.0) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.update(timeScale);
            if (p.life <= 0 || p.size < 0.1) {
                this.particlePool.release(p);
                this.particles.splice(i, 1);
            }
        }
    }

    _defineParticleSprite(color) {
        const r = this.BASE_PARTICLE_RADIUS;
        // 여유분을 둔 캔버스 크기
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
        const len = this.particles.length;
        if (len === 0) return;

        // 메모리 최적화: 그룹 객체 재사용
        const groups = this._colorGroups;
        const colorKeys = this._colorKeys;

        // 기존 그룹 초기화
        for (let i = 0; i < colorKeys.length; i++) {
            if (groups[colorKeys[i]]) groups[colorKeys[i]].length = 0;
        }

        // Group by color to minimize atlas switching or logical batching
        for (let i = 0; i < len; i++) {
            const p = this.particles[i];
            if (!groups[p.color]) {
                groups[p.color] = [];
                colorKeys.push(p.color);
            }
            groups[p.color].push(p);
        }

        for (let c = 0; c < colorKeys.length; c++) {
            const color = colorKeys[c];
            const list = groups[color];
            const listLen = list.length;
            if (listLen === 0) continue;

            // Lazy Define
            if (!this._definedSprites.has(color)) {
                this._defineParticleSprite(color);
            }

            const spriteName = `particle_${color}`;

            // Draw Batch
            for (let j = 0; j < listLen; j++) {
                const p = list[j];

                // Set Alpha per particle
                ctx.globalAlpha = Math.max(0, Math.min(1, p.life));

                // Scale calculations: p.size is radius in Particle logic
                const scale = p.size / this.BASE_PARTICLE_RADIUS;

                this.atlas.drawSprite(ctx, spriteName, p.x, p.y, scale);
            }
        }

        ctx.globalAlpha = 1.0;
    }

    async createExplosion(x, y, color, count = CONFIG.effects.explosionCount, duration = null) {
        let decay = null;
        let shrink = 0.95;

        if (duration) {
            const fps = 60;
            const frames = duration * fps;
            decay = 1.0 / frames;
            shrink = Math.pow(0.05, 1 / frames);
        }

        const TWO_PI = Math.PI * 2;
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const speed = Math.random() * 12 + 6; // 속도감 있는 폭발
            const friction = 0.94 + Math.random() * 0.03; // 감속 효과
            const size = Math.random() * 6 + 3;

            const p = this.particlePool.get(
                x,
                y,
                color,
                size,
                Math.cos(angle) * speed,
                Math.sin(angle) * speed,
                1.0,
                shrink,
                decay,
                friction
            );
            this.particles.push(p);
        }

        if (duration) {
            await delay(duration * 1000);
        }
    }

    async createImplosion(x, y, color, count = 40, duration = 0.8) {
        const fps = 60;
        const frames = duration * fps;
        const decay = 1.0 / frames;

        const TWO_PI = Math.PI * 2;
        // 가장 단순한 방식: 외부 랜덤 지점에서 플레이어 위치(x,y)로 직선 모임
        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const distance = Math.random() * 200 + 400; // 400~600px 밖

            const startX = x + Math.cos(angle) * distance;
            const startY = y + Math.sin(angle) * distance;

            // 목적지까지 frames 내에 등속도로 도달
            const velX = (x - startX) / frames;
            const velY = (y - startY) / frames;

            const p = this.particlePool.get(
                startX,
                startY,
                color,
                Math.random() * 3 + 2, // 2~5px 고정된 크기 범위
                velX,
                velY,
                1.0,
                1.0, // 크기 변화 없음
                decay,
                1.0 // 마찰력 없음 (단순 등속)
            );
            this.particles.push(p);
        }

        await delay(duration * 1000);
    }

    createTrail(x, y, color = CONFIG.effects.trail.color) {
        const p = this.particlePool.get(
            x,
            y,
            color,
            Math.random() * 3 + 1,
            (Math.random() - 0.5) * 0.5,
            2,
            0.5
        );
        this.particles.push(p);
    }

    async shakeScreen(elementId = 'game-content') {
        const container = document.getElementById(elementId);
        if (!container) return;

        const intensity = CONFIG.effects.shake.intensity;
        const step = CONFIG.effects.shake.stepDuration;

        container.style.transform = `translate(${intensity}px, ${intensity}px)`;
        await delay(step);
        container.style.transform = `translate(-${intensity}px, -${intensity}px)`;
        await delay(step);
        container.style.transform = `translate(${intensity}px, -${intensity}px)`;
        await delay(step);
        container.style.transform = 'translate(0, 0)';
    }
}

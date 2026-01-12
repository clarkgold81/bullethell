import * as PIXI from 'pixi.js';
import CONFIG from '../../config/Config.js';
import ObjectPool from '../../utils/ObjectPool.js';
import { delay } from '../../utils/AsyncUtils.js';
import { BaseManager } from '../../core/BaseManager.js';

/**
 * Pixi.js 기반 이펙트(파티클) 매니저
 * EffectManager.js의 WebGL 버전
 */
export default class PixiEffectManager extends BaseManager {
    constructor(pixiApp) {
        super('PixiEffectManager');
        this.app = pixiApp;
        this.container = new PIXI.Container();
        this.container.label = 'EffectContainer';

        this.particles = [];
        this.pool = []; // 비활성 스프라이트 저장소

        // 충격파용 배열 및 컨테이너
        this.shockwaves = [];
        this.shockwavePool = [];
        this.specialContainer = new PIXI.Container();
        this.specialContainer.label = 'SpecialEffectContainer';

        // [Fix] GameLayer에 추가하여 카메라 변환(줌/흔들림)을 따르도록 설정
        const gameLayer = this.app.stage.getChildByLabel('GameLayer');
        if (gameLayer) {
            gameLayer.addChild(this.container);
            gameLayer.addChild(this.specialContainer);
        } else {
            this.app.stage.addChild(this.container);
            this.app.stage.addChild(this.specialContainer);
        }

        // 공용 블러 필터
        this.shockwaveBlur = new PIXI.BlurFilter({ strength: 8 });

        // 화면 플래시용 오버레이
        this.flashOverlay = new PIXI.Graphics();
        this.flashOverlay.rect(0, 0, CONFIG.canvasWidth, CONFIG.canvasHeight);
        this.flashOverlay.fill(0xffffff);
        this.flashOverlay.alpha = 0;
        this.flashOverlay.visible = false;
        this.app.stage.addChild(this.flashOverlay);

        // 텍스처 캐시
        this.textures = new Map();
        // [Optimization] Color Parse Cache
        this.colorCache = {};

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
     * [Optimization] Zero-allocation: target object removed, flattened to targetX, targetY
     */
    spawn(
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
        targetX = 0,
        targetY = 0,
        isGlow = false,
        isImplosion = false
    ) {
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
        if (typeof color === 'number') {
            tint = color;
        } else if (this.colorCache[color] !== undefined) {
            tint = this.colorCache[color];
        } else if (typeof color === 'string' && color.startsWith('#')) {
            tint = parseInt(color.substring(1), 16);
            this.colorCache[color] = tint;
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

        // Flattened target
        sprite.targetX = targetX;
        sprite.targetY = targetY;

        sprite.isGlow = isGlow;
        sprite.isShockwave = false;
        sprite.isImplosion = isImplosion;
        sprite.noFade = false; // 추가: 투명해지지 않게 함

        sprite.baseScale = size / this.BASE_RADIUS;
        sprite.scale.set(sprite.baseScale);

        this.particles.push(sprite);
    }

    update(timeScale = 1.0) {
        // [Opt] Loop 밖으로 상수 계산 이동
        const swirlSpeed = 0.12 * timeScale;
        const moveSpeed = Math.pow(0.96, timeScale);

        // 1. 파티클 업데이트
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];

            p.life -= p.decay * timeScale;

            if (p.isImplosion) {
                // Implosion 전용 소용돌이 이동 (개별 타겟 지점으로)
                // [Optimization] Use flattened properties
                const dx = p.x - p.targetX;
                const dy = p.y - p.targetY;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const angle = Math.atan2(dy, dx);

                const newAngle = angle - swirlSpeed;
                // 타겟 지점(플레이어 원 내부 중 하나)에 거의 도달할 때까지 수축
                const newDist = Math.max(2, dist * moveSpeed);

                p.x = p.targetX + Math.cos(newAngle) * newDist;
                p.y = p.targetY + Math.sin(newAngle) * newDist;

                // 색상 보간 (흰색 -> 노란색)
                const progress = Math.min(1, 1 - p.life);
                p.tint = this._lerpColor(0xffffff, 0xffff00, progress);
            } else {
                p.vx *= p.friction;
                p.vy *= p.friction;

                p.x += p.vx * timeScale;
                p.y += p.vy * timeScale;

                if (p.isShockwave) {
                    p.scale.x += 0.3 * timeScale;
                    p.scale.y = p.scale.x;
                } else if (p.shrink !== 1.0) {
                    const currentScale = p.scale.x;
                    const newScale = currentScale * Math.pow(p.shrink, timeScale);
                    p.scale.set(newScale);
                }

                // 색상 보간 (흰색 -> 타겟 색상) - 일반 폭발용
                if (p.isGlow && p.life > 0.4 && !p.noFade) {
                    const ratio = Math.max(0, (p.life - 0.4) / 0.6); // 1.0(시작) -> 0.0(끝)
                    p.tint = this._lerpColor(p.targetTint, 0xffffff, ratio);
                }
            }

            // [수정] noFade일 경우 투명해지지 않음
            if (p.noFade) {
                p.alpha = 1.0;
            } else {
                p.alpha = Math.max(0, Math.min(1, p.life));
            }

            if (p.life <= 0 || (p.scale.x < 0.01 && !p.isImplosion)) {
                this.remove(i);
            }
        }

        // 2. 충격파 업데이트 (그래픽스 기반)
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const sw = this.shockwaves[i];
            sw.life -= sw.decay * timeScale;
            const progress = 1 - sw.life;

            if (sw.isInverse) {
                // 중심으로 수축
                sw.scale.set(sw.baseScale * (1 - progress));
            } else {
                // 바깥으로 팽창
                sw.scale.set(sw.baseScale * (1 + progress * 8));
            }
            sw.alpha = Math.pow(sw.life, sw.isInverse ? 1.0 : 1.5);

            if (sw.life <= 0) {
                sw.visible = false;
                this.shockwavePool.push(sw);
                this.shockwaves.splice(i, 1);
            }
        }

        // 3. 플래시 업데이트
        if (this.flashOverlay.visible) {
            this.flashOverlay.alpha -= this.flashDecay * timeScale;
            if (this.flashOverlay.alpha <= 0) {
                this.flashOverlay.visible = false;
            }
        }
    }

    remove(index) {
        const p = this.particles[index];
        if (!p) return;
        p.visible = false;
        this.pool.push(p);

        // Swap & Pop (O(1))
        const lastIndex = this.particles.length - 1;
        if (index < lastIndex) {
            this.particles[index] = this.particles[lastIndex];
        }
        this.particles.pop();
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

    damage(index) {
        // ... (not used?)
    }

    createExplosion(x, y, color, count = CONFIG.effects.explosionCount, duration = 2.0) {
        const fps = 60;
        const frames = duration * fps;
        const decay = 1.0 / frames;

        // 충격파 시간을 전체 이펙트의 1/4로 단축 (빠르게 팍 퍼지고 사라짐)
        this.createShockwave(x, y, color, false, decay * 4);
        this.createFlash(0.5, decay);

        const TWO_PI = Math.PI * 2;

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const speed = Math.random() * 16 + 8;
            const friction = 0.92 + Math.random() * 0.06; // 마찰력 소폭 감소 (더 멀리 이동)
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
                0,
                0, // No target
                true // Glow(ADD) 적용
            );
        }

        this.shakeScreen();
        // await delay(duration * 1000); // Removed async wait in call (fire and forget generally)
        delay(duration * 1000);
    }

    async createImplosion(x, y, color, count = 120, duration = 3.0) {
        const fps = 60;
        const frames = duration * fps;
        const decay = 1.0 / frames;
        const TWO_PI = Math.PI * 2;
        const playerRadius = CONFIG.playerSize || 20;

        // 충격파 제거

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * TWO_PI;
            const distance = Math.random() * 200 + 400;

            const startX = x + Math.cos(angle) * distance;
            const startY = y + Math.sin(angle) * distance;

            // 플레이어 원 내부의 랜덤한 지점을 개별 타겟으로 설정
            const targetAngle = Math.random() * TWO_PI;
            const targetDist = Math.random() * playerRadius;
            const targetX = x + Math.cos(targetAngle) * targetDist;
            const targetY = y + Math.sin(targetAngle) * targetDist;

            this.spawn(
                startX,
                startY,
                '#FFFFFF',
                Math.random() * 4 + 2,
                0,
                0,
                1.0,
                1.0,
                decay,
                1.0,
                targetX,
                targetY, // [Optimization] Pass flattened coordinates
                true, // isGlow
                true // isImplosion
            );

            // [수정] 임플로전 파티클은 투명해하지 않음
            const p = this.particles[this.particles.length - 1];
            p.noFade = true;
        }

        await delay(duration * 1000);

        // 종료 시점 마무리 플레어
        this.createFlash(0.3, 0.08); // 마무리는 빠르게 사라짐
        // 충격파 제거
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
                0.95,
                0,
                0 // No target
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

    createShockwave(x, y, color, isInverse = false, decay = 0.04) {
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

        if (isInverse) {
            sw.stroke({ width: 4, color: 0xffffff, alpha: 0.6 });
        } else {
            sw.stroke({ width: 8, color: 0xffffff, alpha: 0.8 });
            sw.stroke({ width: 20, color: tint, alpha: 0.4 });
        }

        sw.x = x;
        sw.y = y;
        sw.baseScale = isInverse ? 8.0 : 0.5;
        sw.scale.set(sw.baseScale);
        sw.life = 1.0;
        sw.alpha = 1.0;
        sw.blendMode = 'add';
        sw.isInverse = isInverse;
        sw.decay = decay;
        sw.filters = [this.shockwaveBlur];

        this.shockwaves.push(sw);
    }

    createFlash(intensity = 0.5, decay = 0.05) {
        this.flashOverlay.visible = true;
        this.flashOverlay.alpha = intensity;
        this.flashDecay = decay;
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

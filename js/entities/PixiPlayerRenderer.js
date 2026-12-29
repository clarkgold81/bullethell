import * as PIXI from 'pixi.js';
import CONFIG from '../config/Config.js';
import { parseColorToNumber } from '../utils/ColorUtils.js';
import { skinService } from '../services/SkinService.js';
import { getShipParts } from './CoreShape.js';

/**
 * Pixi.js 기반 플레이어 렌더러 (최적화 버전)
 * 플레이어의 비주얼을 WebGL로 렌더링합니다.
 * 매 프레임 다시 그리지 않고 Transform 속성만 업데이트합니다.
 */
export default class PixiPlayerRenderer {
    constructor(pixiApp) {
        this.app = pixiApp;
        this.isPixi = true;

        // 플레이어 컨테이너
        this.container = new PIXI.Container();
        this.container.label = 'PlayerContainer';

        // [수정] 전역 레이어(GameLayer)가 있으면 그곳에 추가 (카메라/필터 영향)
        const gameLayer = this.app.stage.getChildByLabel('GameLayer');
        if (gameLayer) {
            gameLayer.addChild(this.container);
        } else {
            this.app.stage.addChild(this.container);
        }

        // 그래픽 요소들
        this.trail = new PIXI.Graphics();
        this.core = new PIXI.Graphics();
        this.flame = new PIXI.Graphics();
        this.sparkles = new PIXI.Graphics();
        this.shieldRing = new PIXI.Graphics();
        this.container.addChild(this.trail);
        this.container.addChild(this.flame);
        this.container.addChild(this.core);
        this.container.addChild(this.sparkles);
        this.container.addChild(this.shieldRing);
        this.trailPoints = [];
        this.exhaustParticles = [];
        this.shieldRing.visible = false;
        this.startShieldState = 'hidden';

        // 초기 가시성 명시적 설정
        this.setVisible(true);

        // 상태 추적
        this.lastColor = null;
        this.lastPlayerSize = null;
        this.lastSkinId = null;
        this.coreRotation = 0;
    }

    /**
     * 플레이어를 그립니다 (Transform 업데이트)
     */
    draw(x, y, isInvincible, blinkAlpha, scale = 1.0, hasShield = false, heading = null, speed = 0) {
        if (!this.container.visible) this.container.visible = true;
        if (this.container.alpha !== 1) this.container.alpha = 1;

        // 1. 위치 및 스케일 업데이트
        this.container.position.set(x, y);
        this.container.scale.set(scale);

        // 주의: container.alpha를 사용하면 개별 요소가 함께 투명해지므로,
        // 개별 요소에 blinkAlpha를 적용합니다.

        const color = isInvincible ? CONFIG.colors.god : CONFIG.colors.primary;
        const colorHex = parseColorToNumber(color);
        const currentSize = CONFIG.playerSize;
        const skin = skinService.getEquippedSkin();

        // 2. 색상·크기·장착 스킨이 변경되었을 때만 다시 그리기 (Re-draw)
        if (
            this.lastColor !== colorHex ||
            this.lastPlayerSize !== currentSize ||
            this.lastSkinId !== skin.id
        ) {
            this._redrawGraphics(colorHex, currentSize, skin);
            this.lastColor = colorHex;
            this.lastPlayerSize = currentSize;
            this.lastSkinId = skin.id;
        }

        const time = performance.now() / 1000;

        // 3. 회전 및 애니메이션 업데이트 (GPU Transform)

        // 기수가 이동 방향을 향하도록 가장 짧은 쪽으로 부드럽게 회전한다.
        if (heading !== null) {
            let diff = heading - this.coreRotation;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            this.coreRotation += diff * 0.18;
        }
        this.core.rotation = this.coreRotation;
        this.flame.rotation = this.coreRotation;
        this.flame.alpha = blinkAlpha;
        this.sparkles.alpha = blinkAlpha;
        this.trail.alpha = blinkAlpha;
        this._drawFlame(skin, currentSize, time, heading !== null);
        this._drawExhaust(skin, currentSize, speed, x, y);
        this._drawTrail(skin, currentSize, x, y, heading !== null);
        this.core.alpha = blinkAlpha;


        // Shield Barrier
        if (hasShield) {
            this.shieldRing.visible = true;
            this.shieldRing.rotation = -time * 0.4;
            const shieldPulse = (Math.sin(time * 3) + 1) / 2;
            this.shieldRing.alpha = (0.75 + shieldPulse * 0.25) * blinkAlpha;
            const shieldScale = 1 + shieldPulse * 0.03;
            this.shieldRing.scale.set(shieldScale);
        } else {
            this.shieldRing.visible = false;
        }
    }

    /**
     * 그래픽 요소를 다시 그립니다.
     */
    _redrawGraphics(colorHex, size, skin) {
        // Core (탑뷰 비행기: 글로우 → 주날개 → 꼬리날개 → 동체)
        const shipRadius = size * 0.85 * 1.3;
        const hullColor = parseColorToNumber(skin.color);
        const accentColor = parseColorToNumber(skin.accent);
        const parts = getShipParts(skin.shape, shipRadius);
        const glowParts = getShipParts(skin.shape, shipRadius * 1.14);
        this.core.clear();
        // 바깥 글로우: tier가 높을수록 진해지고, 육각 쉽은 한 겹 더 겹친다.
        const glowAlpha = [0, 0.12, 0.2, 0.3][skin.tier] ?? 0.18;
        if (glowAlpha > 0) {
            for (const part of [...glowParts.wings, ...glowParts.tails, glowParts.fuselage]) {
                this.core.poly(part);
                this.core.fill({ color: accentColor, alpha: glowAlpha });
            }
        }
        if (skin.tier >= 3) {
            const outerGlow = getShipParts(skin.shape, shipRadius * 1.32);
            for (const part of [...outerGlow.wings, ...outerGlow.tails, outerGlow.fuselage]) {
                this.core.poly(part);
                this.core.fill({ color: accentColor, alpha: 0.12 });
            }
        }
        for (const part of [...parts.canards, ...parts.wings, ...parts.tails]) {
            this.core.poly(part);
            this.core.fill(accentColor);
            this.core.stroke({ width: 1, color: 0xffffff, alpha: 0.6 });
        }
        for (const stripe of parts.stripes) {
            this.core.moveTo(stripe[0], stripe[1]);
            this.core.lineTo(stripe[2], stripe[3]);
            this.core.stroke({ width: 1.5, color: 0xffffff, alpha: 0.55 });
        }
        this.core.poly(parts.fuselage);
        this.core.fill(hullColor);
        this.core.stroke({ width: 1.5, color: 0xffffff, alpha: 0.95 });
        // 동체 중심선
        this.core.moveTo(0, -shipRadius * 0.05);
        this.core.lineTo(0, shipRadius * 0.8);
        this.core.stroke({ width: 1.5, color: accentColor, alpha: 0.7 });


        // 4. Shield Barrier Ring (Pure White Sci-Fi Energy Dome)
        this.shieldRing.clear();
        const shieldRadius = size * 1.55;

        // Outer glow rim
        this.shieldRing.circle(0, 0, shieldRadius);
        this.shieldRing.stroke({ width: 2.5, color: 0xffffff, alpha: 0.95 });

        // Subtle tech arc segments (orbit accents)
        this.shieldRing.arc(0, 0, shieldRadius + 4, 0, Math.PI * 0.7);
        this.shieldRing.stroke({ width: 1.5, color: 0xffffff, alpha: 0.6 });
        this.shieldRing.arc(0, 0, shieldRadius + 4, Math.PI, Math.PI * 1.7);
        this.shieldRing.stroke({ width: 1.5, color: 0xffffff, alpha: 0.6 });

        // Translucent energy dome fill
        this.shieldRing.circle(0, 0, shieldRadius);
        this.shieldRing.fill({ color: 0xffffff, alpha: 0.14 });

    }

    /** 엔진 불꽃: 뒤쪽으로 흔들리며 뿜어져 나온다. 이동 중이면 더 길다. */
    _drawFlame(skin, size, time, moving) {
        const hullRadius = size * 0.85 * 1.3;
        const flicker = 0.75 + Math.sin(time * 32) * 0.25;
        const flameScale = [0.55, 0.75, 0.95, 1.2][skin.tier] ?? 0.85;
        const length = hullRadius * (moving ? 0.85 : 0.5) * flameScale * flicker;
        const baseY = hullRadius * 0.92;
        const accentColor = parseColorToNumber(skin.accent);
        const hullColor = parseColorToNumber(skin.color);
        this.flame.clear();
        this.flame.poly([-hullRadius * 0.16, baseY, hullRadius * 0.16, baseY, 0, baseY + length]);
        this.flame.fill({ color: accentColor, alpha: 0.55 });
        this.flame.poly([-hullRadius * 0.1, baseY, hullRadius * 0.1, baseY, 0, baseY + length * 0.68]);
        this.flame.fill({ color: hullColor, alpha: 0.85 });
        this.flame.poly([-hullRadius * 0.05, baseY, hullRadius * 0.05, baseY, 0, baseY + length * 0.4]);
        this.flame.fill({ color: 0xffffff, alpha: 0.95 });
    }

    /**
     * 엔진 배기 입자: 노즐에서 뒤쪽으로 뿜어져 나와
     * 흩어지며 작아지고 사라진다. (주변을 도는 반짝이 대체)
     */
    _drawExhaust(skin, size, speed = 0, playerX = 0, playerY = 0) {
        const hullRadius = size * 0.85 * 1.3;
        const baseY = hullRadius * 0.92;
        const accentColor = parseColorToNumber(skin.accent);
        const hullColor = parseColorToNumber(skin.color);

        // 등급이 높을수록, 비행기가 빠를수록 더 많이·세게 뿜는다
        const emitCount = ([1, 2, 3, 4][skin.tier] ?? 2) + Math.min(3, Math.floor(speed / 4));
        // 입자는 생성 시점의 월드 좌표·속도로 고정된다.
        // 비행기가 방향을 바꿔도 이미 나온 입자는 따라 돌지 않는다.
        const cos = Math.cos(this.coreRotation);
        const sin = Math.sin(this.coreRotation);
        for (let i = 0; i < emitCount; i++) {
            const localX = (Math.random() - 0.5) * hullRadius * 0.22;
            const localY = baseY + Math.random() * 3;
            const localVx = (Math.random() - 0.5) * 0.7;
            const localVy = 1.0 + speed * 0.45 + Math.random() * (0.8 + speed * 0.2);
            this.exhaustParticles.push({
                x: playerX + localX * cos - localY * sin,
                y: playerY + localX * sin + localY * cos,
                vx: localVx * cos - localVy * sin,
                vy: localVx * sin + localVy * cos,
                life: 1,
                decay: 0.02 + Math.random() * 0.025,
                radius: 2.2 + Math.random() * 2.2,
            });
        }
        if (this.exhaustParticles.length > 140) {
            this.exhaustParticles.splice(0, this.exhaustParticles.length - 140);
        }

        this.sparkles.clear();
        this.exhaustParticles = this.exhaustParticles.filter((p) => {
            p.x += p.vx;
            p.y += p.vy;
            p.vx *= 0.96;
            p.vy *= 0.97;
            p.life -= p.decay;
            if (p.life <= 0) return false;
            // 처음엔 흰색 코어, 식으면서 선체색 → 강조색으로
            const color = p.life > 0.75 ? 0xffffff : p.life > 0.4 ? hullColor : accentColor;
            this.sparkles.circle(p.x - playerX, p.y - playerY, Math.max(0.4, p.radius * p.life));
            this.sparkles.fill({ color, alpha: 0.75 * p.life });
            return true;
        });
    }

    /** 이동 궤적을 따라 남는 빛 잔상 */
    _drawTrail(skin, size, x, y, moving) {
        const now = performance.now();
        if (skin.tier === 0) {
            this.trailPoints = [];
            this.trail.clear();
            return;
        }
        if (moving) {
            this.trailPoints.push({ x, y, at: now });
        }
        this.trailPoints = this.trailPoints.filter((point) => now - point.at < 380);
        const accentColor = parseColorToNumber(skin.accent);
        this.trail.clear();
        for (const point of this.trailPoints) {
            const age = (now - point.at) / 380;
            const radius = size * 0.5 * (1 - age) + 1.5;
            this.trail.circle(point.x - x, point.y - y, radius);
            const trailAlpha = [0, 0.18, 0.32, 0.45][skin.tier] ?? 0.32;
            this.trail.fill({ color: accentColor, alpha: trailAlpha * (1 - age) });
        }
    }

    setStartShieldState(state) {
        this.startShieldState = state === 'available' ? 'available' : 'hidden';
    }

    /**
     * CSS 색상을 Pixi HEX로 변환
     */
    // [Remv] Replaced by PIXI.Color

    /**
     * 컨테이너 표시/숨김
     */
    setVisible(visible) {
        if (this.container) {
            this.container.visible = visible;
            if (visible) {
                this.container.alpha = 1;
            }
        }
    }

    /**
     * 정리
     */
    destroy() {
        this.trail.destroy();
        this.core.destroy();
        this.flame.destroy();
        this.sparkles.destroy();
        if (this.shieldRing) this.shieldRing.destroy();


        if (this.container) {
            this.container.destroy({ children: true });
            this.container = null;
        }
    }
}

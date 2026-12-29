import CONFIG from '../config/Config.js';
import { skinService } from '../services/SkinService.js';
import { getShipParts } from './CoreShape.js';

/**
 * 플레이어 렌더러
 * 플레이어의 비주얼을 담당하는 렌더링 클래스
 */
export default class PlayerRenderer {
    constructor() {
        this.isPixi = false;
        this.visible = true;
        this.coreRotation = 0;
        this.trailPoints = [];
        this.exhaustParticles = [];
    }

    /**
     * 가시성 설정 (하위 호환성)
     */
    setVisible(visible) {
        this.visible = visible;
    }

    /**
     * 플레이어를 그립니다
     *
     * @param {CanvasRenderingContext2D} ctx - 캔버스 렌더링 컨텍스트
     * @param {number} x - X 위치
     * @param {number} y - Y 위치
     * @param {boolean} isInvincible - 무적 상태 여부
     * @param {number} blinkAlpha - 깜빡임 투명도 (0-1)
     * @param {number} scale - 스케일 배율
     */
    draw(ctx, x, y, isInvincible, blinkAlpha, scale = 1.0, hasShield = false, heading = null, speed = 0) {
        if (!this.visible) return;

        ctx.save();
        ctx.globalAlpha = blinkAlpha; // Apply overall transparency
        ctx.translate(x, y);
        ctx.scale(scale, scale); // Apply Scale

        const color = isInvincible ? CONFIG.colors.god : CONFIG.colors.primary;

        // Glow Effect
        ctx.shadowBlur = 20;
        ctx.shadowColor = color;

        const time = performance.now() / 1000;

        // Shield Barrier Ring (Pure White Sci-Fi Energy Dome)
        if (hasShield) {
            ctx.save();
            ctx.rotate(-time * 0.4);
            ctx.strokeStyle = '#ffffff';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
            ctx.lineWidth = 2.5;
            ctx.shadowColor = '#ffffff';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(0, 0, CONFIG.playerSize * 1.55, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fill();

            // Accent Arcs
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.beginPath();
            ctx.arc(0, 0, CONFIG.playerSize * 1.55 + 4, 0, Math.PI * 0.7);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, CONFIG.playerSize * 1.55 + 4, Math.PI, Math.PI * 1.7);
            ctx.stroke();

            ctx.restore();
        }

        ctx.rotate(time);

        // Center Core (탑뷰 비행기)
        const skin = skinService.getEquippedSkin();
        if (heading !== null) {
            let diff = heading - this.coreRotation;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            this.coreRotation += diff * 0.18;
        }
        const hullRadius = CONFIG.playerSize * 0.85 * 1.3;
        const tracePath = (points) => {
            ctx.beginPath();
            for (let i = 0; i < points.length; i += 2) {
                if (i === 0) ctx.moveTo(points[i], points[i + 1]);
                else ctx.lineTo(points[i], points[i + 1]);
            }
            ctx.closePath();
        };

        // 이동 궤적 잔상 (회전 전, 월드 기준 상대 좌표)
        const now = performance.now();
        if (heading !== null && skin.tier > 0) this.trailPoints.push({ x, y, at: now });
        this.trailPoints = this.trailPoints.filter((point) => now - point.at < 380);
        ctx.save();
        ctx.rotate(-time);
        for (const point of this.trailPoints) {
            const age = (now - point.at) / 380;
            const trailAlpha = [0, 0.18, 0.32, 0.45][skin.tier] ?? 0.32;
            ctx.globalAlpha = trailAlpha * (1 - age) * blinkAlpha;
            ctx.fillStyle = skin.accent;
            ctx.beginPath();
            ctx.arc(point.x - x, point.y - y, CONFIG.playerSize * 0.5 * (1 - age) + 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
        ctx.globalAlpha = blinkAlpha;

        ctx.save();
        ctx.rotate(-time);
        // 엔진 배기 입자: 생성 시점의 월드 좌표·속도로 고정돼
        // 비행기가 방향을 바꿔도 이미 나온 입자는 따라 돌지 않는다.
        const cos = Math.cos(this.coreRotation);
        const sin = Math.sin(this.coreRotation);
        const baseY = hullRadius * 0.92;
        const emitCount = ([1, 2, 3, 4][skin.tier] ?? 2) + Math.min(3, Math.floor(speed / 4));
        for (let i = 0; i < emitCount; i++) {
            const localX = (Math.random() - 0.5) * hullRadius * 0.22;
            const localY = baseY + Math.random() * 3;
            const localVx = (Math.random() - 0.5) * 0.7;
            const localVy = 1.0 + speed * 0.45 + Math.random() * (0.8 + speed * 0.2);
            this.exhaustParticles.push({
                x: x + localX * cos - localY * sin,
                y: y + localX * sin + localY * cos,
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
        this.exhaustParticles = this.exhaustParticles.filter((p) => {
            p.x += p.vx;
            p.y += p.vy;
            p.vx *= 0.96;
            p.vy *= 0.97;
            p.life -= p.decay;
            if (p.life <= 0) return false;
            ctx.globalAlpha = 0.75 * p.life * blinkAlpha;
            ctx.fillStyle = p.life > 0.75 ? '#ffffff' : p.life > 0.4 ? skin.color : skin.accent;
            ctx.beginPath();
            ctx.arc(p.x - x, p.y - y, Math.max(0.4, p.radius * p.life), 0, Math.PI * 2);
            ctx.fill();
            return true;
        });
        ctx.restore();
        ctx.globalAlpha = blinkAlpha;

        ctx.rotate(this.coreRotation - time);
        ctx.shadowBlur = 24;
        ctx.shadowColor = skin.accent;

        // 엔진 불꽃
        const flicker = 0.75 + Math.sin(time * 32) * 0.25;
        const flameScale = [0.55, 0.75, 0.95, 1.2][skin.tier] ?? 0.85;
        const flameLength = hullRadius * (heading !== null ? 0.85 : 0.5) * flameScale * flicker;
        const flameLayers = [
            [0.16, 1, skin.accent, 0.55],
            [0.1, 0.68, skin.color, 0.85],
            [0.05, 0.4, '#ffffff', 0.95]
        ];
        for (const [halfWidth, lengthScale, fill, alpha] of flameLayers) {
            ctx.globalAlpha = alpha * blinkAlpha;
            ctx.fillStyle = fill;
            tracePath([
                -hullRadius * halfWidth, baseY,
                hullRadius * halfWidth, baseY,
                0, baseY + flameLength * lengthScale
            ]);
            ctx.fill();
        }
        ctx.globalAlpha = blinkAlpha;

        // 탑뷰 비행기: 글로우 → 주날개 → 꼬리날개 → 동체
        const parts = getShipParts(skin.shape, hullRadius);
        const glowParts = getShipParts(skin.shape, hullRadius * 1.14);
        const glowAlpha = [0, 0.12, 0.2, 0.3][skin.tier] ?? 0.18;
        if (glowAlpha > 0) {
            ctx.globalAlpha = glowAlpha * blinkAlpha;
            ctx.fillStyle = skin.accent;
            for (const part of [...glowParts.wings, ...glowParts.tails, glowParts.fuselage]) {
                tracePath(part);
                ctx.fill();
            }
        }
        if (skin.tier >= 3) {
            const outerGlow = getShipParts(skin.shape, hullRadius * 1.32);
            ctx.globalAlpha = 0.12 * blinkAlpha;
            ctx.fillStyle = skin.accent;
            for (const part of [...outerGlow.wings, ...outerGlow.tails, outerGlow.fuselage]) {
                tracePath(part);
                ctx.fill();
            }
        }
        ctx.globalAlpha = blinkAlpha;

        ctx.fillStyle = skin.accent;
        for (const part of [...parts.canards, ...parts.wings, ...parts.tails]) {
            tracePath(part);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.5;
        for (const stripe of parts.stripes) {
            ctx.beginPath();
            ctx.moveTo(stripe[0], stripe[1]);
            ctx.lineTo(stripe[2], stripe[3]);
            ctx.stroke();
        }
        // 동체 그라데이션 (기수 쪽이 밝다)
        const gradient = ctx.createLinearGradient(0, -hullRadius, 0, hullRadius);
        gradient.addColorStop(0, '#ffffff');
        gradient.addColorStop(0.45, skin.color);
        gradient.addColorStop(1, skin.accent);
        tracePath(parts.fuselage);
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 동체 중심선
        ctx.beginPath();
        ctx.moveTo(0, -hullRadius * 0.05);
        ctx.lineTo(0, hullRadius * 0.8);
        ctx.strokeStyle = skin.accent;
        ctx.globalAlpha = 0.7 * blinkAlpha;
        ctx.stroke();
        ctx.globalAlpha = blinkAlpha;

        ctx.globalAlpha = blinkAlpha;


        ctx.restore();
    }
}

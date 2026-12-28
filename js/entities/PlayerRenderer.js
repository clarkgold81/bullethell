import CONFIG from '../config/Config.js';
import { skinService } from '../services/SkinService.js';
import { getCoreShapePoints, getShipFinPoints } from './CoreShape.js';

/**
 * 플레이어 렌더러
 * 플레이어의 비주얼을 담당하는 렌더링 클래스
 */
export default class PlayerRenderer {
    constructor() {
        this.isPixi = false;
        this.visible = true;
        this.coreRotation = 0;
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
    draw(ctx, x, y, isInvincible, blinkAlpha, scale = 1.0, hasShield = false, heading = null) {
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

        // 1. Rotating Outer Ring (Drone Style)
        ctx.rotate(time); // Slow rotation for the ring
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, CONFIG.playerSize, 0, Math.PI * 1.5); // Open ring
        ctx.stroke();

        // 2. Center Core (탑뷰 우주선: 날개 → 선체 → 조종석)
        const skin = skinService.getEquippedSkin();
        if (heading !== null) {
            let diff = heading - this.coreRotation;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            this.coreRotation += diff * 0.18;
        }
        ctx.rotate(this.coreRotation - time);
        ctx.shadowBlur = 15;

        const hullRadius = CONFIG.playerSize * 0.62;
        const tracePath = (points) => {
            ctx.beginPath();
            for (let i = 0; i < points.length; i += 2) {
                if (i === 0) ctx.moveTo(points[i], points[i + 1]);
                else ctx.lineTo(points[i], points[i + 1]);
            }
            ctx.closePath();
        };
        ctx.fillStyle = skin.accent;
        for (const fin of getShipFinPoints(hullRadius)) {
            tracePath(fin);
            ctx.fill();
        }
        tracePath(getCoreShapePoints(skin.shape, hullRadius));
        ctx.fillStyle = skin.color;
        ctx.fill();
        ctx.strokeStyle = skin.accent;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 조종석: 기수 쪽으로 치우친 작은 원
        ctx.beginPath();
        ctx.arc(0, -hullRadius * 0.28, hullRadius * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = '#071126';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // 3. Energy Pulse
        const pulse = (Math.sin(time * 10) + 1) / 2; // 0 to 1
        ctx.fillStyle = color;

        // Apply Blink Alpha
        ctx.globalAlpha = (0.3 + pulse * 0.3) * blinkAlpha;
        ctx.beginPath();
        ctx.arc(0, 0, CONFIG.playerSize * 0.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}

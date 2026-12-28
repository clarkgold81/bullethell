import CONFIG from '../config/Config.js';
import { skinService } from '../services/SkinService.js';
import { getCoreShapePoints, isDirectionalCoreShape } from './CoreShape.js';

/**
 * 플레이어 렌더러
 * 플레이어의 비주얼을 담당하는 렌더링 클래스
 */
export default class PlayerRenderer {
    constructor() {
        this.isPixi = false;
        this.visible = true;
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
    draw(ctx, x, y, isInvincible, blinkAlpha, scale = 1.0, hasShield = false) {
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

        // 2. Center Core (장착한 코어 도형 스킨)
        const skin = skinService.getEquippedSkin();
        ctx.rotate(
            isDirectionalCoreShape(skin.shape) ? Math.sin(time * 2) * 0.25 - time : -time * 2
        );
        ctx.fillStyle = skin.color;
        ctx.shadowBlur = 15;

        const corePoints = getCoreShapePoints(skin.shape, CONFIG.playerSize * 0.55);
        ctx.beginPath();
        for (let i = 0; i < corePoints.length; i += 2) {
            if (i === 0) ctx.moveTo(corePoints[i], corePoints[i + 1]);
            else ctx.lineTo(corePoints[i], corePoints[i + 1]);
        }
        ctx.closePath();
        ctx.fill();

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

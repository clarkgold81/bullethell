import CONFIG from '../config/Config.js';

/**
 * 플레이어 렌더러
 * 플레이어의 비주얼을 담당하는 렌더링 클래스
 */
export default class PlayerRenderer {
    /**
     * 플레이어를 그립니다
     * 
     * @param {CanvasRenderingContext2D} ctx - 캔버스 렌더링 컨텍스트
     * @param {number} x - X 위치
     * @param {number} y - Y 위치
     * @param {boolean} isInvincible - 무적 상태 여부
     * @param {number} blinkAlpha - 깜빡임 투명도 (0-1)
     * @param {number} scale - 스케일 배율
     * @param {number|boolean} shieldAnimLevel - 쉴드 애니메이션 레벨 (0-1) 또는 boolean (하위 호환성)
     */
    draw(
        ctx,
        x,
        y,
        isInvincible,
        blinkAlpha,
        scale = 1.0,
        shieldAnimLevel = 0.0
    ) {
        ctx.save();
        ctx.globalAlpha = blinkAlpha; // Apply overall transparency
        ctx.translate(x, y);
        ctx.scale(scale, scale); // Apply Scale

        const color = isInvincible ? CONFIG.colors.god : CONFIG.colors.primary;

        // Glow Effect
        ctx.shadowBlur = 20;
        ctx.shadowColor = color;

        const time = performance.now() / 1000;

        // 1. Rotating Outer Ring (Drone Style)
        ctx.rotate(time); // Slow rotation for the ring
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, CONFIG.playerSize, 0, Math.PI * 1.5); // Open ring
        ctx.stroke();

        // 2. Center Core (Hexagon)
        ctx.rotate(-time * 2); // Counter-rotate core
        ctx.fillStyle = CONFIG.colors.white;
        ctx.shadowBlur = 15;

        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const r = CONFIG.playerSize * 0.5;
            const px = Math.cos(angle) * r;
            const py = Math.sin(angle) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();

        // 3. Energy Pulse
        const pulse = (Math.sin(time * 10) + 1) / 2; // 0 to 1
        ctx.fillStyle = color;

        // Apply Blink Alpha
        ctx.globalAlpha = (0.3 + (pulse * 0.3)) * blinkAlpha;
        ctx.beginPath();
        ctx.arc(0, 0, CONFIG.playerSize * 0.8, 0, Math.PI * 2);
        ctx.fill();

        // 4. Shield Effect
        // Support boolean for backward compatibility (true = 1.0, false = 0.0)
        let animValue = 0.0;
        if (typeof shieldAnimLevel === 'boolean') {
            animValue = shieldAnimLevel ? 1.0 : 0.0;
        } else {
            animValue = Math.max(0, Math.min(1, shieldAnimLevel));
        }

        if (animValue > 0.01) {
            ctx.restore(); // Restore to identity
            ctx.save();
            ctx.translate(x, y);

            // Animation: Fade in/out (Transparency instead of Scale)
            // User requested to remove the "grow/shrink" effect.
            // We apply the scale passed from the argument, but don't animate scale based on animValue.
            ctx.scale(scale, scale);

            // Apply Fade Alpha
            ctx.globalAlpha = animValue;

            ctx.beginPath();
            ctx.arc(0, 0, CONFIG.playerSize * 1.8, 0, Math.PI * 2);
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.shadowBlur = 15;
            ctx.shadowColor = color;
            ctx.stroke();

            // Inner semi-transparent fill (Base alpha 0.1 * fade level)
            ctx.fillStyle = `rgba(255, 215, 0, 0.1)`;
            ctx.fill();

            ctx.restore();
            // Restore context state for subsequent calls
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(scale, scale);
        }

        ctx.restore();
    }
}

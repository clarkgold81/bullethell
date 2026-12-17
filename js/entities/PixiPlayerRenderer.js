import * as PIXI from 'pixi.js';
import CONFIG from '../config/Config.js';
import { parseColorToNumber } from '../utils/ColorUtils.js';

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
        this.outerRing = new PIXI.Graphics();
        this.core = new PIXI.Graphics();
        this.pulse = new PIXI.Graphics();
        this.shieldRing = new PIXI.Graphics();
        this.startShieldGlow = new PIXI.Graphics();
        this.container.addChild(this.outerRing);
        this.container.addChild(this.pulse);
        this.container.addChild(this.core);
        this.container.addChild(this.shieldRing);
        // 시작 화면 글로우는 플레이어 컨테이너의 최상단에 둬서 플레이어를 따라간다.
        this.container.addChild(this.startShieldGlow);
        this.shieldRing.visible = false;
        this.startShieldState = 'hidden';

        // 초기 가시성 명시적 설정
        this.setVisible(true);

        // 상태 추적
        this.lastColor = null;
        this.lastPlayerSize = null;
    }

    /**
     * 플레이어를 그립니다 (Transform 업데이트)
     */
    draw(x, y, isInvincible, blinkAlpha, scale = 1.0, hasShield = false) {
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

        // 2. 색상이나 크기가 변경되었을 때만 다시 그리기 (Re-draw)
        if (this.lastColor !== colorHex || this.lastPlayerSize !== currentSize) {
            this._redrawGraphics(colorHex, currentSize);
            this.lastColor = colorHex;
            this.lastPlayerSize = currentSize;
        }

        const time = performance.now() / 1000;

        if (this.startShieldState === 'available') {
            const glowPulse = (Math.sin(time * 7) + 1) / 2;
            this.startShieldGlow.visible = true;
            this.startShieldGlow.alpha = 0.25 + glowPulse * 0.35;
            this.startShieldGlow.scale.set(1.04 + glowPulse * 0.12);
        } else {
            this.startShieldGlow.visible = false;
        }

        // 3. 회전 및 애니메이션 업데이트 (GPU Transform)
        this.outerRing.rotation = time;
        this.outerRing.alpha = blinkAlpha;

        this.core.rotation = -time * 2;
        this.core.alpha = blinkAlpha;

        // Pulse Alpha
        const pulseValue = (Math.sin(time * 10) + 1) / 2;
        this.pulse.alpha = (0.3 + pulseValue * 0.3) * blinkAlpha;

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
    _redrawGraphics(colorHex, size) {
        // 1. Outer Ring
        this.outerRing.clear();
        this.outerRing.arc(0, 0, size, 0, Math.PI * 1.5);
        this.outerRing.stroke({ width: 3, color: colorHex, alpha: 1 });

        // 2. Core (Hexagon)
        this.core.clear();
        const hexPoints = [];
        for (let i = 0; i < 6; i++) {
            const angle = (Math.PI / 3) * i;
            const r = size * 0.5;
            hexPoints.push(Math.cos(angle) * r, Math.sin(angle) * r);
        }
        this.core.poly(hexPoints);
        this.core.fill(0xffffff);

        // 3. Pulse
        this.pulse.clear();
        this.pulse.circle(0, 0, size * 0.8);
        this.pulse.fill({ color: colorHex, alpha: 1 });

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

        this.startShieldGlow.clear();
        this.startShieldGlow.circle(0, 0, size * 2.05);
        this.startShieldGlow.fill({ color: 0xffffff, alpha: 0.1 });
        this.startShieldGlow.circle(0, 0, size * 1.62);
        this.startShieldGlow.fill({ color: 0xffffff, alpha: 0.18 });

    }

    setStartShieldState(state) {
        this.startShieldState = state === 'available' ? 'available' : 'hidden';
        if (this.startShieldState !== 'available') {
            this.startShieldGlow.visible = false;
        }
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
        this.outerRing.destroy();
        this.core.destroy();
        this.pulse.destroy();
        if (this.shieldRing) this.shieldRing.destroy();
        if (this.startShieldGlow) this.startShieldGlow.destroy();


        if (this.container) {
            this.container.destroy({ children: true });
            this.container = null;
        }
    }
}

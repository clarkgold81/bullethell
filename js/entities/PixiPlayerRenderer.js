import * as PIXI from 'pixi.js';
import CONFIG from '../config/Config.js';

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
        this.shield = new PIXI.Graphics();

        this.container.addChild(this.outerRing);
        this.container.addChild(this.pulse);
        this.container.addChild(this.core);
        this.container.addChild(this.shield);

        // 초기 가시성 명시적 설정
        this.setVisible(true);

        // 상태 추적
        this.lastColor = null;
        this.lastPlayerSize = null;
    }

    /**
     * 플레이어를 그립니다 (Transform 업데이트)
     */
    draw(x, y, isInvincible, blinkAlpha, scale = 1.0, shieldAnimLevel = 0.0) {
        if (!this.container.visible) this.container.visible = true;
        if (this.container.alpha !== 1) this.container.alpha = 1;

        // 1. 위치 및 스케일 업데이트
        this.container.position.set(x, y);
        this.container.scale.set(scale);

        // 주의: container.alpha를 사용하면 shield도 함께 투명해지므로(Canvas 로직과 불일치),
        // 개별 요소에 blinkAlpha를 적용합니다.

        const color = isInvincible ? CONFIG.colors.god : CONFIG.colors.primary;
        const colorHex = this._colorToHex(color);
        const currentSize = CONFIG.playerSize;

        // 2. 색상이나 크기가 변경되었을 때만 다시 그리기 (Re-draw)
        if (this.lastColor !== colorHex || this.lastPlayerSize !== currentSize) {
            this._redrawGraphics(colorHex, currentSize);
            this.lastColor = colorHex;
            this.lastPlayerSize = currentSize;
        }

        const time = performance.now() / 1000;

        // 3. 회전 및 애니메이션 업데이트 (GPU Transform)
        this.outerRing.rotation = time;
        this.outerRing.alpha = blinkAlpha;

        this.core.rotation = -time * 2;
        this.core.alpha = blinkAlpha;

        // Pulse Alpha
        const pulseValue = (Math.sin(time * 10) + 1) / 2;
        this.pulse.alpha = (0.3 + pulseValue * 0.3) * blinkAlpha;

        // Shield
        let animValue = 0.0;
        if (typeof shieldAnimLevel === 'boolean') {
            animValue = shieldAnimLevel ? 1.0 : 0.0;
        } else {
            animValue = Math.max(0, Math.min(1, shieldAnimLevel));
        }

        this.shield.alpha = animValue;
        this.shield.visible = animValue > 0.01;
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

        // 4. Shield
        this.shield.clear();
        this.shield.circle(0, 0, size * 1.8);
        this.shield.fill({ color: 0xffd700, alpha: 0.1 });
        this.shield.stroke({ width: 3, color: colorHex, alpha: 1 });
    }

    /**
     * CSS 색상을 Pixi HEX로 변환
     */
    _colorToHex(cssColor) {
        if (typeof cssColor === 'string' && cssColor.startsWith('#')) {
            return parseInt(cssColor.substring(1), 16);
        }
        return 0x00f2ff;
    }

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
        this.shield.destroy();

        if (this.container) {
            this.container.destroy({ children: true });
            this.container = null;
        }
    }
}

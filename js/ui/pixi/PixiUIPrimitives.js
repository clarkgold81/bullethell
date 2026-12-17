import * as PIXI from 'pixi.js';

export const UI_FONT_FAMILY = "'Outfit', 'Noto Sans KR', sans-serif";

/**
 * 둥근 네온 패널(카드) 생성
 */
export function createNeonPanel({
    width,
    height,
    radius = 16,
    fillColor = 0x0a1024,
    fillAlpha = 0.84,
    borderColor = 0x00f2ff,
    borderAlpha = 0.28,
    borderWidth = 1.5
}) {
    const g = new PIXI.Graphics();
    g.roundRect(0, 0, width, height, radius);
    g.fill({ color: fillColor, alpha: fillAlpha });
    g.stroke({ color: borderColor, alpha: borderAlpha, width: borderWidth });
    return g;
}

/**
 * 네온 아케이드 버튼 생성 (중앙 기준 앵커)
 */
export function createNeonButton({
    width,
    height,
    label = '',
    radius = 14,
    fillColor = 0x0b142c,
    fillAlpha = 0.94,
    borderColor = 0x00f2ff,
    borderAlpha = 0.85,
    borderWidth = 2,
    textColor = 0xffffff,
    fontSize = 24,
    fontWeight = '700',
    glowAlpha = 0.22,
    onTap = null
}) {
    const container = new PIXI.Container();
    container.eventMode = 'static';
    container.cursor = 'pointer';

    const bg = new PIXI.Graphics();
    const drawBg = (pressed = false) => {
        bg.clear();
        if (glowAlpha > 0) {
            bg.roundRect(-width / 2 - 3, -height / 2 - 3, width + 6, height + 6, radius + 3);
            bg.stroke({ color: borderColor, alpha: pressed ? glowAlpha * 1.4 : glowAlpha, width: 4 });
        }
        bg.roundRect(-width / 2, -height / 2, width, height, radius);
        bg.fill({ color: pressed ? borderColor : fillColor, alpha: pressed ? 0.22 : fillAlpha });
        bg.stroke({
            color: borderColor,
            alpha: pressed ? 1 : borderAlpha,
            width: borderWidth
        });
    };
    drawBg(false);
    container.addChild(bg);

    const text = new PIXI.Text({
        text: label,
        style: {
            fontFamily: UI_FONT_FAMILY,
            fontSize,
            fontWeight,
            fill: textColor,
            align: 'center'
        }
    });
    text.anchor.set(0.5);
    container.addChild(text);

    let lastTapAt = 0;
    container.on('pointerdown', () => {
        container.scale.set(0.97);
        drawBg(true);
    });
    const resetVisual = () => {
        container.scale.set(1);
        drawBg(false);
    };
    container.on('pointerup', resetVisual);
    container.on('pointerupoutside', resetVisual);
    container.on('pointertap', (e) => {
        e.stopPropagation();
        const now = performance.now();
        if (now - lastTapAt < 250) return;
        lastTapAt = now;
        if (onTap) onTap(e);
    });

    return {
        container,
        bg,
        text,
        setLabel(newLabel) {
            text.text = newLabel;
        },
        setVisible(visible) {
            container.visible = visible;
        }
    };
}

/**
 * 번개(에너지) 벡터 아이콘 생성
 */
export function createBoltIcon(size = 20, filled = true) {
    const g = new PIXI.Graphics();
    const s = size / 24;
    g.poly([
        13.2 * s, 2.5 * s,
        5.8 * s, 13 * s,
        10.8 * s, 13 * s,
        10 * s, 21.5 * s,
        18.2 * s, 11 * s,
        13.1 * s, 11 * s
    ]);
    g.fill({
        color: filled ? 0x00f2ff : 0xffffff,
        alpha: filled ? 1 : 0.25
    });
    return g;
}

/**
 * 방패(실드) 벡터 아이콘 생성
 */
export function createShieldIcon(size = 26, color = 0x9eb2cc, alpha = 0.9) {
    const g = new PIXI.Graphics();
    const s = size / 24;
    g.moveTo(12 * s, 3 * s);
    g.lineTo(19 * s, 5.8 * s);
    g.lineTo(19 * s, 11.2 * s);
    g.bezierCurveTo(19 * s, 15.6 * s, 16.1 * s, 19.5 * s, 12 * s, 21 * s);
    g.bezierCurveTo(7.9 * s, 19.5 * s, 5 * s, 15.6 * s, 5 * s, 11.2 * s);
    g.lineTo(5 * s, 5.8 * s);
    g.closePath();
    g.stroke({ color, alpha, width: 2 });
    return g;
}

/**
 * 설정(톱니) 벡터 아이콘 생성
 */
export function createGearIcon(size = 24, color = 0xe6f8ff) {
    const g = new PIXI.Graphics();
    const cx = size / 2;
    const cy = size / 2;
    const outerR = size * 0.42;
    const innerR = size * 0.18;
    for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const tx = cx + Math.cos(angle) * outerR;
        const ty = cy + Math.sin(angle) * outerR;
        g.circle(tx, ty, size * 0.1);
        g.fill({ color, alpha: 0.9 });
    }
    g.circle(cx, cy, size * 0.3);
    g.fill({ color, alpha: 0.9 });
    g.circle(cx, cy, innerR);
    g.fill({ color: 0x0a1024, alpha: 1 });
    return g;
}

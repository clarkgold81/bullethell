import * as PIXI from 'pixi.js';
import { hapticService } from '../../services/HapticService.js';

export const UI_FONT_FAMILY = "'Outfit', 'Noto Sans KR', sans-serif";

/**
 * 누름 피드백 + 탭 바인딩.
 * Pixi는 정상 탭 뒤에도 '눌린 대상' 기록을 지우지 않아서, 다른 곳(DOM 팝업 등)에서
 * 시작된 마우스업이 같은 자리에 떨어지면 탭으로 처리한다. 그래서 이 버튼 위에서
 * pointerdown이 먼저 일어난 경우에만 탭을 받는다.
 * @param {PIXI.Container} target
 * @param {{ onTap?: (e: any) => void, onPress?: () => void, onRelease?: () => void }} handlers
 */
// ── 유령 클릭 차단 ──────────────────────────────────────────────
// 모바일 브라우저는 터치가 끝난 뒤 같은 자리에 mousedown·mouseup·click을 한 번 더 보낸다.
// Pixi 버튼이 손을 뗄 때 DOM 팝업을 열면, 이 뒤늦은 클릭이 방금 뜬 팝업의 버튼(예: 광고 보기)에
// 떨어져 눌리지 않은 버튼이 실행된다. 탭 직후 잠깐 이런 마우스 이벤트를 버린다.
const GHOST_CLICK_MS = 450;
let ghostClickUntil = 0;
let ghostShieldInstalled = false;

/** @param {Event} e */
function swallowGhostClick(e) {
    if (performance.now() < ghostClickUntil) {
        e.stopImmediatePropagation();
        e.preventDefault();
    }
}

/** 지금부터 잠깐 동안 들어오는 mousedown·mouseup·click을 무시한다. */
export function suppressGhostClicks(ms = GHOST_CLICK_MS) {
    ghostClickUntil = performance.now() + ms;
    if (ghostShieldInstalled || typeof window === 'undefined') return;
    ghostShieldInstalled = true;
    for (const type of ['mousedown', 'mouseup', 'click']) {
        window.addEventListener(type, swallowGhostClick, true);
    }
}

/**
 * 눌렀다가 같은 대상 위에서 뗐을 때만 onTap을 부른다.
 * @param {PIXI.Container} target
 * @param {{ onTap?: (e: any) => void, onPress?: () => void, onRelease?: () => void }} handlers
 */
export function bindPressTap(target, { onTap, onPress, onRelease }) {
    let pressed = false;
    target.on('pointerdown', () => {
        pressed = true;
        hapticService.hasInteracted = true;
        hapticService.light();
        onPress?.();
    });
    target.on('pointerup', () => onRelease?.());
    target.on('pointerupoutside', () => {
        pressed = false;
        onRelease?.();
    });
    target.on('pointertap', (e) => {
        e.stopPropagation();
        if (!pressed) return;
        pressed = false;
        suppressGhostClicks();
        onTap?.(e);
    });
}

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
            fontWeight: /** @type {PIXI.TextStyleFontWeight} */ (fontWeight),
            fill: textColor,
            align: 'center'
        }
    });
    text.anchor.set(0.5);
    container.addChild(text);

    let lastTapAt = 0;
    bindPressTap(container, {
        onPress: () => {
            container.scale.set(0.97);
            drawBg(true);
        },
        onRelease: () => {
            container.scale.set(1);
            drawBg(false);
        },
        onTap: (e) => {
            const now = performance.now();
            if (now - lastTapAt < 250) return;
            lastTapAt = now;
            if (onTap) onTap(e);
        }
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
    const teeth = 8;
    const outerR = size * 0.46;
    const bodyR = size * 0.34;
    const holeR = size * 0.14;
    const points = [];
    // 톱니 윤곽: 이빨 하나당 바깥 2점 + 안쪽 2점
    for (let i = 0; i < teeth; i++) {
        const base = (i / teeth) * Math.PI * 2;
        const step = (Math.PI * 2) / teeth;
        const angles = [
            [base - step * 0.18, outerR],
            [base + step * 0.18, outerR],
            [base + step * 0.32, bodyR],
            [base + step * 0.68, bodyR]
        ];
        for (const [a, r] of angles) {
            points.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
    }
    g.poly(points);
    g.fill({ color, alpha: 0.92 });
    g.circle(cx, cy, holeR);
    g.cut();
    return g;
}

/**
 * 코인 아이콘 (중앙 기준)
 */
export function createCoinIcon(size = 28) {
    const g = new PIXI.Graphics();
    const r = size / 2;
    g.circle(0, 0, r);
    g.fill({ color: 0xffb400 });
    g.circle(0, 0, r * 0.78);
    g.fill({ color: 0xffd84a });
    g.circle(0, 0, r * 0.78);
    g.stroke({ color: 0xfff3b0, alpha: 0.8, width: Math.max(1, size * 0.05) });
    // 별처럼 보이지 않도록 동전 문자(C) 형태의 음각을 넣는다.
    g.arc(0, 0, r * 0.32, -Math.PI * 0.78, Math.PI * 0.78);
    g.stroke({ color: 0xe08a00, alpha: 0.9, width: Math.max(1.5, size * 0.08) });
    return g;
}

/**
 * 트로피 아이콘 (중앙 기준)
 */
export function createTrophyIcon(size = 28, color = 0xffd700) {
    const g = new PIXI.Graphics();
    const s = size / 24;
    // 컵 몸통
    g.moveTo(6 * s - 12 * s, 3 * s - 12 * s);
    g.lineTo(18 * s - 12 * s, 3 * s - 12 * s);
    g.lineTo(17 * s - 12 * s, 10 * s - 12 * s);
    g.bezierCurveTo(16.4 * s - 12 * s, 13 * s - 12 * s, 14.4 * s - 12 * s, 14.6 * s - 12 * s, 12 * s - 12 * s, 14.6 * s - 12 * s);
    g.bezierCurveTo(9.6 * s - 12 * s, 14.6 * s - 12 * s, 7.6 * s - 12 * s, 13 * s - 12 * s, 7 * s - 12 * s, 10 * s - 12 * s);
    g.closePath();
    g.fill({ color });
    // 손잡이
    g.arc(-6.5 * s, -6 * s, 3 * s, Math.PI * 0.5, Math.PI * 1.5);
    g.stroke({ color, width: 2 * s });
    g.arc(6.5 * s, -6 * s, 3 * s, -Math.PI * 0.5, Math.PI * 0.5);
    g.stroke({ color, width: 2 * s });
    // 기둥 + 받침
    g.rect(-1.5 * s, 2.6 * s, 3 * s, 4 * s);
    g.fill({ color });
    g.roundRect(-6 * s, 6.6 * s, 12 * s, 3.4 * s, 1.2 * s);
    g.fill({ color });
    return g;
}

import * as PIXI from 'pixi.js';

/**
 * ColorUtils.js
 * 고성능 컬러 파싱 및 캐싱 유틸리티 (Zero-Allocation Hot Path)
 * 매 프레임 new PIXI.Color() 객체 생성을 방지하여 GC 오버헤드를 제거합니다.
 */

const COLOR_CACHE = new Map([
    ['#00f2ff', 0x00f2ff],
    ['#ff0055', 0xff0055],
    ['#ff9900', 0xff9900],
    ['#bf00ff', 0xbf00ff],
    ['#ffd700', 0xffd700],
    ['#ffffff', 0xffffff],
    ['#FFFFFF', 0xffffff],
    ['#000000', 0x000000],
    ['#00ff66', 0x00ff66],
    ['#050510', 0x050510]
]);

let reusablePixiColor = null;

/**
 * 문자열 또는 숫자 컬러를 정수 hex 숫자로 변환합니다. (Zero-allocation)
 * @param {string|number} color 
 * @returns {number}
 */
export function parseColorToNumber(color) {
    if (typeof color === 'number') return color;
    if (!color) return 0xffffff;

    const cached = COLOR_CACHE.get(color);
    if (cached !== undefined) return cached;

    // Fast-path: #RRGGBB 형식
    if (typeof color === 'string' && color.charCodeAt(0) === 35 && color.length === 7) {
        const num = parseInt(color.slice(1), 16);
        if (!Number.isNaN(num)) {
            COLOR_CACHE.set(color, num);
            return num;
        }
    }

    // Fallback: 단일 PIXI.Color 인스턴스 재사용
    try {
        if (!reusablePixiColor) {
            reusablePixiColor = new PIXI.Color(color);
        } else {
            reusablePixiColor.setValue(color);
        }
        const num = reusablePixiColor.toNumber();
        COLOR_CACHE.set(color, num);
        return num;
    } catch {
        return 0xffffff;
    }
}

export default { parseColorToNumber };

import { describe, expect, it } from 'vitest';
import { getCoreShapePoints, getShipFinPoints } from '../../../js/entities/CoreShape.js';
import { CORE_SKINS } from '../../../js/services/SkinService.js';

describe('getCoreShapePoints', () => {
    it('삼각·사각·오각·육각 라인업이다', () => {
        expect(CORE_SKINS.map((skin) => skin.shape)).toEqual([
            'hexagon',
            'triangle',
            'square',
            'pentagon'
        ]);
    });

    it('모든 선체가 반지름 안에 들어가는 좌표를 만든다', () => {
        for (const skin of CORE_SKINS) {
            const points = getCoreShapePoints(skin.shape, 10);
            expect(points.length % 2).toBe(0);
            for (const value of points) {
                expect(Number.isFinite(value)).toBe(true);
                expect(Math.abs(value)).toBeLessThanOrEqual(10.01);
            }
        }
    });

    it('변 수만큼 꼭짓점이 있고 기수가 위를 향한다', () => {
        expect(getCoreShapePoints('triangle', 10)).toHaveLength(6);
        expect(getCoreShapePoints('square', 10)).toHaveLength(8);
        expect(getCoreShapePoints('pentagon', 10)).toHaveLength(10);
        expect(getCoreShapePoints('hexagon', 10)).toHaveLength(12);
        for (const shape of ['triangle', 'square', 'pentagon', 'hexagon']) {
            const points = getCoreShapePoints(shape, 10);
            expect(points[0]).toBeCloseTo(0);
            expect(points[1]).toBeCloseTo(-10);
        }
    });

    it('모르는 도형은 육각형으로 폴백한다', () => {
        expect(getCoreShapePoints('nope', 10)).toEqual(getCoreShapePoints('hexagon', 10));
    });

    it('날개는 좌우 대칭 쌍으로 선체 뒤쪽에 붙는다', () => {
        const [left, right] = getShipFinPoints(10);
        expect(left).toHaveLength(6);
        expect(right).toHaveLength(6);
        for (let i = 0; i < left.length; i += 2) {
            expect(right[i]).toBeCloseTo(-left[i]);
            expect(right[i + 1]).toBeCloseTo(left[i + 1]);
            expect(left[i + 1]).toBeGreaterThan(0); // 뒤쪽(아래)
        }
    });
});

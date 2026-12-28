import { describe, expect, it } from 'vitest';
import { getCoreShapePoints, isDirectionalCoreShape } from '../../../js/entities/CoreShape.js';
import { CORE_SKINS } from '../../../js/services/SkinService.js';

describe('getCoreShapePoints', () => {
    it('모든 카탈로그 도형이 반지름 안에 들어가는 좌표를 만든다', () => {
        for (const skin of CORE_SKINS) {
            const points = getCoreShapePoints(skin.shape, 10);
            expect(points.length).toBeGreaterThanOrEqual(8);
            expect(points.length % 2).toBe(0);
            for (const value of points) {
                expect(Number.isFinite(value)).toBe(true);
                expect(Math.abs(value)).toBeLessThanOrEqual(12);
            }
        }
    });

    it('도형마다 꼭짓점 수가 다르다', () => {
        expect(getCoreShapePoints('diamond', 10)).toHaveLength(8);
        expect(getCoreShapePoints('hexagon', 10)).toHaveLength(12);
        expect(getCoreShapePoints('star', 10)).toHaveLength(20);
        expect(getCoreShapePoints('cross', 10)).toHaveLength(24);
    });

    it('모르는 도형은 육각형으로 폴백한다', () => {
        expect(getCoreShapePoints('nope', 10)).toEqual(getCoreShapePoints('hexagon', 10));
    });

    it('방향이 있는 도형만 살랑이는 회전을 쓴다', () => {
        expect(isDirectionalCoreShape('heart')).toBe(true);
        expect(isDirectionalCoreShape('crescent')).toBe(true);
        expect(isDirectionalCoreShape('star')).toBe(false);
    });
});

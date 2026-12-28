import { describe, expect, it } from 'vitest';
import { getShipParts } from '../../../js/entities/CoreShape.js';
import { CORE_SKINS } from '../../../js/services/SkinService.js';

describe('getShipParts', () => {
    it('삼각·사각·오각·육각 라인업이다', () => {
        expect(CORE_SKINS.map((skin) => skin.shape)).toEqual([
            'hexagon',
            'triangle',
            'square',
            'pentagon'
        ]);
    });

    it('모든 스킨이 동체·주날개·꼬리날개·캐노피를 가진다', () => {
        for (const skin of CORE_SKINS) {
            const parts = getShipParts(skin.shape, 10);
            expect(parts.fuselage.length).toBeGreaterThanOrEqual(12);
            expect(parts.wings).toHaveLength(2);
            expect(parts.tails).toHaveLength(2);
            expect(parts.canopy.ry).toBeGreaterThan(parts.canopy.rx);
            for (const part of [parts.fuselage, ...parts.wings, ...parts.tails]) {
                expect(part.length % 2).toBe(0);
                for (const value of part) expect(Number.isFinite(value)).toBe(true);
            }
        }
    });

    it('기수가 위를 향하고 날개는 좌우 대칭이다', () => {
        const parts = getShipParts('triangle', 10);
        expect(parts.fuselage[0]).toBeCloseTo(0);
        expect(parts.fuselage[1]).toBeLessThan(-10);
        const [right, left] = parts.wings;
        expect(right.length).toBe(left.length);
        for (let i = 0; i < right.length; i += 2) {
            expect(Math.abs(right[i])).toBeGreaterThan(0);
        }
        const maxRightX = Math.max(...right.filter((_, i) => i % 2 === 0));
        const minLeftX = Math.min(...left.filter((_, i) => i % 2 === 0));
        expect(maxRightX).toBeCloseTo(-minLeftX);
        expect(maxRightX).toBeGreaterThan(10); // 날개 끝이 동체보다 넓다
    });

    it('날개 형태가 도형마다 다르고 육각만 앞날개가 있다', () => {
        const wingOf = (shape) => getShipParts(shape, 10).wings[0];
        expect(wingOf('triangle')).not.toEqual(wingOf('square'));
        expect(wingOf('square')).not.toEqual(wingOf('pentagon'));
        expect(getShipParts('hexagon', 10).canards).toHaveLength(2);
        expect(getShipParts('triangle', 10).canards).toHaveLength(0);
    });

    it('모르는 도형은 육각 쉽으로 폴백한다', () => {
        expect(getShipParts('nope', 10)).toEqual(getShipParts('hexagon', 10));
    });
});

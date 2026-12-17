import { describe, it, expect } from 'vitest';
import GrazeScorer from '../../../js/utils/GrazeScorer.js';
import CONFIG from '../../../js/config/Config.js';

describe('GrazeScorer', () => {
    const make = () => new GrazeScorer({ basePoints: 50, chainWindowMs: 1500, maxChain: 3 });

    it('gives base points for a single graze', () => {
        const s = make();
        expect(s.register(1, 1000)).toEqual({ points: 50, chain: 1, total: 50 });
    });

    it('raises the chain for grazes inside the window, capped at maxChain', () => {
        const s = make();
        s.register(1, 0);
        expect(s.register(1, 1000).points).toBe(100);
        expect(s.register(1, 2000).points).toBe(150);
        expect(s.register(1, 3000)).toEqual({ points: 150, chain: 3, total: 450 });
    });

    it('restarts the chain after the window passes', () => {
        const s = make();
        s.register(1, 0);
        s.register(1, 1000);
        expect(s.register(1, 3000)).toEqual({ points: 50, chain: 1, total: 200 });
    });

    it('counts several grazes in the same frame as a chain', () => {
        const s = make();
        expect(s.register(2, 500)).toEqual({ points: 150, chain: 2, total: 150 });
    });

    it('expire() drops the chain once the window has passed', () => {
        const s = make();
        s.register(1, 0);
        expect(s.expire(1000)).toBe(false);
        expect(s.expire(1600)).toBe(true);
        expect(s.chain).toBe(0);
        expect(s.expire(2000)).toBe(false);
    });

    it('reset() clears total and chain', () => {
        const s = make();
        s.register(3, 0);
        s.reset();
        expect(s.total).toBe(0);
        expect(s.register(1, 100).points).toBe(50);
    });

    it('uses the production 1-to-5 graze chain', () => {
        const s = new GrazeScorer(CONFIG.gameplay.graze);

        expect(s.register(1, 0).points).toBe(1);
        expect(s.register(1, 1000).points).toBe(2);
        expect(s.register(1, 2000).points).toBe(3);
        expect(s.register(1, 3000).points).toBe(4);
        expect(s.register(1, 4000)).toEqual({ points: 5, chain: 5, total: 15 });
    });
});

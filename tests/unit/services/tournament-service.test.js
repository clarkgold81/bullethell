import { describe, expect, it } from 'vitest';
import {
    TOURNAMENT_THEMES,
    TournamentService,
    getWeekKey
} from '../../../js/services/TournamentService.js';

function createStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value))
    };
}

// 2026-01-15(목) 12:00 KST 기준
const WEEK1 = Date.UTC(2026, 0, 15, 3, 0, 0);
const WEEK2 = WEEK1 + 7 * 24 * 60 * 60 * 1000;

describe('TournamentService', () => {
    it('maps dates to their KST Monday week key', () => {
        expect(getWeekKey('2026-01-15')).toBe('2026-01-12'); // 목요일
        expect(getWeekKey('2026-01-12')).toBe('2026-01-12'); // 월요일
        expect(getWeekKey('2026-01-18')).toBe('2026-01-12'); // 일요일
        expect(getWeekKey('2026-01-19')).toBe('2026-01-19'); // 다음 월요일
    });

    it('deterministically rotates themes by week', () => {
        const a = new TournamentService({ storage: createStorage(), now: () => WEEK1 });
        const b = new TournamentService({ storage: createStorage(), now: () => WEEK1 });
        expect(a.getCurrentTheme()).toEqual(b.getCurrentTheme());
        expect(TOURNAMENT_THEMES.some((t) => t.id === a.getCurrentTheme().id)).toBe(true);

        const nextWeek = new TournamentService({ storage: createStorage(), now: () => WEEK2 });
        expect(nextWeek.getCurrentTheme().weekKey).not.toBe(a.getCurrentTheme().weekKey);
        expect(nextWeek.getCurrentTheme().id).not.toBe(a.getCurrentTheme().id);
    });

    it('keeps only the best score for the current week', () => {
        const service = new TournamentService({ storage: createStorage(), now: () => WEEK1 });

        expect(service.recordBest(5000, 50)).toBe(true);
        expect(service.recordBest(3000, 30)).toBe(false);
        expect(service.recordBest(8000, 80)).toBe(true);

        const best = service.getWeeklyBest();
        expect(best.bestScore).toBe(8000);
        expect(best.bestElapsed).toBe(80);
    });

    it('resets the weekly best when the week rolls over', () => {
        const storage = createStorage();
        let now = WEEK1;
        const service = new TournamentService({ storage, now: () => now });
        service.recordBest(9000, 90);

        now = WEEK2;
        expect(service.getWeeklyBest().bestScore).toBe(0);
        expect(service.recordBest(100, 1)).toBe(true);
        expect(service.getWeeklyBest().bestScore).toBe(100);
    });

    it('falls back to an empty state when saved data is corrupted', () => {
        const storage = createStorage();
        storage.setItem('flash_dodge_tournament', '{"bestScore":-1}');
        const service = new TournamentService({ storage, now: () => WEEK1 });
        expect(service.getWeeklyBest().bestScore).toBe(0);
    });
});

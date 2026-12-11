import { describe, expect, it } from 'vitest';
import {
    SEASON_LEVEL_XP,
    SeasonPassService,
    getSeasonInfo
} from '../../../js/services/SeasonPassService.js';

function createStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value))
    };
}

function createWallet() {
    const calls = { coins: [], shieldCharges: 0 };
    return {
        calls,
        grantCoins(amount) {
            calls.coins.push(amount);
            return amount;
        },
        grantShieldCharge() {
            calls.shieldCharges += 1;
            return true;
        }
    };
}

// 시즌 에폭(2026-01-05) 이후 첫 시즌 안쪽
const SEASON1 = Date.UTC(2026, 0, 10, 3, 0, 0);
const SEASON2 = SEASON1 + 28 * 24 * 60 * 60 * 1000;

describe('SeasonPassService', () => {
    it('computes deterministic 28-day seasons from the epoch', () => {
        const a = getSeasonInfo(SEASON1);
        expect(a.seasonNumber).toBe(1);
        expect(a.seasonKey).toBe('2026-01-05');
        expect(a.daysRemaining).toBeGreaterThan(0);

        const b = getSeasonInfo(SEASON2);
        expect(b.seasonNumber).toBe(2);
        expect(b.seasonKey).not.toBe(a.seasonKey);
    });

    it('earns XP from runs and mission claims and reaches levels', () => {
        const service = new SeasonPassService({ storage: createStorage(), now: () => SEASON1, wallet: createWallet() });

        // 30초 생존 + 3000점 => 30 + 6 = 36 XP
        expect(service.recordRun({ elapsedSec: 30, score: 3000 })).toBe(36);
        expect(service.addXp(20)).toBe(20);
        expect(service.getStatus().xp).toBe(56);
        expect(service.getStatus().level).toBe(0);

        service.addXp(SEASON_LEVEL_XP[0]);
        const status = service.getStatus();
        expect(status.level).toBe(1);
        expect(status.claimableLevel).toBe(1);
        expect(status.nextLevelXp).toBe(SEASON_LEVEL_XP[1]);
    });

    it('claims each level reward once via the wallet', () => {
        const wallet = createWallet();
        const service = new SeasonPassService({ storage: createStorage(), now: () => SEASON1, wallet });

        expect(service.claimNextReward()).toBeNull();

        service.addXp(SEASON_LEVEL_XP[1]); // 레벨 2 도달
        const first = service.claimNextReward();
        expect(first).toEqual({ level: 1, coins: 50, shieldChargeGranted: false });

        const second = service.claimNextReward();
        expect(second).toEqual({ level: 2, coins: 0, shieldChargeGranted: true });

        expect(service.claimNextReward()).toBeNull();
        expect(wallet.calls.coins).toEqual([50]);
        expect(wallet.calls.shieldCharges).toBe(1);
        expect(service.getStatus().claimableLevel).toBeNull();
    });

    it('resets XP and claims when the season rolls over', () => {
        const storage = createStorage();
        let now = SEASON1;
        const service = new SeasonPassService({ storage, now: () => now, wallet: createWallet() });
        service.addXp(SEASON_LEVEL_XP[0]);
        service.claimNextReward();

        now = SEASON2;
        const status = service.getStatus();
        expect(status.seasonNumber).toBe(2);
        expect(status.xp).toBe(0);
        expect(status.level).toBe(0);
        expect(status.claimableLevel).toBeNull();
    });

    it('falls back to a fresh state when saved data is corrupted', () => {
        const storage = createStorage();
        storage.setItem('flash_dodge_season_pass', '{"xp":-3}');
        const service = new SeasonPassService({ storage, now: () => SEASON1, wallet: createWallet() });
        expect(service.getStatus().xp).toBe(0);
    });
});

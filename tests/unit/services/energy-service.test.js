import { describe, expect, it } from 'vitest';
import { ENERGY_RECHARGE_MS, EnergyService, MAX_ENERGY } from '../../../js/services/EnergyService.js';
import STORAGE_KEYS from '../../../js/utils/StorageKeys.js';

function createStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value))
    };
}

describe('EnergyService', () => {
    it('starts full and consumes one energy per game', () => {
        const service = new EnergyService({ storage: createStorage(), now: () => 1_000 });

        expect(service.getStatus().energy).toBe(MAX_ENERGY);
        expect(service.consume()).toBe(true);
        expect(service.getStatus()).toMatchObject({
            energy: 2,
            nextRechargeAt: 1_000 + ENERGY_RECHARGE_MS
        });
    });

    it('recharges one energy every 30 minutes and preserves elapsed progress', () => {
        const storage = createStorage();
        let now = 1_000;
        const service = new EnergyService({ storage, now: () => now });
        service.consume();
        service.consume();
        service.consume();

        now += ENERGY_RECHARGE_MS;
        expect(service.getStatus().energy).toBe(1);
        expect(service.getStatus().nextRechargeAt).toBe(1_000 + ENERGY_RECHARGE_MS * 2);

        now += ENERGY_RECHARGE_MS * 2;
        expect(service.getStatus()).toMatchObject({ energy: MAX_ENERGY, nextRechargeAt: null });
    });

    it('persists energy and grants one additional energy after a rewarded ad', () => {
        const storage = createStorage();
        let now = 1_000;
        const service = new EnergyService({ storage, now: () => now });
        service.consume();

        expect(service.getStatus().energy).toBe(2);
        expect(service.grantOne()).toBe(true);
        expect(service.getStatus().energy).toBe(3);
        expect(JSON.parse(storage.getItem(STORAGE_KEYS.ENERGY)).energy).toBe(3);
        expect(service.grantOne()).toBe(false);

        service.consume();
        service.consume();
        service.consume();
        expect(service.consume()).toBe(false);
        expect(service.grantOne()).toBe(true);
        expect(service.getStatus().energy).toBe(1);
        now += ENERGY_RECHARGE_MS;
        expect(service.getStatus().energy).toBe(2);
        const restoredService = new EnergyService({ storage, now: () => now });
        expect(restoredService.getStatus().energy).toBe(2);
    });
});

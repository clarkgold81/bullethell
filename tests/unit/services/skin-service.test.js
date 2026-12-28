import { describe, expect, it } from 'vitest';
import { CORE_SKINS, SkinService } from '../../../js/services/SkinService.js';
import STORAGE_KEYS from '../../../js/utils/StorageKeys.js';

function createStorage() {
    const values = new Map();
    return {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value))
    };
}

function createWallet(coins) {
    return {
        coins,
        getCoinBalance() {
            return this.coins;
        },
        spendCoins(amount) {
            if (this.coins < amount) return false;
            this.coins -= amount;
            return true;
        }
    };
}

describe('SkinService', () => {
    it('기본 육각 쉽을 보유·장착한 상태로 시작한다', () => {
        const service = new SkinService({ storage: createStorage(), wallet: createWallet(0) });
        expect(service.getEquippedSkin().id).toBe('hexagon');
        const catalog = service.getCatalog();
        expect(catalog).toHaveLength(CORE_SKINS.length);
        expect(catalog[0]).toMatchObject({ id: 'hexagon', owned: true, equipped: true });
    });

    it('코인이 충분하면 구매하고 바로 장착하며 잔액이 차감된다', () => {
        const storage = createStorage();
        const wallet = createWallet(1000);
        const service = new SkinService({ storage, wallet });

        const result = service.buyAndEquip('triangle');

        expect(result.ok).toBe(true);
        expect(wallet.coins).toBe(700);
        expect(service.getEquippedSkin().id).toBe('triangle');

        // 새로고침(새 인스턴스) 후에도 보유·장착이 유지된다
        const restored = new SkinService({ storage, wallet });
        expect(restored.isOwned('triangle')).toBe(true);
        expect(restored.getEquippedSkin().id).toBe('triangle');
    });

    it('코인이 부족하면 구매하지 않고 장착도 바뀌지 않는다', () => {
        const wallet = createWallet(100);
        const service = new SkinService({ storage: createStorage(), wallet });

        const result = service.buyAndEquip('pentagon');

        expect(result).toMatchObject({ ok: false, reason: 'insufficient' });
        expect(wallet.coins).toBe(100);
        expect(service.isOwned('pentagon')).toBe(false);
        expect(service.getEquippedSkin().id).toBe('hexagon');
    });

    it('보유한 스킨은 다시 사지 않고 장착만 바꿀 수 있다', () => {
        const wallet = createWallet(1000);
        const service = new SkinService({ storage: createStorage(), wallet });
        service.buyAndEquip('triangle');

        expect(service.equip('hexagon')).toBe(true);
        expect(service.getEquippedSkin().id).toBe('hexagon');

        const result = service.buyAndEquip('triangle');
        expect(result.ok).toBe(true);
        expect(wallet.coins).toBe(700); // 중복 차감 없음
        expect(service.getEquippedSkin().id).toBe('triangle');
    });

    it('보유하지 않은 스킨 장착과 모르는 스킨 구매는 거부한다', () => {
        const service = new SkinService({ storage: createStorage(), wallet: createWallet(9999) });
        expect(service.equip('pentagon')).toBe(false);
        expect(service.buyAndEquip('nope')).toMatchObject({ ok: false, reason: 'unknown' });
    });

    it('깨진 저장값은 기본 상태로 복구한다', () => {
        const storage = createStorage();
        storage.setItem(STORAGE_KEYS.CORE_SKINS, '{"owned":["nope"],"equipped":"pentagon"}');
        const service = new SkinService({ storage, wallet: createWallet(0) });
        expect(service.getEquippedSkin().id).toBe('hexagon');
        expect(service.isOwned('hexagon')).toBe(true);
    });
});

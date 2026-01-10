import { describe, it, expect, vi, beforeEach } from 'vitest';
import ObjectPool from '../../..js/../js/ObjectPool.js';

describe('ObjectPool', () => {
    let createFn;
    let resetFn;
    let pool;

    beforeEach(() => {
        createFn = vi.fn(() => ({ id: Math.random() }));
        resetFn = vi.fn((obj, ...args) => {
            obj.resetProps = args;
        });
        pool = new ObjectPool(createFn, resetFn, 2, 5);
    });

    it('ì´ˆê¸° ?¬ì´ì¦ˆë§Œ??ê°ì²´ë¥??ì„±?´ì•¼ ?œë‹¤', () => {
        expect(createFn).toHaveBeenCalledTimes(2);
    });

    it('ê°ì²´ë¥?ê°€?¸ì˜¬ ??resetFn???¸ì¶œ?´ì•¼ ?œë‹¤', () => {
        const item = pool.get('arg1', 'arg2');
        expect(resetFn).toHaveBeenCalledWith(item, 'arg1', 'arg2');
    });

    it('?€??ë¹„ì–´?ˆìœ¼ë©??ˆë¡œ ?ì„±?´ì•¼ ?œë‹¤', () => {
        pool.get(); // 1ë²ˆì§¸ (ê¸°ì¡´)
        pool.get(); // 2ë²ˆì§¸ (ê¸°ì¡´)
        createFn.mockClear();

        const newItem = pool.get(); // 3ë²ˆì§¸ (?ˆë¡œ ?ì„±)
        expect(createFn).toHaveBeenCalledTimes(1);
    });

    it('ì¤‘ë³µ ë°˜í™˜??ë°©ì??´ì•¼ ?œë‹¤ (?„ìž¬ ?¤íŒ¨??ê²ƒìž„)', () => {
        const item = pool.get();
        pool.release(item);
        pool.release(item); // ì¤‘ë³µ ë°˜í™˜

        const first = pool.get();
        const second = pool.get();

        // ì¤‘ë³µ ë°˜í™˜???ˆìš©?˜ë©´ first?€ secondê°€ ê°™ì? ê°ì²´ê°€ ??
        expect(first).not.toBe(second);
    });

    it('ìµœë? ?¬ì´ì¦ˆë? ì´ˆê³¼?˜ì—¬ ë³´ê??˜ì? ?Šì•„???œë‹¤', () => {
        const items = Array.from({ length: 10 }, () => pool.get());
        items.forEach((item) => pool.release(item));

        expect(pool.pool.length).toBeLessThanOrEqual(5);
    });
});

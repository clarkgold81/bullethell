import { describe, it, expect, vi, beforeEach } from 'vitest';
import ObjectPool from './ObjectPool.js';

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

    it('초기 사이즈만큼 객체를 생성해야 한다', () => {
        expect(createFn).toHaveBeenCalledTimes(2);
    });

    it('객체를 가져올 때 resetFn을 호출해야 한다', () => {
        const item = pool.get('arg1', 'arg2');
        expect(resetFn).toHaveBeenCalledWith(item, 'arg1', 'arg2');
    });

    it('풀이 비어있으면 새로 생성해야 한다', () => {
        pool.get(); // 1번째 (기존)
        pool.get(); // 2번째 (기존)
        createFn.mockClear();

        const newItem = pool.get(); // 3번째 (새로 생성)
        expect(createFn).toHaveBeenCalledTimes(1);
    });

    it('중복 반환을 방지해야 한다 (현재 실패할 것임)', () => {
        const item = pool.get();
        pool.release(item);
        pool.release(item); // 중복 반환

        const first = pool.get();
        const second = pool.get();

        // 중복 반환이 허용되면 first와 second가 같은 객체가 됨
        expect(first).not.toBe(second);
    });

    it('최대 사이즈를 초과하여 보관하지 않아야 한다', () => {
        const items = Array.from({ length: 10 }, () => pool.get());
        items.forEach((item) => pool.release(item));

        expect(pool.pool.length).toBeLessThanOrEqual(5);
    });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ObjectPool } from '../../../js/utils/ObjectPool.js';

describe('ObjectPool Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        const factory = () => ({});
        const pool = new ObjectPool(factory, 5);
        expect(pool.logger).toBeDefined();
    });

    it('Pool이 비었을 때 get() 호출 시에도 정상적으로 객체를 생성해야 한다', () => {
        const factory = () => ({ id: 1 });
        const pool = new ObjectPool(factory, 0); // 초기 크기 0

        const item = pool.get();
        expect(item).toBeDefined();
        expect(item.id).toBe(1);
    });
});

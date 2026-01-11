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

    it('Pool이 비었을 때 get() 호출 시 Logger.log가 호출되어야 한다', () => {
        const factory = () => ({});
        const pool = new ObjectPool(factory, 1);
        const logSpy = vi.spyOn(pool.logger, 'log');

        // 초기 1개 소모
        pool.get();
        // 추가 요청하여 "Pool empty" 유도
        pool.get();

        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Pool empty'));
    });
});

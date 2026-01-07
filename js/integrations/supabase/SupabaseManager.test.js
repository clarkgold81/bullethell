import { describe, it, expect, vi, beforeEach } from 'vitest';
import SupabaseManager from './SupabaseManager.js';

describe('SupabaseManager - submitScore (Result Mapping)', () => {
    let manager;
    let mockClient;

    beforeEach(() => {
        mockClient = {
            rpc: vi.fn()
        };
        manager = new SupabaseManager();
        /** @type {any} */ (manager).client = mockClient;
    });

    it('RPC 결과가 standard naming(isNewRecord, rank, dailyRank)인 경우 올바르게 매핑해야 한다', async () => {
        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: true, rank: 5, dailyRank: 10 },
            error: null
        });

        const result = await manager.submitScore('user123', 100);
        expect(result.isNewRecord).toBe(true);
        expect(result.rank).toBe(5);
        expect(result.dailyRank).toBe(10);
    });

    it('RPC 결과가 없을 때 getUserEntry를 호출하여 백업해야 한다', async () => {
        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: true }, // rank, dailyRank 없음
            error: null
        });

        // getUserEntry mock
        vi.spyOn(manager, 'getUserEntry').mockImplementation((id, mode) => {
            if (mode === 'all') return Promise.resolve({ rank: 123 });
            if (mode === 'daily') return Promise.resolve({ rank: 42 });
            return Promise.resolve(null);
        });

        const result = await manager.submitScore('user123', 100);

        expect(manager.getUserEntry).toHaveBeenCalledWith('user123', 'all');
        expect(manager.getUserEntry).toHaveBeenCalledWith('user123', 'daily');
        expect(result.rank).toBe(123);
        expect(result.dailyRank).toBe(42);
        expect(result.isNewRecord).toBe(true);
    });
});

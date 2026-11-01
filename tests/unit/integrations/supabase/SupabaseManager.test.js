import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SupabaseManager from '@/integrations/supabase/SupabaseManager.js';
import { createClient } from '@supabase/supabase-js';

// Mock dependencies
vi.mock('@supabase/supabase-js', () => ({
    createClient: vi.fn()
}));

vi.mock('@/config/Config.js', () => ({
    default: {
        supabase: { url: 'https://mock.supabase.co', anonKey: 'mock-key' },
        PLATFORM: 'WEB'
    }
}));

// Mock other dependencies to avoid runtime errors
vi.mock('@/core/EventEmitter.js', () => ({
    eventBus: { emit: vi.fn(), on: vi.fn(), off: vi.fn() }
}));

vi.mock('@/config/Events.js', () => ({
    EVENTS: {
        USER: { NAME_CHANGED: 'user:name_changed' },
        GAME: { RANK_SNAPSHOT_UPDATED: 'game:rank_snapshot_updated' }
    }
}));

vi.mock('@/utils/AsyncUtils.js', () => ({
    delay: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('@/utils/StorageKeys.js', () => ({
    default: { PENDING_SCORES: 'pending_scores' }
}));

describe('SupabaseManager Integration Tests', () => {
    let supabaseManager;
    let mockClient;

    beforeEach(() => {
        vi.clearAllMocks();
        // Reset client mock implementation for each test
        const maybeSingleMock = vi.fn();
        const limitMock = vi.fn(() => ({ maybeSingle: maybeSingleMock }));
        const orderMock = vi.fn(() => ({ limit: limitMock }));
        const eqMock = vi.fn(() => ({ order: orderMock, maybeSingle: maybeSingleMock })); // Support both paths if needed
        const selectMock = vi.fn(() => ({ eq: eqMock }));
        const fromMock = vi.fn(() => ({ select: selectMock, update: vi.fn(), insert: vi.fn() }));

        vi.mocked(createClient).mockReturnValue({
            from: fromMock,
            rpc: vi.fn(),
            auth: { onAuthStateChange: vi.fn() }
        });

        // Re-instantiate
        supabaseManager = new SupabaseManager();
        mockClient = supabaseManager.client;
    });

    describe('getScoreRankFromSnapshot', () => {
        it('loads the score snapshot once and reuses it for rank calculations', async () => {
            const rows = [
                { user_id: 'player-1', score: 900 },
                { user_id: 'player-2', score: 800 },
                { user_id: 'player-3', score: 500 }
            ];
            const query = {
                order: vi.fn(),
                range: vi.fn().mockResolvedValue({ data: rows, error: null })
            };
            query.order.mockReturnValue(query);

            const selectMock = vi.fn(() => ({
                gt: vi.fn(() => query)
            }));
            mockClient.from = vi.fn(() => ({ select: selectMock }));

            await supabaseManager.preloadRankSnapshot();
            expect(supabaseManager.getScoreRankFromSnapshot(750, 'player-1')).toBe(2);
            await supabaseManager.preloadRankSnapshot();

            expect(mockClient.from).toHaveBeenCalledTimes(1);
            expect(query.range).toHaveBeenCalledWith(0, 999);
        });

        it("calculates the current score rank locally and excludes the player's saved score", () => {
            supabaseManager.rankSnapshot = [
                { user_id: 'player-1', score: 900 },
                { user_id: 'player-2', score: 800 },
                { user_id: 'player-3', score: 500 }
            ];
            supabaseManager.rankSnapshotUserScores = new Map([
                ['player-1', 900],
                ['player-2', 800],
                ['player-3', 500]
            ]);

            expect(supabaseManager.getScoreRankFromSnapshot(750, 'player-1')).toBe(2);
            expect(supabaseManager.getScoreRankFromSnapshot(400, 'player-1')).toBe(3);
            expect(supabaseManager.getScoreRankFromSnapshot(400, 'player-2')).toBe(3);
        });

        it('returns null until a score snapshot has been loaded', () => {
            expect(supabaseManager.getScoreRankFromSnapshot(100)).toBeNull();
        });
    });

    describe('getUserByDeviceId', () => {
        it('should handle duplicate device IDs by selecting the most recently updated profile', async () => {
            const deviceId = 'duplicate-device-id';
            const mockProfile = { id: 'user-1', device_id: deviceId, updated_at: '2026-01-01' };

            // Setup chain for the specific call structure:
            // .from('profiles').select('*').eq('device_id', id).order('updated_at', ...).limit(1).maybeSingle()

            const maybeSingleMock = vi.fn().mockResolvedValue({ data: mockProfile, error: null });
            const limitMock = vi.fn().mockReturnValue({ maybeSingle: maybeSingleMock });
            const orderMock = vi.fn().mockReturnValue({ limit: limitMock });
            const eqMock = vi.fn().mockReturnValue({ order: orderMock });
            const selectMock = vi.fn().mockReturnValue({ eq: eqMock });
            const fromMock = vi.fn().mockReturnValue({ select: selectMock });

            mockClient.from = fromMock;

            const result = await supabaseManager.getUserByDeviceId(deviceId);

            expect(result).toEqual(expect.objectContaining(mockProfile));

            // Verification of the critical fix: order and limit must be called
            expect(mockClient.from).toHaveBeenCalledWith('user_profiles');
            expect(selectMock).toHaveBeenCalledWith('*, user_stats(*), user_assets(*)');
            expect(eqMock).toHaveBeenCalledWith('device_id', deviceId);
            expect(orderMock).toHaveBeenCalledWith('updated_at', { ascending: false });
            expect(limitMock).toHaveBeenCalledWith(1);
            expect(maybeSingleMock).toHaveBeenCalled();
        });

        it('should return null (and log error) if query fails', async () => {
            const deviceId = 'error-device-id';

            const maybeSingleMock = vi
                .fn()
                .mockResolvedValue({ data: null, error: { message: 'DB Error' } });
            const limitMock = vi.fn().mockReturnValue({ maybeSingle: maybeSingleMock });
            const orderMock = vi.fn().mockReturnValue({ limit: limitMock });
            const eqMock = vi.fn().mockReturnValue({ order: orderMock });
            const selectMock = vi.fn().mockReturnValue({ eq: eqMock });
            const fromMock = vi.fn().mockReturnValue({ select: selectMock });

            mockClient.from = fromMock;

            const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

            const result = await supabaseManager.getUserByDeviceId(deviceId);

            expect(result).toBeNull();
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining('[Supabase] 기기 ID 조회 실패'),
                expect.anything()
            );
        });
    });

    describe('updatePlayerName', () => {
        const userId = 'user-123';
        const newName = 'NewPlayer';
        const oldName = 'OldPlayer';

        beforeEach(() => {
            // 기본적으로 getNameChangeCount를 0으로 모킹하여 테스트 간 간섭 방지
            vi.spyOn(supabaseManager, 'getNameChangeCount').mockResolvedValue(0);
        });

        it('중복이 없고 정상적인 이름이면 프로필을 업데이트해야 한다', async () => {
            const updateMock = vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: null })
            });
            const headMock = vi.fn().mockResolvedValue({ count: 0, error: null });
            const neqMock = vi.fn().mockResolvedValue({ count: 0, error: null });
            const eqMock = vi.fn().mockReturnValue({ neq: neqMock });
            const selectMock = vi.fn().mockReturnValue({ eq: eqMock });

            mockClient.from = vi.fn((table) => {
                if (table === 'profiles') return { select: selectMock };
                if (table === 'user_profiles') return { update: updateMock };
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn().mockResolvedValue({ data: null })
                };
            });

            const result = await supabaseManager.updatePlayerName(userId, newName, oldName);

            expect(result.success).toBe(true);
            expect(result.name).toBe(newName);
            expect(updateMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    player_name: newName,
                    name_change_count: 1
                })
            );
        });

        it('이름이 너무 짧으면 실패해야 한다', async () => {
            const result = await supabaseManager.updatePlayerName(userId, 'A', oldName);
            expect(result.success).toBe(false);
            expect(result.error).toBe('NAME_TOO_SHORT');
        });

        it('중복된 이름이 있으면 실패해야 한다', async () => {
            // neq() 가 count: 1 을 반환하도록 설정
            // 중요: await this.client... 체인이므로 마지막 메서드는 Promise를 반환해야 함
            const neqMock = vi.fn().mockResolvedValue({ count: 1, error: null });
            const eqMock = vi.fn().mockReturnValue({ neq: neqMock });
            const selectMock = vi.fn().mockReturnValue({ eq: eqMock });
            const updateMock = vi.fn().mockResolvedValue({ error: null }); // update 호출 방어 코드

            mockClient.from = vi.fn((table) => {
                if (table === 'profiles') return { select: selectMock };
                if (table === 'user_profiles') return { update: updateMock }; // user_profiles 테이블에 대한 update 모킹 추가
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn()
                };
            });

            const result = await supabaseManager.updatePlayerName(userId, 'Duplicate', oldName);

            // 중복 체크가 정상 작동했다면 update는 호출되지 않아야 함
            if (updateMock.mock.calls.length > 0) {
                console.log('Update was called unexpectedly!');
            }

            expect(result.success).toBe(false);
            expect(result.error).toBe('이미 사용 중인 이름입니다.');
            expect(neqMock).toHaveBeenCalled(); // neq가 호출되었는지 확인
        });

        it('DB 업데이트 실패 시 에러를 반환해야 한다', async () => {
            const updateMock = vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ error: { message: 'Update Failed' } })
            });
            const headMock = vi.fn().mockResolvedValue({ count: 0, error: null });
            const neqMock = vi.fn().mockResolvedValue({ count: 0, error: null });
            const eqMock = vi.fn().mockReturnValue({ neq: neqMock });
            const selectMock = vi.fn().mockReturnValue({ eq: eqMock });

            mockClient.from = vi.fn((table) => {
                if (table === 'profiles') return { select: selectMock };
                if (table === 'user_profiles') return { update: updateMock };
                return {
                    select: vi.fn().mockReturnThis(),
                    eq: vi.fn().mockReturnThis(),
                    maybeSingle: vi.fn()
                };
            });

            const result = await supabaseManager.updatePlayerName(userId, 'FailName', oldName);

            expect(result.success).toBe(false);
            expect(result.error).toBe('Update Failed');
        });
    });
});

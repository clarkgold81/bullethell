import { describe, it, expect, vi, beforeEach } from 'vitest';
import SupabaseManager from '../../../../js/integrations/supabase/SupabaseManager.js';

// Mock Config & EventBus & StorageKeys
vi.mock('../../../../js/config/Config.js', () => ({
    default: {
        supabase: { url: 'https://mock.supabase.co', anonKey: 'mock-key' }
    }
}));

vi.mock('../../../../js/core/EventEmitter.js', () => ({
    eventBus: { emit: vi.fn(), on: vi.fn() }
}));

vi.mock('../../../../js/utils/StorageKeys.js', () => ({
    default: { PLAYER_NAME: 'player_name' }
}));

vi.mock('../../../../js/services/PersistenceService.js', () => ({
    persistenceService: {
        setItem: vi.fn(),
        getItem: vi.fn(),
        syncFromServer: vi.fn()
    }
}));

describe('SupabaseManager - Local Name Priority', () => {
    let manager;
    let mockClient;

    beforeEach(() => {
        const queryBuilder = {};
        let isCountQuery = false;

        // 각 메서드를 queryBuilder에 할당하여 체이닝 및 결과 반환 가능하게 함
        queryBuilder.select = vi.fn().mockImplementation((projection, options) => {
            if (options && options.count) {
                isCountQuery = true;
            } else {
                isCountQuery = false;
            }
            return queryBuilder;
        });
        queryBuilder.filter = vi.fn().mockReturnValue(queryBuilder);
        queryBuilder.gt = vi.fn().mockReturnValue(queryBuilder);
        queryBuilder.order = vi.fn().mockReturnValue(queryBuilder);
        queryBuilder.limit = vi.fn().mockReturnValue(queryBuilder);
        queryBuilder.eq = vi.fn().mockReturnValue(queryBuilder);
        queryBuilder.maybeSingle = vi.fn().mockReturnValue(queryBuilder);

        // Promise 인터페이스 흉내 (await 대응)
        queryBuilder.then = function (resolve, reject) {
            if (isCountQuery) {
                resolve({ count: 5, error: null });
            } else {
                resolve({ data: [], error: null });
            }
        };

        mockClient = {
            from: vi.fn().mockReturnValue(queryBuilder),
            rpc: vi.fn()
        };

        // Initialize Manager
        manager = new SupabaseManager();
        manager.client = mockClient;

        // Mock Logger
        manager.setLogger({ log: vi.fn(), logError: vi.fn(), error: vi.fn() });
    });

    it('getLeaderboard should prioritize local profile name for current user', async () => {
        const currentUserId = 'user-123';
        const dbName = 'Old Name';
        const localName = 'New Name';

        // Setup Local Profile Cache
        manager.profile = {
            id: currentUserId,
            player_name: localName,
            score: 1000
        };

        // Mock DB Response
        const mockData = [
            {
                user_id: currentUserId,
                score: 1000,
                daily_score: 500,
                daily_updated_at: new Date().toISOString(),
                user_profiles: {
                    player_name: dbName
                }
            },
            {
                user_id: 'other-user',
                score: 800,
                daily_score: 400,
                daily_updated_at: new Date().toISOString(),
                user_profiles: {
                    player_name: 'Other User'
                }
            }
        ];

        // limit() 호출 시 반환될 값 설정
        const builder = mockClient.from();
        builder.limit.mockResolvedValue({ data: mockData, error: null });

        // Test 'all' mode
        // Note: 내부 구현에서 .gt('score', 0).order(...).limit(...) 순으로 호출됨
        const result = await manager.getLeaderboard(20, 'all', currentUserId);

        // Verify Current User Name
        const myEntry = result.find((item) => item.id === currentUserId);
        expect(myEntry).toBeDefined();
        expect(myEntry.isMe).toBe(true);
        expect(myEntry.name).toBe(localName); // Should be 'New Name'
        expect(myEntry.name).not.toBe(dbName);

        // Verify Other User Name
        const otherEntry = result.find((item) => item.id === 'other-user');
        expect(otherEntry).toBeDefined();
        expect(otherEntry.isMe).toBe(false);
        expect(otherEntry.name).toBe('Other User');
    });

    it('getUserEntry should prioritize local profile name for current user', async () => {
        const userId = 'user-123';
        const dbName = 'Old Name';
        const localName = 'New Name';

        // Setup Local Profile Cache
        manager.profile = {
            id: userId,
            player_name: localName,
            score: 1000,
            daily_score: 500
        };

        // Mock getUserProfile (which calls from('profiles').select().eq().maybeSingle())
        const mockProfileData = {
            id: userId,
            player_name: dbName, // DB returns old name
            user_stats: {
                score: 1000,
                daily_score: 500,
                daily_updated_at: new Date().toISOString()
            },
            user_assets: {
                shield_count: 5
            }
        };

        // getUserProfile 내부에서 호출되는 maybeSingle 결과 모킹
        // getUserEntry 내부에서 호출되는 countQuery 결과 모킹

        // 여기서는 from이 두 번 호출됨. 1. getUserProfile, 2. countQuery
        // mockClient.from.mockReturnValueOnce(profileBuilder).mockReturnValueOnce(countBuilder);
        // 방식으로 정교하게 제어하거나, builder 하나로 통합 처리.

        const builder = mockClient.from();

        // maybeSingle 결과 (프로필 조회용)
        builder.maybeSingle.mockResolvedValue({ data: mockProfileData, error: null });

        // select 모킹: getUserEntry에서 select 두번째 인자로 옵션 들어감
        // select('*', { count: 'exact', head: true })

        // 실제 구현에서는:
        // const { count, error } = await countQuery;
        // countQuery는 this.client.from().select().gt() 체인.

        const result = await manager.getUserEntry(userId, 'daily');

        expect(result).toBeDefined();
        expect(result.id).toBe(userId);
        expect(result.isMe).toBe(true);
        expect(result.name).toBe(localName); // Should be 'New Name'
        expect(result.name).not.toBe(dbName);
    });

    it('should use DB name if local profile is missing or mismatched', async () => {
        const userId = 'user-123';
        const dbName = 'DB Name Only';

        // No Local Profile
        manager.profile = null;

        // Mock DB Response
        const mockData = [
            {
                user_id: userId,
                score: 1000,
                daily_score: 1000,
                daily_updated_at: new Date().toISOString(),
                user_profiles: {
                    player_name: dbName
                }
            }
        ];

        const builder = mockClient.from();
        builder.limit.mockResolvedValue({ data: mockData, error: null });

        const result = await manager.getLeaderboard(20, 'all', userId);
        const myEntry = result.find((item) => item.id === userId);

        expect(myEntry).toBeDefined();
        expect(myEntry.name).toBe(dbName);
    });

    describe('getNameChangeCount', () => {
        it('should query user_profiles instead of profiles view', async () => {
            const userId = 'user-123';
            const mockData = { name_change_count: 5 };

            const builder = mockClient.from();
            builder.maybeSingle.mockResolvedValue({ data: mockData, error: null });

            const count = await manager.getNameChangeCount(userId);

            // Verify physical table is used
            expect(mockClient.from).toHaveBeenCalledWith('user_profiles');
            expect(mockClient.from).not.toHaveBeenCalledWith('profiles');
            expect(count).toBe(5);
        });

        it('should return 0 if data is null or error occurs', async () => {
            const builder = mockClient.from();
            builder.maybeSingle.mockResolvedValue({ data: null, error: null });

            let count = await manager.getNameChangeCount('user-123');
            expect(count).toBe(0);

            builder.maybeSingle.mockResolvedValue({ data: null, error: new Error('DB Error') });
            count = await manager.getNameChangeCount('user-123');
            expect(count).toBe(0);
        });
    });
});

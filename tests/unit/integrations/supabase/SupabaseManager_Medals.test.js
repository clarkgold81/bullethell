import { describe, it, expect, vi, beforeEach } from 'vitest';
import SupabaseManager from '@/integrations/supabase/SupabaseManager.js';
import { createClient } from '@supabase/supabase-js';

// Mock dependencies
vi.mock('@supabase/supabase-js', () => ({
    createClient: vi.fn()
}));

vi.mock('@/config/Config.js', () => ({
    default: {
        supabase: { url: 'https://mock.supabase.co', anonKey: 'mock-key' },
        PLATFORM: 'WEB',
        version: '1.2.0'
    }
}));

vi.mock('@/core/EventEmitter.js', () => ({
    eventBus: { emit: vi.fn(), on: vi.fn(), off: vi.fn() }
}));

vi.mock('@/config/Events.js', () => ({
    EVENTS: {
        USER: { NAME_CHANGED: 'user:name_changed' },
        ASSETS: { SHIELD_COUNT_CHANGED: 'assets:shield_count_changed' }
    }
}));

describe('SupabaseManager - Medals Loading Verification', () => {
    let supabaseManager;
    let mockClient;

    beforeEach(() => {
        vi.clearAllMocks();

        const fromMock = vi.fn().mockReturnThis();
        const selectMock = vi.fn().mockReturnThis();
        const orderMock = vi.fn().mockReturnThis();
        const limitMock = vi.fn().mockReturnThis();
        const gtMock = vi.fn().mockReturnThis();

        mockClient = {
            from: fromMock,
            select: selectMock,
            order: orderMock,
            limit: limitMock,
            gt: gtMock,
            auth: { onAuthStateChange: vi.fn() }
        };

        vi.mocked(createClient).mockReturnValue(mockClient);
        supabaseManager = new SupabaseManager();
    });

    it('should correctly parse medals in getLeaderboard', async () => {
        const mockData = [
            {
                user_id: 'user1',
                score: 100,
                daily_updated_at: new Date().toISOString(),
                user_profiles: {
                    player_name: 'Player 1',
                    gold_medals: 2,
                    silver_medals: 1,
                    bronze_medals: 0
                }
            }
        ];

        mockClient.limit.mockResolvedValue({ data: mockData, error: null });

        const result = await supabaseManager.getLeaderboard(20, 'all', 'user1');

        expect(result[0].medals).toEqual({
            gold: 2,
            silver: 1,
            bronze: 0
        });
        expect(result[0].isMe).toBe(true);
    });

    it('should handle missing medal columns gracefully for compatibility', async () => {
        const mockData = [
            {
                user_id: 'user2',
                score: 50,
                daily_updated_at: new Date().toISOString(),
                user_profiles: {
                    player_name: 'Old User'
                }
            }
        ];

        mockClient.limit.mockResolvedValue({ data: mockData, error: null });

        const result = await supabaseManager.getLeaderboard(20, 'all');

        expect(result[0].medals).toEqual({
            gold: 0,
            silver: 0,
            bronze: 0
        });
    });

    it('getUserEntry should also include medals', async () => {
        const mockProfile = {
            id: 'user1',
            player_name: 'Me',
            gold_medals: 5,
            silver_medals: 3,
            bronze_medals: 1,
            score: 500
        };

        const maybeSingleMock = vi.fn().mockResolvedValue({ data: mockProfile, error: null });
        mockClient.maybeSingle = maybeSingleMock;
        mockClient.eq = vi.fn().mockReturnThis();

        const result = await supabaseManager.getUserEntry('user1', 'all');

        expect(result.medals).toEqual({
            gold: 5,
            silver: 3,
            bronze: 1
        });
    });
});

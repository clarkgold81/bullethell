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
    EVENTS: { USER: { NAME_CHANGED: 'user:name_changed' } }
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

            expect(result).toEqual(mockProfile);

            // Verification of the critical fix: order and limit must be called
            expect(mockClient.from).toHaveBeenCalledWith('profiles');
            expect(selectMock).toHaveBeenCalledWith('*');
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
});

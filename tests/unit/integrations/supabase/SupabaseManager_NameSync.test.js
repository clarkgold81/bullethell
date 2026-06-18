import { describe, it, expect, vi, beforeEach } from 'vitest';
import SupabaseManager from '@/integrations/supabase/SupabaseManager.js';
import { createClient } from '@supabase/supabase-js';
import { persistenceService } from '@/services/PersistenceService.js';
import STORAGE_KEYS from '@/utils/StorageKeys.js';

// Mock dependencies
vi.mock('@supabase/supabase-js', () => ({
    createClient: vi.fn(() => ({
        from: vi.fn(),
        rpc: vi.fn(),
        auth: { onAuthStateChange: vi.fn() }
    }))
}));

vi.mock('@/config/Config.js', () => ({
    default: {
        supabase: { url: 'https://mock.supabase.co', anonKey: 'mock-key' },
        PLATFORM: 'WEB'
    }
}));

vi.mock('@/core/EventEmitter.js', () => ({
    eventBus: { emit: vi.fn(), on: vi.fn(), off: vi.fn() }
}));

vi.mock('@/config/Events.js', () => ({
    EVENTS: { USER: { NAME_CHANGED: 'user:name_changed' } }
}));

vi.mock('@/services/PersistenceService.js', () => ({
    persistenceService: { setItem: vi.fn(), getItem: vi.fn(), syncFromServer: vi.fn() }
}));

vi.mock('@/utils/StorageKeys.js', () => ({
    default: { PLAYER_NAME: 'player_name' }
}));

describe('SupabaseManager Name Synchronization', () => {
    let supabaseManager;
    let mockClient;

    beforeEach(() => {
        vi.clearAllMocks();
        supabaseManager = new SupabaseManager();
        mockClient = supabaseManager.client;

        // Initial profile mock
        supabaseManager.profile = {
            id: 'user-123',
            player_name: 'OldName',
            name: 'OldName',
            name_change_count: 0
        };
    });

    it('updatePlayerName 성공 시 로컬 캐시와 localStorage를 동기화해야 한다', async () => {
        const userId = 'user-123';
        const newName = 'NewName';
        const oldName = 'OldName';

        // getNameChangeCount mock
        vi.spyOn(supabaseManager, 'getNameChangeCount').mockResolvedValue(0);

        // Supabase client call chains mock
        const neqMock = vi.fn().mockResolvedValue({ count: 0, error: null });
        const eqMockForDup = vi.fn().mockReturnValue({ neq: neqMock });
        const selectMock = vi.fn().mockReturnValue({ eq: eqMockForDup });

        const eqMockForUpdate = vi.fn().mockResolvedValue({ error: null });
        const updateMock = vi.fn().mockReturnValue({ eq: eqMockForUpdate });

        mockClient.from = vi.fn((table) => {
            if (table === 'profiles') return { select: selectMock };
            if (table === 'user_profiles') return { update: updateMock };
            return {};
        });

        const result = await supabaseManager.updatePlayerName(userId, newName, oldName);

        // 1. Result Check
        expect(result.success).toBe(true);
        expect(result.name).toBe(newName);

        // 2. Local Cache Check
        expect(supabaseManager.profile.player_name).toBe(newName);
        expect(supabaseManager.profile.name).toBe(newName);
        expect(supabaseManager.profile.name_change_count).toBe(1);

        // 3. Persistence Check
        expect(persistenceService.setItem).toHaveBeenCalledWith('player_name', newName);
    });
});

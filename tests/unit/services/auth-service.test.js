import { describe, expect, it, vi } from 'vitest';

const mockSupabaseManager = {
    supabase: {
        auth: {
            onAuthStateChange: vi.fn(),
            getSession: vi.fn()
        }
    },
    ensureUserInitialized: vi.fn(),
    processPendingScores: vi.fn()
};

const mockStrategy = {
    login: vi.fn(),
    ensureBackendSession: vi.fn()
};

vi.mock('@/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: mockSupabaseManager
}));

vi.mock('@/services/auth/AuthFactory.js', () => ({
    AuthFactory: { create: vi.fn(() => mockStrategy) }
}));

vi.mock('@/config/Config.js', () => ({
    default: { PLATFORM: 'GOOGLE' }
}));

vi.mock('@/utils/LoggerFactory.js', () => ({
    LoggerFactory: { create: vi.fn(() => ({ log: vi.fn(), error: vi.fn(), warn: vi.fn() })) }
}));

vi.mock('@/services/PersistenceService.js', () => ({
    persistenceService: { clearAll: vi.fn() }
}));

const { default: authService } = await import('@/services/AuthService.js');

describe('AuthService score recovery', () => {
    it('로그인 완료 후 이전 점수 대기열을 재동기화한다', async () => {
        mockStrategy.login.mockResolvedValueOnce({ success: true, userId: 'user-1' });
        mockStrategy.ensureBackendSession.mockResolvedValueOnce(undefined);
        mockSupabaseManager.ensureUserInitialized.mockResolvedValueOnce({});
        mockSupabaseManager.processPendingScores.mockResolvedValueOnce(undefined);

        await authService.login();

        expect(mockSupabaseManager.processPendingScores).toHaveBeenCalledWith('user-1');
    });
});

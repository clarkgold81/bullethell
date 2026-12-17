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

beforeEach(() => {
    authService.loginPromise = null;
    authService.loginInProgress = false;
    authService.initializedUserId = null;
    authService.user = null;
    authService.isLoggedIn = false;
    mockStrategy.login.mockReset();
    mockStrategy.ensureBackendSession.mockReset();
    mockSupabaseManager.ensureUserInitialized.mockReset();
    mockSupabaseManager.processPendingScores.mockReset();
});

describe('AuthService score recovery', () => {
    it('로비 이후 요청하면 현재 유저의 이전 점수 대기열을 재동기화한다', async () => {
        mockStrategy.login.mockResolvedValueOnce({ success: true, userId: 'user-1' });
        mockStrategy.ensureBackendSession.mockResolvedValueOnce(undefined);
        mockSupabaseManager.ensureUserInitialized.mockResolvedValueOnce({});
        mockSupabaseManager.processPendingScores.mockResolvedValueOnce(undefined);

        await authService.login();
        await authService.processPendingScores();

        expect(mockSupabaseManager.processPendingScores).toHaveBeenCalledWith('user-1');
    });

    it('성공한 로그인/프로필 초기화를 연속 호출해도 한 번만 수행한다', async () => {
        mockStrategy.login.mockResolvedValue({ success: true, userId: 'user-1' });
        mockSupabaseManager.ensureUserInitialized.mockResolvedValue({ id: 'user-1' });

        const firstUser = await authService.login();
        const secondUser = await authService.login();

        expect(secondUser).toBe(firstUser);
        expect(mockStrategy.login).toHaveBeenCalledTimes(1);
        expect(mockSupabaseManager.ensureUserInitialized).toHaveBeenCalledTimes(1);
        expect(mockSupabaseManager.processPendingScores).not.toHaveBeenCalled();
    });
});

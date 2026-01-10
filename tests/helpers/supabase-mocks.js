/**
 * Supabase 테스트 Mock 유틸리티
 */

import { vi } from 'vitest';

/**
 * Supabase Client Mock 생성
 */
export const createSupabaseMock = () => ({
    auth: {
        getSession: vi.fn(),
        signInAnonymously: vi.fn(),
        onAuthStateChange: vi.fn(() => ({
            data: {
                subscription: {
                    unsubscribe: vi.fn()
                }
            }
        })),
        signOut: vi.fn(),
        getUser: vi.fn()
    },
    from: vi.fn(() => ({
        select: vi.fn().mockReturnThis(),
        insert: vi.fn().mockReturnThis(),
        update: vi.fn().mockReturnThis(),
        delete: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        single: vi.fn().mockReturnThis(),
        maybeSingle: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        rpc: vi.fn().mockReturnThis()
    })),
    rpc: vi.fn()
});

/**
 * SupabaseManager Mock 설정
 */
export const mockSupabaseManager = () => {
    const supabaseMock = createSupabaseMock();

    return {
        supabase: supabaseMock,
        ensureUserInitialized: vi.fn().mockResolvedValue({}),
        getUserProfile: vi.fn(),
        submitScore: vi.fn(),
        getLeaderboard: vi.fn(),
        profile: null,
        client: supabaseMock
    };
};

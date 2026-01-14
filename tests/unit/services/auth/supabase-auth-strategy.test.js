import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SupabaseAuthStrategy } from '@/services/auth/SupabaseAuthStrategy.js';
import { supabaseManager } from '@/integrations/supabase/SupabaseManager.js';

// Mock SupabaseManager
vi.mock('@/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        supabase: {
            auth: {
                getSession: vi.fn(),
                signInAnonymously: vi.fn(),
                signInWithOAuth: vi.fn(),
                updateUser: vi.fn()
            }
        },
        updateUserName: vi.fn(),
        deleteAccount: vi.fn()
    }
}));

/**
 * SupabaseAuthStrategy 유닛 테스트
 * Google 로그인 및 계정 연동 기능 테스트
 */
describe('SupabaseAuthStrategy - Google Auth', () => {
    let strategy;
    let mockLogger;
    let mockPopup;

    beforeEach(() => {
        vi.clearAllMocks();
        vi.useFakeTimers();

        // Mock Logger
        mockLogger = {
            log: vi.fn(),
            error: vi.fn(),
            warn: vi.fn()
        };

        // Mock window.open
        mockPopup = { closed: false, close: vi.fn() };
        vi.stubGlobal('open', vi.fn().mockReturnValue(mockPopup));
        vi.stubGlobal('location', { origin: 'http://localhost' });

        strategy = new SupabaseAuthStrategy(mockLogger);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    describe('loginWithGoogle', () => {
        it('Google OAuth 로그인을 시작해야 한다', async () => {
            // Given: Google OAuth 응답 모킹
            vi.mocked(supabaseManager.supabase.auth.signInWithOAuth).mockResolvedValue({
                data: { provider: 'google', url: 'https://accounts.google.com/...' },
                error: null
            });

            // Session success mock
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: { user: { id: 'google-user-id' } } },
                error: null
            });

            // When: Google 로그인 시도 (Promise 시작)
            const loginPromise = strategy.loginWithGoogle();

            // Simulate popup closing and interval checking
            await vi.advanceTimersByTimeAsync(500);
            mockPopup.closed = true; // 팝업 닫힘 시뮬레이션
            await vi.advanceTimersByTimeAsync(500); // Interval 트리거

            const result = await loginPromise;

            // Then: OAuth 호출 확인
            expect(supabaseManager.supabase.auth.signInWithOAuth).toHaveBeenCalledWith({
                provider: 'google',
                options: {
                    redirectTo: expect.any(String),
                    skipBrowserRedirect: true
                }
            });

            expect(result.success).toBe(true);
            expect(result.userId).toBe('google-user-id');
            expect(mockLogger.log).toHaveBeenCalledWith('Starting Google OAuth login in popup...');
        });

        it('Google OAuth 실패 시 에러를 던져야 한다', async () => {
            // Given: OAuth 실패 응답
            const mockError = new Error('OAuth failed');
            vi.mocked(supabaseManager.supabase.auth.signInWithOAuth).mockResolvedValue({
                data: null,
                error: mockError
            });

            // When & Then: 에러 발생 확인
            await expect(strategy.loginWithGoogle()).rejects.toThrow('OAuth failed');
            expect(mockLogger.error).toHaveBeenCalled();
        });
    });

    describe('linkGoogleAccount', () => {
        it('익명 계정에 Google 계정을 연동해야 한다', async () => {
            // Given: 현재 익명 세션 존재
            vi.mocked(supabaseManager.supabase.auth.getSession)
                .mockResolvedValueOnce({
                    data: {
                        session: {
                            user: { id: 'anon-user-123', is_anonymous: true }
                        }
                    }
                })
                .mockResolvedValueOnce({
                    // link success check
                    data: {
                        session: {
                            user: { id: 'anon-user-123', is_anonymous: false } // Linked (anon false)
                        }
                    }
                });

            // Google OAuth 리다이렉트 URL 반환
            vi.mocked(supabaseManager.supabase.auth.signInWithOAuth).mockResolvedValue({
                data: { provider: 'google', url: 'https://accounts.google.com/...' },
                error: null
            });

            // When: Google 계정 연동 시도
            const linkPromise = strategy.linkGoogleAccount();

            // Simulate popup closing
            await vi.advanceTimersByTimeAsync(500);
            mockPopup.closed = true;
            await vi.advanceTimersByTimeAsync(500);

            const result = await linkPromise;

            // Then: 연동 시도 확인
            expect(result.success).toBe(true);
            expect(mockLogger.log).toHaveBeenCalledWith(
                expect.stringContaining('Linking Google account')
            );
        });

        it('이미 Google 계정인 경우 연동을 거부해야 한다', async () => {
            // Given: 현재 Google 로그인 세션
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: {
                    session: {
                        user: {
                            id: 'google-user-123',
                            is_anonymous: false,
                            app_metadata: { provider: 'google' }
                        }
                    }
                }
            });

            // When & Then: 에러 발생 확인
            await expect(strategy.linkGoogleAccount()).rejects.toThrow('Already linked');
        });
    });

    describe('isAnonymous', () => {
        it('익명 사용자일 때 true를 반환해야 한다', async () => {
            // Given: 익명 세션
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: {
                    session: {
                        user: { id: 'anon-123', is_anonymous: true }
                    }
                }
            });

            // When
            const result = await strategy.isAnonymous();

            // Then
            expect(result).toBe(true);
        });

        it('Google 사용자일 때 false를 반환해야 한다', async () => {
            // Given: Google 세션
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: {
                    session: {
                        user: {
                            id: 'google-123',
                            is_anonymous: false,
                            app_metadata: { provider: 'google' }
                        }
                    }
                }
            });

            // When
            const result = await strategy.isAnonymous();

            // Then
            expect(result).toBe(false);
        });

        it('세션이 없을 때 true를 반환해야 한다', async () => {
            // Given: 세션 없음
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null }
            });

            // When
            const result = await strategy.isAnonymous();

            // Then
            expect(result).toBe(true);
        });
    });
});

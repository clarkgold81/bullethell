// @ts-nocheck - 테스트 파일의 Mock 객체는 완전한 타입 구현이 불필요함
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthManager } from '@/services/AuthManager.js';
import { supabaseManager } from '@/integrations/supabase/SupabaseManager.js';
import { getUserKeyForGame } from '@apps-in-toss/web-framework';
import CONFIG from '@/config/Config.js';
import { setupTossTest, teardownTossTest } from '@tests/helpers/toss-mocks.js';

vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    },
    default: vi.fn().mockImplementation(() => ({
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    }))
}));

// Mocks
vi.mock('@/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        supabase: {
            auth: {
                getSession: vi.fn(),
                signInAnonymously: vi.fn(),
                onAuthStateChange: vi.fn(),
                signOut: vi.fn()
            }
        },
        ensureUserInitialized: vi.fn().mockResolvedValue({}),
        deleteAccount: vi.fn().mockResolvedValue(true),
        updateUserName: vi.fn().mockResolvedValue(true),
        getNameChangeCount: vi.fn().mockResolvedValue(0)
    }
}));

vi.mock('@apps-in-toss/web-framework', () => ({
    getUserKeyForGame: vi.fn()
}));

vi.mock('@/config/Config.js', () => ({
    default: {
        // Getter를 mock 하기 위해 빈 객체 정의 후 spyOn 사용 예정
        PLATFORM: 'WEB'
    }
}));

describe('AuthManager.login() - Branching & Retry Logic', () => {
    let authManager;

    beforeEach(() => {
        vi.clearAllMocks();
        // Reset Singleton
        AuthManager.instance = null;

        // Mock window.AndroidDevice
        vi.stubGlobal('window', {
            AndroidDevice: {
                getDeviceId: vi.fn().mockReturnValue('mock-device-id')
            },
            location: {
                hostname: 'localhost'
            }
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    describe('TOSS Platform', () => {
        beforeEach(() => {
            // Getter mock
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('TOSS');

            // Mock window.TossGaming
            if (!global.window.TossGaming) global.window.TossGaming = {};
            global.window.TossGaming.getUserKeyForGame = vi.fn();
        });

        it('TOSS 플랫폼일 때 getUserKeyForGame을 호출해야 한다', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            const mockHash = 'toss-hash-123';
            vi.mocked(window.TossGaming.getUserKeyForGame).mockResolvedValue(mockHash);

            await authManager.login();

            expect(window.TossGaming.getUserKeyForGame).toHaveBeenCalled();
            expect(authManager.user.uid).toBe(mockHash);
            // TOSS 플랫폼은 deviceId를 사용하지 않음 (fetchDeviceId가 null 반환)
            expect(supabaseManager.ensureUserInitialized).toHaveBeenCalledWith(
                mockHash,
                null,
                undefined
            );
        });

        it('getUserKeyForGame이 실패할 경우 최대 3회 재시도해야 한다', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            vi.mocked(window.TossGaming.getUserKeyForGame).mockRejectedValue(
                new Error('Toss Error')
            );

            try {
                await authManager.login();
            } catch (e) {
                // Expected failure after retries
            }

            expect(window.TossGaming.getUserKeyForGame).toHaveBeenCalledTimes(3);
        });

        it('재시도 중 성공하면 즉시 중단하고 로그인 처리해야 한다', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            vi.mocked(window.TossGaming.getUserKeyForGame)
                .mockRejectedValueOnce(new Error('Fail 1'))
                .mockResolvedValueOnce('hash-after-retry');

            await authManager.login();

            expect(window.TossGaming.getUserKeyForGame).toHaveBeenCalledTimes(2);
            expect(authManager.user.uid).toBe('hash-after-retry');
        });

        it('getUserKeyForGame이 유효하지 않은 결과를 반환할 경우 로그인 실패 처리되어야 한다', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            vi.mocked(window.TossGaming.getUserKeyForGame).mockResolvedValue(null);

            await expect(authManager.login()).rejects.toThrow();

            expect(authManager.isLoggedIn).toBe(false);
            expect(authManager.user).toBeNull();
        });

        it('동시에 여러 번 login()을 호출해도 한 번만 수행되어야 한다 (Promise 재사용)', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            vi.mocked(window.TossGaming.getUserKeyForGame).mockImplementation(
                () => new Promise((resolve) => setTimeout(() => resolve('single-id'), 50))
            );

            const p1 = authManager.login();
            const p2 = authManager.login();
            const [r1, r2] = await Promise.all([p1, p2]);

            expect(window.TossGaming.getUserKeyForGame).toHaveBeenCalledTimes(1);
            expect(r1).toBe(r2);
        });
    });

    describe('GOOGLE / WEB Platform', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('GOOGLE');
        });

        it('GOOGLE 플랫폼일 때 기존 세션이 있으면 복구해야 한다', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            const mockUser = { id: 'existing-google-user', uid: 'existing-google-user' };
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue(
                {
                    data: { session: { user: mockUser } /** @type {any} */ },
                    error: null
                } /** @type {any} */
            );

            await authManager.login();

            expect(authManager.user.uid).toBe('existing-google-user');
            expect(supabaseManager.supabase.auth.signInAnonymously).not.toHaveBeenCalled();
            expect(supabaseManager.ensureUserInitialized).toHaveBeenCalled();
        });

        it('세션이 없으면 익명 로그인을 수행해야 한다 (WEB)', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');

            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue(
                {
                    data: { session: null },
                    error: null
                } /** @type {any} */
            );

            const mockUser = { id: 'new-anon-user' };
            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockResolvedValue(
                {
                    data: { user: mockUser /** @type {any} */, session: {} /** @type {any} */ },
                    error: null
                } /** @type {any} */
            );

            await authManager.login();

            expect(supabaseManager.supabase.auth.signInAnonymously).toHaveBeenCalled();
            expect(authManager.user.uid).toBe('new-anon-user');
            expect(supabaseManager.ensureUserInitialized).toHaveBeenCalled();
        });

        it('세션 복구 실패 시 신규 익명 로그인을 수행해야 한다', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('GOOGLE');

            // 세션 없음
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            // 신규 익명 로그인 성공
            const mockUser = { id: 'fallback-user' };
            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockResolvedValue({
                data: { user: mockUser, session: {} },
                error: null
            });

            await authManager.login();

            expect(supabaseManager.supabase.auth.getSession).toHaveBeenCalled();
            expect(supabaseManager.supabase.auth.signInAnonymously).toHaveBeenCalled();
            expect(authManager.user.uid).toBe('fallback-user');
        });

        it('Supabase 익명 로그인 실패 시 에러를 던져야 한다', async () => {
            AuthManager.instance = null;
            authManager = new AuthManager();

            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');

            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockResolvedValue({
                data: { user: null, session: null },
                error: { message: 'Anonymous sign in failed' }
            });

            await expect(authManager.login()).rejects.toThrow();
            expect(authManager.isLoggedIn).toBe(false);
        });
    });

    describe('세션 관리', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');
        });

        it('onAuthStateChange에서 TOKEN_REFRESHED 이벤트를 처리해야 한다', () => {
            // onAuthStateChange mock을 새로 설정
            let capturedCallback;
            const mockOnAuthStateChange = vi.fn((callback) => {
                capturedCallback = callback;
                return {
                    data: {
                        subscription: {
                            unsubscribe: vi.fn()
                        }
                    }
                };
            });

            supabaseManager.supabase.auth.onAuthStateChange = mockOnAuthStateChange;

            // 새로운 AuthManager 인스턴스 생성 (이제 콜백이 캡처됨)
            AuthManager.instance = null;
            const newAuthManager = new AuthManager();

            const refreshedUser = { id: 'refreshed-user-id' };

            // TOKEN_REFRESHED 이벤트 시뮬레이션
            capturedCallback('TOKEN_REFRESHED', {
                user: refreshedUser,
                access_token: 'new-token',
                refresh_token: 'new-refresh'
            });

            expect(newAuthManager.user.uid).toBe('refreshed-user-id');
            expect(newAuthManager.isLoggedIn).toBe(true);
        });

        it('SIGNED_OUT 이벤트 시 사용자 정보를 초기화해야 한다', () => {
            // onAuthStateChange mock을 새로 설정
            let capturedCallback;
            const mockOnAuthStateChange = vi.fn((callback) => {
                capturedCallback = callback;
                return {
                    data: {
                        subscription: {
                            unsubscribe: vi.fn()
                        }
                    }
                };
            });

            supabaseManager.supabase.auth.onAuthStateChange = mockOnAuthStateChange;

            // 새로운 AuthManager 인스턴스 생성
            AuthManager.instance = null;
            const newAuthManager = new AuthManager();

            // 먼저 로그인 상태 설정
            newAuthManager.user = { id: 'test-user', uid: 'test-user' };
            newAuthManager.isLoggedIn = true;

            // SIGNED_OUT 이벤트 시뮬레이션
            capturedCallback('SIGNED_OUT', null);

            expect(newAuthManager.user).toBeNull();
            expect(newAuthManager.isLoggedIn).toBe(false);
        });
    });

    describe('유틸리티 메서드', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');
            AuthManager.instance = null;
            authManager = new AuthManager();
        });

        it('getUserId()는 로그인 전에 null을 반환해야 한다', () => {
            expect(authManager.getUserId()).toBeNull();
        });

        it('getUserId()는 로그인 후 uid를 반환해야 한다', async () => {
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            const mockUser = { id: 'logged-in-user' };
            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockResolvedValue({
                data: { user: mockUser, session: {} },
                error: null
            });

            await authManager.login();

            expect(authManager.getUserId()).toBe('logged-in-user');
        });

        it('isTestUser()는 supabaseManager.profile.is_test 값을 반환해야 한다', () => {
            supabaseManager.profile = { is_test: true };
            expect(authManager.isTestUser()).toBe(true);

            supabaseManager.profile = { is_test: false };
            expect(authManager.isTestUser()).toBe(false);

            supabaseManager.profile = null;
            expect(authManager.isTestUser()).toBe(false);
        });
    });

    describe('계정 관리', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');
            AuthManager.instance = null;
            authManager = new AuthManager();

            // Mock global objects
            global.localStorage = {
                clear: vi.fn()
            };
            global.location = {
                reload: vi.fn()
            };
        });

        it('deleteAccount()는 로그아웃 후 localStorage를 지우고 리로드해야 한다', async () => {
            authManager.user = { id: 'test-user', uid: 'test-user' };

            const deleteAccountMock = vi.fn().mockResolvedValue(true);
            supabaseManager.deleteAccount = deleteAccountMock;

            await authManager.deleteAccount();

            expect(deleteAccountMock).toHaveBeenCalled();
            expect(global.localStorage.clear).toHaveBeenCalled();
            expect(global.location.reload).toHaveBeenCalled();
        });

        it('deleteAccount()는 로그인되지 않았으면 아무 작업도 하지 않아야 한다', async () => {
            authManager.user = null;

            const deleteAccountMock = vi.fn();
            supabaseManager.deleteAccount = deleteAccountMock;

            await authManager.deleteAccount();

            expect(deleteAccountMock).not.toHaveBeenCalled();
            expect(global.localStorage.clear).not.toHaveBeenCalled();
        });

        it('deleteAccount() 실패 시 에러를 던져야 한다', async () => {
            authManager.user = { id: 'test-user', uid: 'test-user' };

            const deleteAccountMock = vi.fn().mockRejectedValue(new Error('Sign out failed'));
            supabaseManager.deleteAccount = deleteAccountMock;

            await expect(authManager.deleteAccount()).rejects.toThrow('Sign out failed');
        });
    });

    describe('네트워크 오류 처리', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');
            AuthManager.instance = null;
            authManager = new AuthManager();
        });

        it('Supabase signInAnonymously 네트워크 오류 시 에러를 던져야 한다', async () => {
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockRejectedValue(
                new Error('Network error')
            );

            await expect(authManager.login()).rejects.toThrow('Network error');
            expect(authManager.isLoggedIn).toBe(false);
            expect(authManager.loginPromise).toBeNull(); // 재시도 가능하도록 초기화
        });

        it('Supabase 타임아웃 후 재시도 가능해야 한다', async () => {
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            // 첫 시도: 타임아웃
            vi.mocked(supabaseManager.supabase.auth.signInAnonymously)
                .mockRejectedValueOnce(new Error('Timeout'))
                .mockResolvedValueOnce({
                    data: { user: { id: 'retry-success' }, session: {} },
                    error: null
                });

            // 첫 시도 실패
            await expect(authManager.login()).rejects.toThrow('Timeout');
            expect(authManager.loginPromise).toBeNull();

            // 재시도 성공
            await authManager.login();
            expect(authManager.user.uid).toBe('retry-success');
        });
    });

    describe('deviceId 시나리오', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('GOOGLE');
            AuthManager.instance = null;
        });

        it('deviceId 획득 실패 시 null로 처리해야 한다', async () => {
            // AndroidDevice 없음, location은 있어야 함
            global.window = {
                AndroidDevice: null,
                location: {
                    hostname: 'test.com'
                }
            };

            const newAuthManager = new AuthManager();
            const deviceId = await newAuthManager.fetchDeviceId();

            // AndroidDevice가 없으므로 null 반환
            expect(deviceId).toBeNull();
        });

        it('TOSS 플랫폼은 deviceId를 사용하지 않아야 한다', async () => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('TOSS');

            const authManager = new AuthManager();
            const deviceId = await authManager.fetchDeviceId();

            expect(deviceId).toBeNull(); // TOSS는 deviceId 사용 안 함
        });
    });

    describe('동시성 이슈', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');
            AuthManager.instance = null;
            authManager = new AuthManager();

            // 이전 테스트에서 설정된 mock 초기화
            vi.mocked(supabaseManager.ensureUserInitialized).mockResolvedValue({});
        });

        it('WEB 플랫폼에서 동시 login() 호출 시 Promise 재사용', async () => {
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockImplementation(
                () =>
                    new Promise((resolve) =>
                        setTimeout(
                            () =>
                                resolve({
                                    data: { user: { id: 'concurrent-user' }, session: {} },
                                    error: null
                                }),
                            100
                        )
                    )
            );

            const promise1 = authManager.login();
            const promise2 = authManager.login();
            const promise3 = authManager.login();

            const [result1, result2, result3] = await Promise.all([promise1, promise2, promise3]);

            // 모두 같은 Promise 재사용
            expect(result1).toBe(result2);
            expect(result2).toBe(result3);
            expect(result1.uid).toBe('concurrent-user');

            // signInAnonymously는 한 번만 호출
            expect(supabaseManager.supabase.auth.signInAnonymously).toHaveBeenCalledTimes(1);
        });

        it('로그인 진행 중 deleteAccount() 호출 시 처리', async () => {
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockImplementation(
                () =>
                    new Promise((resolve) =>
                        setTimeout(
                            () =>
                                resolve({
                                    data: { user: { id: 'slow-login' }, session: {} },
                                    error: null
                                }),
                            200
                        )
                    )
            );

            const deleteAccountMock = vi.fn().mockResolvedValue(true);
            supabaseManager.deleteAccount = deleteAccountMock;

            global.localStorage = { clear: vi.fn() };
            global.location = { reload: vi.fn() };

            // 로그인 시작 (완료 전)
            const loginPromise = authManager.login();

            // 즉시 deleteAccount 호출
            await authManager.deleteAccount();

            // 로그인 완료 대기
            await loginPromise;

            // deleteAccount는 user가 없어서 실행 안 됨
            expect(deleteAccountMock).not.toHaveBeenCalled();
        });
    });

    describe('세션 만료 처리', () => {
        beforeEach(() => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');
            AuthManager.instance = null;
            authManager = new AuthManager();
        });

        it('만료된 세션으로 재접속 시 신규 로그인', async () => {
            const authManager = new AuthManager();

            // 만료된 세션 반환 (getSession은 성공하지만 세션이 null)
            vi.mocked(supabaseManager.supabase.auth.getSession).mockResolvedValue({
                data: { session: null },
                error: null
            });

            const mockUser = { id: 'new-session-user' };
            vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockResolvedValue({
                data: { user: mockUser, session: {} },
                error: null
            });

            await authManager.login();

            // 신규 익명 로그인 수행
            expect(supabaseManager.supabase.auth.signInAnonymously).toHaveBeenCalled();
            expect(authManager.user.uid).toBe('new-session-user');
        });

        it('TOKEN_REFRESHED 실패 후 재로그인', async () => {
            let capturedCallback;
            const mockOnAuthStateChange = vi.fn((callback) => {
                capturedCallback = callback;
                return {
                    data: {
                        subscription: {
                            unsubscribe: vi.fn()
                        }
                    }
                };
            });

            supabaseManager.supabase.auth.onAuthStateChange = mockOnAuthStateChange;

            AuthManager.instance = null;
            const authManager = new AuthManager();

            // 로그인 상태 설정
            authManager.user = { id: 'existing-user', uid: 'existing-user' };
            authManager.isLoggedIn = true;

            // TOKEN_REFRESHED 이벤트지만 세션이 null (갱신 실패)
            // loginPromise가 null이므로 else if 조건에 의해 user가 null이 됨
            capturedCallback('TOKEN_REFRESHED', null);

            // 세션이 null이고 loginPromise도 null이면 로그아웃 처리됨
            expect(authManager.user).toBeNull();
            expect(authManager.isLoggedIn).toBe(false);
        });
    });
});

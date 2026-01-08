import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthManager } from './AuthManager.js';
import { firebaseManager } from '../integrations/firebase/FirebaseManager.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import { signInAnonymously } from 'firebase/auth';
import { getUserKeyForGame } from '@apps-in-toss/web-framework';
import CONFIG from '../config/Config.js';

// Mocks
vi.mock('../integrations/firebase/FirebaseManager.js', () => ({
    firebaseManager: {
        auth: {
            currentUser: null
        }
    }
}));

vi.mock('../integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        ensureUserInitialized: vi.fn().mockResolvedValue({})
    }
}));

vi.mock('firebase/auth', () => ({
    signInAnonymously: vi.fn(),
    onAuthStateChanged: vi.fn()
}));

vi.mock('@apps-in-toss/web-framework', () => ({
    getUserKeyForGame: vi.fn()
}));

vi.mock('../config/Config.js', () => ({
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
        authManager = new AuthManager();

        // Mock window.AndroidDevice
        vi.stubGlobal('window', {
            AndroidDevice: {
                getDeviceId: vi.fn().mockReturnValue('mock-device-id')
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
        });

        it('TOSS 플랫폼일 때 getUserKeyForGame을 호출해야 한다', async () => {
            const mockHash = 'toss-hash-123';
            vi.mocked(getUserKeyForGame).mockResolvedValue({ type: 'HASH', hash: mockHash });

            await authManager.login();

            expect(getUserKeyForGame).toHaveBeenCalled();
            expect(authManager.user.uid).toBe(mockHash);
            expect(supabaseManager.ensureUserInitialized).toHaveBeenCalledWith(
                mockHash,
                'mock-device-id'
            );
        });

        it('getUserKeyForGame이 실패할 경우 최대 3회 재시도해야 한다', async () => {
            vi.mocked(getUserKeyForGame).mockRejectedValue(new Error('Toss Error'));

            try {
                await authManager.login();
            } catch (e) {
                // Expected failure after retries
            }

            expect(getUserKeyForGame).toHaveBeenCalledTimes(3);
        });

        it('재시도 중 성공하면 즉시 중단하고 로그인 처리해야 한다', async () => {
            vi.mocked(getUserKeyForGame)
                .mockRejectedValueOnce(new Error('Fail 1'))
                .mockResolvedValueOnce({ type: 'HASH', hash: 'hash-after-retry' });

            await authManager.login();

            expect(getUserKeyForGame).toHaveBeenCalledTimes(2);
            expect(authManager.user.uid).toBe('hash-after-retry');
        });

        it('getUserKeyForGame이 유효하지 않은 결과를 반환할 경우 로그인 실패 처리되어야 한다', async () => {
            vi.mocked(getUserKeyForGame).mockResolvedValue(null);

            await authManager.login();

            expect(authManager.isLoggedIn).toBe(false);
            expect(authManager.user).toBeNull();
        });

        it('동시에 여러 번 login()을 호출해도 한 번만 수행되어야 한다 (Promise 재사용)', async () => {
            vi.mocked(getUserKeyForGame).mockImplementation(
                () =>
                    new Promise((resolve) =>
                        setTimeout(() => resolve({ type: 'HASH', hash: 'single-id' }), 50)
                    )
            );

            const p1 = authManager.login();
            const p2 = authManager.login();
            const [r1, r2] = await Promise.all([p1, p2]);

            expect(getUserKeyForGame).toHaveBeenCalledTimes(1);
            expect(r1).toBe(r2);
        });
    });

    describe('GOOGLE / WEB Platform', () => {
        it('GOOGLE 플랫폼일 때 기존 세션이 있으면 복구해야 한다', async () => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('GOOGLE');
            // @ts-ignore
            firebaseManager.auth.currentUser = { uid: 'existing-google-user' };

            await authManager.login();

            expect(authManager.user.uid).toBe('existing-google-user');
            expect(signInAnonymously).not.toHaveBeenCalled();
            expect(supabaseManager.ensureUserInitialized).toHaveBeenCalled();
        });

        it('세션이 없으면 익명 로그인을 수행해야 한다 (WEB)', async () => {
            vi.spyOn(CONFIG, 'PLATFORM', 'get').mockReturnValue('WEB');
            // @ts-ignore
            firebaseManager.auth.currentUser = null;
            vi.mocked(signInAnonymously).mockResolvedValue(
                /** @type {any} */ ({
                    user: { uid: 'new-anon-user' }
                })
            );

            await authManager.login();

            expect(signInAnonymously).toHaveBeenCalled();
            expect(authManager.user.uid).toBe('new-anon-user');
            expect(supabaseManager.ensureUserInitialized).toHaveBeenCalled();
        });
    });
});

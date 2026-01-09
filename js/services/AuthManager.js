import { firebaseManager } from '../integrations/firebase/FirebaseManager.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getUserKeyForGame } from '@apps-in-toss/web-framework';
import CONFIG from '../config/Config.js';

/**
 * 인증 매니저
 * Firebase 및 Toss 인증을 통합 관리합니다.
 */
export class AuthManager {
    static instance = null;

    constructor() {
        if (AuthManager.instance) return AuthManager.instance;
        AuthManager.instance = this;
        this.loginPromise = null;
        this.user = null;
        this.isLoggedIn = false;

        onAuthStateChanged(firebaseManager.auth, (user) => {
            // Toss 환경에서는 Firebase Auth 상태 변화보다 직접 할당한 user 객체를 우선시할 수 있음
            // 다만 Firebase Auth도 병행 사용 가능성이 있으므로 유지
            if (user && !this.user) {
                this.user = user;
                this.isLoggedIn = true;
            }
        });

        // 기기 ID 미리 가져오기 시작
        this.deviceId = null;
        this.deviceIdPromise = this.fetchDeviceId();
    }

    /** 안드로이드 하이브리드 환경에서 기기 ID 가져오기 (독립 실행 가능) */
    async fetchDeviceId() {
        // Google 플랫폼(안드로이드 하이브리드)이 아니면 실행하지 않음
        if (CONFIG.PLATFORM !== 'GOOGLE') {
            return null;
        }

        // [Dev] 로컬 환경에서는 기기 ID 수집 건너뛰기
        const hostname = window.location.hostname;
        if (hostname === 'localhost' || hostname === '127.0.0.1') {
            return null;
        }

        if (this.deviceId) return this.deviceId;

        for (let i = 0; i < 5; i++) {
            const androidDevice = window['AndroidDevice'];
            // @ts-ignore
            if (androidDevice && typeof androidDevice.getDeviceId === 'function') {
                // @ts-ignore
                let id = androidDevice.getDeviceId();
                if (id === '') id = null;
                if (id) {
                    console.log(`[Auth] Android Device ID Detected (Attempt ${i + 1}):`, id);
                    this.deviceId = id;
                    return id;
                }
            }
            console.log(`[Auth] Waiting for AndroidDevice bridge... (Attempt ${i + 1}/5)`);
            await new Promise((r) => setTimeout(r, 150));
        }

        console.warn('[Auth] Android Device ID not detected after attempts');
        return null;
    }

    /** 로그인 수행 (플랫폼에 따라 분기) */
    async login() {
        if (this.loginPromise) return this.loginPromise;

        this.loginPromise = (async () => {
            try {
                // 이미 시작된 기기 ID 획득 프로세스 대기
                const deviceId = await this.deviceIdPromise;

                if (CONFIG.PLATFORM === 'TOSS') {
                    // 1. Toss 환경인 경우 getUserKeyForGame 시도
                    console.log('[Auth] Toss Platform detected. Starting silent identification...');
                    try {
                        let tossResult;
                        // [Retry Logic] 쿠키 싱크 문제(503) 완화를 위한 3회 재시도
                        for (let i = 0; i < 3; i++) {
                            try {
                                console.log(
                                    `[Auth] Attempting getUserKeyForGame (Try ${i + 1}/3)...`
                                );
                                tossResult = await getUserKeyForGame();
                                if (tossResult) {
                                    console.log(
                                        '[Auth] getUserKeyForGame raw result:',
                                        JSON.stringify(tossResult)
                                    );
                                    break;
                                }
                            } catch (retryErr) {
                                console.warn(
                                    `[Auth] Toss Login Retry ${i + 1}/3 failed with error:`,
                                    retryErr
                                );
                                if (i === 2) throw retryErr;
                                await new Promise((resolve) => setTimeout(resolve, 1000));
                            }
                        }

                        if (
                            tossResult &&
                            typeof tossResult === 'object' &&
                            'type' in tossResult &&
                            'hash' in tossResult
                        ) {
                            console.log(
                                '[Auth] Toss Hash Acquisition Success! Hash ID:',
                                tossResult.hash
                            );

                            // @ts-ignore
                            this.user = {
                                uid: tossResult.hash,
                                isAnonymous: true,
                                providerData: [],
                                delete: async () => {
                                    console.warn(
                                        '[Auth] Toss User cannot be deleted via Firebase Client'
                                    );
                                }
                            };
                            this.isLoggedIn = true;

                            console.log('[Auth] Initializing Supabase with Toss Hash...');
                            await supabaseManager.ensureUserInitialized(this.user.uid, deviceId);
                            console.log('[Auth] Toss Identification & Supabase Init Complete.');
                            return this.user;
                        } else {
                            console.warn(
                                '[Auth] Toss getUserKeyForGame returned invalid or empty result:',
                                tossResult
                            );
                        }
                    } catch (e) {
                        console.error('[Auth] Toss Silent Identification failed critically:', e);
                    }
                } else {
                    // 2. Google/WEB 환경 (Firebase 기반)
                    // 세션 복구 시도
                    const currentAuth = firebaseManager.auth;
                    if (currentAuth.currentUser) {
                        console.log('[Auth] Existing Firebase session found.');
                        this.user = currentAuth.currentUser;
                        this.isLoggedIn = true;
                        await supabaseManager.ensureUserInitialized(this.user.uid, deviceId);
                        return this.user;
                    }

                    // 익명 로그인 수행
                    const userCredential = await signInAnonymously(currentAuth);
                    this.user = userCredential.user;
                    this.isLoggedIn = true;

                    // Supabase 유저 초기화 (기기 ID 포함)
                    await supabaseManager.ensureUserInitialized(this.user.uid, deviceId);

                    return this.user;
                }
            } catch (error) {
                console.error('[Auth] 로그인 실패:', error);
                throw error;
            } finally {
                this.loginPromise = null;
            }
        })();

        return this.loginPromise;
    }

    /** 현재 유저 ID 반환 */
    getUserId() {
        return this.user ? this.user.uid : null;
    }

    /** 현재 유저가 테스트 유저인지 확인 */
    isTestUser() {
        return supabaseManager.profile?.is_test === true;
    }

    /**
     * 닉네임 변경 (UI -> AuthManager -> SupabaseManager)
     * @param {string} newName
     * @returns {Promise<{success: boolean, name?: string, error?: any}>}
     */
    async updateName(newName, oldName) {
        if (!this.user) return { success: false, error: 'Not logged in' };
        return await supabaseManager.updatePlayerName(this.user.uid, newName, oldName);
    }

    /**
     * 닉네임 변경 횟수 조회
     * @returns {Promise<number>} 변경 횟수 (기본 0)
     */
    async getNameChangeCount() {
        if (!this.user) return 0;
        return await supabaseManager.getNameChangeCount(this.user.uid);
    }

    /** 계정 삭제 및 로컬 데이터 초기화 */
    async deleteAccount() {
        if (!this.user) return;
        try {
            await this.user.delete();
            localStorage.clear();
            location.reload();
        } catch (error) {
            console.error('[Auth] 계정 삭제 실패:', error);
            throw error;
        }
    }
}

const authManager = new AuthManager();
export default authManager;

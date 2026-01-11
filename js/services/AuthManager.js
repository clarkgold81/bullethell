// @ts-nocheck - Supabase User 타입에 uid 속성을 동적으로 추가 (Firebase 호환성)
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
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

        // Supabase Auth 상태 감지
        supabaseManager.supabase.auth.onAuthStateChange((event, session) => {
            // Toss 환경은 자체 인증 방식을 사용하므로 Supabase Auth 상태 변화에 영향을 받지 않도록 함
            if (CONFIG.PLATFORM === 'TOSS') return;

            // 세션 이벤트 로깅 (디버깅용)
            if (import.meta.env.DEV) {
                console.log(`[Auth] Session Event: ${event}`, {
                    userId: session?.user?.id,
                    expiresIn: session?.expires_in
                        ? `${session.expires_in}초 (${Math.floor(session.expires_in / 60)}분)`
                        : 'N/A',
                    expiresAt: session?.expires_at
                        ? new Date(session.expires_at * 1000).toLocaleString()
                        : 'N/A',
                    hasRefreshToken: !!session?.refresh_token
                });
            }
            if (session?.user) {
                console.log('[Auth] Supabase Session Detected/Updated');
                const user = session.user;
                // Firebase 호환성을 위해 uid 속성 추가 (Supabase uses 'id')
                // @ts-ignore - Supabase User 타입에 uid 속성 동적 추가
                user.uid = user.id;
                this.user = user;
                this.isLoggedIn = true;
            } else if (!this.loginPromise) {
                // 로그인 진행 중이 아닐 때만 로그아웃 처리 (Toss 제외)
                this.user = null;
                this.isLoggedIn = false;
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

        for (let i = 0; i < 10; i++) {
            const androidDevice = window['AndroidDevice'];
            // @ts-ignore
            if (androidDevice && typeof androidDevice.getDeviceId === 'function') {
                // @ts-ignore
                let id = androidDevice.getDeviceId();
                // @ts-ignore
                let legacyId = null;
                if (typeof androidDevice.getLegacyDeviceId === 'function') {
                    // @ts-ignore
                    legacyId = androidDevice.getLegacyDeviceId();
                }

                if (id === '') id = null;
                if (legacyId === '') legacyId = null;

                if (id) {
                    const type = id.length === 64 ? 'MediaDrm Hash' : 'Legacy Android ID';
                    console.log(`[Auth] Device ID Detected (${type}, Attempt ${i + 1}):`, id);
                    if (legacyId) {
                        console.log(`[Auth] Legacy Device ID Detected:`, legacyId);
                    }

                    this.deviceId = id;
                    this.legacyDeviceId = legacyId;
                    return id;
                }
            }
            console.log(`[Auth] Waiting for AndroidDevice bridge... (Attempt ${i + 1}/10)`);
            await new Promise((r) => setTimeout(r, 200));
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

                            // @ts-ignore - Toss 사용자 객체 생성 (Firebase/Supabase 호환)
                            this.user = {
                                uid: tossResult.hash,
                                id: tossResult.hash,
                                isAnonymous: true,
                                providerData: [],
                                delete: async () => {
                                    console.warn(
                                        '[Auth] Toss User cannot be deleted via Client SDK'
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
                    // 2. Google/WEB 환경 (Supabase Auth 기반)
                    // 현재 세션 확인
                    const {
                        data: { session }
                    } = await supabaseManager.supabase.auth.getSession();

                    if (session?.user) {
                        console.log('[Auth] Existing Supabase session found.');
                        this.user = session.user;
                        // @ts-ignore - Supabase User 타입에 uid 속성 동적 추가
                        this.user.uid = this.user.id; // Compatibility
                        this.isLoggedIn = true;

                        // DB 초기화/동기화 (프로필이 없으면 deviceId로 복구 시도)
                        await supabaseManager.ensureUserInitialized(
                            this.user.uid,
                            deviceId,
                            this.legacyDeviceId
                        );
                        return this.user;
                    }

                    // 익명 로그인 수행
                    console.log('[Auth] Starting Supabase Anonymous Sign-In...');
                    const { data, error } = await supabaseManager.supabase.auth.signInAnonymously();

                    if (error) throw error;

                    this.user = data.user;
                    // @ts-ignore - Supabase User 타입에 uid 속성 동적 추가
                    this.user.uid = this.user.id; // Compatibility
                    this.isLoggedIn = true;

                    // Supabase 유저 초기화 (기기 ID 포함)
                    await supabaseManager.ensureUserInitialized(
                        this.user.uid,
                        deviceId,
                        this.legacyDeviceId
                    );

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
            // Supabase 로그아웃 (익명 계정인 경우 서버 삭제는 별도 RPC 필요하거나 자동 관리)
            // 현재 클라이언트 SDK에서는 deleteUser 불가 (Admin 권한 필요)
            // 로그아웃 처리 및 로컬 데이터 삭제로 갈음
            await supabaseManager.supabase.auth.signOut();

            localStorage.clear();
            location.reload();
        } catch (error) {
            console.error('[Auth] 계정 삭제(로그아웃) 실패:', error);
            throw error;
        }
    }
}

const authManager = new AuthManager();
export default authManager;

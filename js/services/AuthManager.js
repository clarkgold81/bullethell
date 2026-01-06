import { firebaseManager } from '../integrations/firebase/FirebaseManager.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import { signInAnonymously, onAuthStateChanged } from 'firebase/auth';

/**
 * 인증 매니저
 * Firebase 익명 로그인을 관리합니다.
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
            if (user) {
                this.user = user;
                this.isLoggedIn = true;
            } else {
                this.user = null;
                this.isLoggedIn = false;
            }
        });
    }

    /** 익명 로그인 수행 */
    async login() {
        if (this.loginPromise) return this.loginPromise;

        this.loginPromise = (async () => {
            try {
                // 안드로이드 하이브리드 환경에서 기기 ID 가져오기
                let deviceId = null;
                const androidDevice = window['AndroidDevice'];
                if (androidDevice && typeof androidDevice.getDeviceId === 'function') {
                    deviceId = androidDevice.getDeviceId();
                    console.log('[Auth] Android Device ID Detected:', deviceId);
                }

                const currentAuth = firebaseManager.auth;
                if (currentAuth.currentUser) {
                    this.user = currentAuth.currentUser;
                    this.isLoggedIn = true;

                    // Supabase 유저 초기화 (기기 ID 포함)
                    await supabaseManager.ensureUserInitialized(this.user.uid, deviceId);

                    return currentAuth.currentUser;
                }

                const userCredential = await signInAnonymously(currentAuth);
                this.user = userCredential.user;
                this.isLoggedIn = true;

                // Supabase 유저 초기화 (기기 ID 포함)
                // 만약 이 기기 ID로 이미 등록된 다른 유저가 있다면? (복구 로직은 supabaseManager 내에서 고도화 가능)
                await supabaseManager.ensureUserInitialized(this.user.uid, deviceId);

                return this.user;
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

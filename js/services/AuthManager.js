// @ts-nocheck
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import CONFIG from '../config/Config.js';
import { AuthFactory } from './auth/AuthFactory.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';

/**
 * 인증 매니저
 * Firebase 및 Toss 인증을 통합 관리합니다.
 * 전략 패턴을 적용하여 플랫폼별 인증 로직을 분리했습니다.
 */
export class AuthManager {
    static instance = null;

    constructor() {
        if (AuthManager.instance) return AuthManager.instance;
        AuthManager.instance = this;

        this.logger = LoggerFactory.create('AuthManager');
        this.strategy = AuthFactory.create();

        this.loginPromise = null;
        this.user = null;
        this.isLoggedIn = false;

        // Supabase Auth 상태 감지 (옵저버 패턴 - Supabase Strategy 사용 시 유용)
        if (CONFIG.PLATFORM !== 'TOSS') {
            supabaseManager.supabase.auth.onAuthStateChange((event, session) => {
                if (session?.user) {
                    this.logger.log('[Auth] Supabase Session Detected/Updated');
                    const user = session.user;
                    // Compatibility
                    // @ts-ignore
                    user.uid = user.id;
                    this.user = user;
                    this.isLoggedIn = true;
                } else if (!this.loginPromise) {
                    this.user = null;
                    this.isLoggedIn = false;
                }
            });
        }

        // 기기 ID 미리 가져오기 시작
        this.deviceId = null;
        this.deviceIdPromise = this.fetchDeviceId();
    }

    /** 안드로이드 하이브리드 환경에서 기기 ID 가져오기 */
    async fetchDeviceId() {
        if (CONFIG.PLATFORM !== 'GOOGLE') return null;

        // 개발 환경이면 스킵
        const hostname = window.location.hostname;
        if (hostname === 'localhost' || hostname === '127.0.0.1') return null;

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
                    this.logger.log(`Device ID Detected: ${id}`);
                    this.deviceId = id;
                    this.legacyDeviceId = legacyId;
                    return id;
                }
            }
            await new Promise((r) => setTimeout(r, 200));
        }
        this.logger.warn('Android Device ID not detected');
        return null;
    }

    /** 로그인 수행 (전략 패턴 위임) */
    async login() {
        if (this.loginPromise) return this.loginPromise;

        this.loginPromise = (async () => {
            try {
                // 1. 기기 ID 대기
                const deviceId = await this.deviceIdPromise;

                // 2. 전략을 통한 로그인 수행
                const result = await this.strategy.login();

                if (!result.success || !result.userId) {
                    throw new Error('Authentication strategy failed to return a valid user ID.');
                }

                this.logger.log(`Auth Strategy success. ID: ${result.userId}`);

                // 3. Supabase 유저 초기화 및 동기화 (공통 로직)
                await supabaseManager.ensureUserInitialized(
                    result.userId,
                    deviceId,
                    this.legacyDeviceId
                );

                // 4. 로컬 상태 업데이트
                this.user = {
                    uid: result.userId, // Compatibility
                    id: result.userId,
                    isAnonymous: true, // 전략에 따라 다를 수 있으나 현재는 익명 기반
                    providerData: []
                };
                this.isLoggedIn = true;

                this.logger.log('AuthManager login sequence completed.');
                return this.user;
            } catch (error) {
                this.logger.error('Login Process Failed:', error);
                throw error;
            } finally {
                this.loginPromise = null;
            }
        })();

        return this.loginPromise;
    }

    getUserId() {
        return this.user ? this.user.uid : null;
    }

    isTestUser() {
        return supabaseManager.profile?.is_test === true;
    }

    async updateName(newName, oldName) {
        if (!this.user) return { success: false, error: 'Not logged in' };
        // 전략이 지원하면 위임, 아니면 직접 Supabase 호출 (현재는 전략에 위임 가능)
        return await this.strategy.updateUserName(this.user.uid, newName);
    }

    async getNameChangeCount() {
        if (!this.user) return 0;
        return await supabaseManager.getNameChangeCount(this.user.uid);
    }

    async deleteAccount() {
        if (!this.user) return;
        try {
            await this.strategy.deleteAccount(this.user.uid);
            localStorage.clear();
            location.reload();
        } catch (error) {
            this.logger.error('Delete Account Failed:', error);
            throw error;
        }
    }
}

const authManager = new AuthManager();
export default authManager;

// @ts-nocheck
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import CONFIG from '../config/Config.js';
import { AuthFactory } from './auth/AuthFactory.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';
import { persistenceService } from './PersistenceService.js';

/**
 * 인증 매니저
 * Firebase 및 Toss 인증을 통합 관리합니다.
 * 전략 패턴을 적용하여 플랫폼별 인증 로직을 분리했습니다.
 */
export class AuthService {
    static instance = null;

    constructor() {
        if (AuthService.instance) return AuthService.instance;
        AuthService.instance = this;

        this.logger = LoggerFactory.create('AuthService');
        this.strategy = AuthFactory.create();

        this.loginPromise = null;
        this.loginInProgress = false;
        this.initializedUserId = null;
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
                    // @ts-ignore
                    user.isAnonymous = !!user.is_anonymous;
                    this.user = user;
                    this.isLoggedIn = true;
                    if (this.initializedUserId && this.initializedUserId !== user.id) {
                        this.initializedUserId = null;
                        this.loginPromise = null;
                    }
                } else {
                    this.user = null;
                    this.isLoggedIn = false;
                    this.initializedUserId = null;
                    if (!this.loginInProgress) this.loginPromise = null;
                }
            });
        }
    }

    /** 로그인 수행 (전략 패턴 위임) */
    async login() {
        // Bootstrapper와 화면 흐름 등 여러 진입점에서 호출되어도
        // 성공한 인증/프로필 초기화는 앱 세션 동안 한 번만 수행한다.
        if (this.initializedUserId && this.user?.uid === this.initializedUserId) {
            return this.user;
        }
        if (this.loginPromise) return this.loginPromise;

        this.loginInProgress = true;
        this.loginPromise = (async () => {
            try {
                // 전략을 통한 로그인 수행
                const result = await this.strategy.login();

                if (!result.success || !result.userId) {
                    throw new Error('Authentication strategy failed to return a valid user ID.');
                }

                this.logger.log(`Auth Strategy success. ID: ${result.userId}`);

                // Supabase 유저 초기화
                await this.strategy.ensureBackendSession?.();
                const deviceId = await this.fetchDeviceId();
                await supabaseManager.ensureUserInitialized(result.userId, deviceId);

                // 4. 로컬 상태 업데이트
                this.user = {
                    uid: result.userId, // Compatibility
                    id: result.userId,
                    isAnonymous: CONFIG.PLATFORM !== 'GOOGLE',
                    providerData: []
                };
                this.isLoggedIn = true;
                this.initializedUserId = result.userId;

                this.logger.log('AuthManager login sequence completed.');
                return this.user;
            } catch (error) {
                this.logger.error('Login Process Failed:', error);
                throw error;
            } finally {
                this.loginInProgress = false;
                // 실패는 다음 login() 호출에서 재시도할 수 있도록 해제한다.
                // 성공 시에는 완료 Promise를 유지해 동시/후속 호출을 합친다.
                if (!this.initializedUserId) this.loginPromise = null;
            }
        })();

        return this.loginPromise;
    }

    /** 로비 표시 이후 미전송 점수를 백그라운드에서 재동기화한다. */
    async processPendingScores() {
        const userId = this.initializedUserId;
        if (!userId) return;
        try {
            await supabaseManager.processPendingScores(userId);
        } catch (error) {
            this.logger.warn('Pending score sync deferred:', error);
        }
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
            persistenceService.clearAll();
            location.reload();
        } catch (error) {
            this.logger.error('Delete Account Failed:', error);
            throw error;
        }
    }

    /**
     * Google 로그인 시작
     */
    async loginWithGoogle() {
        return await this.strategy.loginWithGoogle();
    }

    /**
     * 익명 계정에 Google 계정 연동
     */
    async linkGoogleAccount() {
        return await this.strategy.linkGoogleAccount();
    }

    /**
     * 현재 인증 제공자 확인
     * @returns {Promise<'anonymous'|'google'|'toss'>}
     */
    async getAuthProvider() {
        try {
            // Toss 플랫폼은 항상 'toss' 반환
            if (CONFIG.PLATFORM === 'TOSS') {
                return 'toss';
            }

            // SupabaseAuthStrategy의 isAnonymous 메서드 사용
            const isAnon = await this.strategy.isAnonymous();
            return isAnon ? 'anonymous' : 'google';
        } catch (error) {
            this.logger.error('Failed to get auth provider:', error);
            return 'anonymous'; // 에러 시 익명으로 간주
        }
    }

    /**
     * 현재 세션 존재 여부 확인
     * @returns {Promise<boolean>}
     */
    async hasSession() {
        try {
            if (CONFIG.PLATFORM === 'TOSS') {
                return !!this.user; // TOSS는 user 객체 존재 여부
            }

            // Supabase 세션 확인
            const { data } = await supabaseManager.supabase.auth.getSession();
            if (CONFIG.PLATFORM === 'GOOGLE') {
                if (data?.session?.user) {
                    return data.session.user.is_anonymous !== true;
                }
                return !!(this.user && this.user.isAnonymous === false);
            }
            return !!data?.session;
        } catch (error) {
            this.logger.error('Failed to check session:', error);
            return false;
        }
    }

    /** 로거 주입 및 전략에 전달 */
    setLogManager(logManager) {
        this.logManager = logManager;
        if (this.strategy && typeof this.strategy.setLogManager === 'function') {
            this.strategy.setLogManager(logManager);
        }
    }

    /**
     * 기기 ID 가져오기
     * - Android Bridge를 통해 기기 고유 ID 획득
     * - 없는 경우 (웹/iOS) null 반환
     */
    async fetchDeviceId() {
        // TOSS 플랫폼은 deviceId 수집 안함
        if (CONFIG.PLATFORM === 'TOSS') {
            return null;
        }

        try {
            if (window.AndroidDevice && window.AndroidDevice.getDeviceId) {
                return window.AndroidDevice.getDeviceId();
            }
        } catch (error) {
            this.logger.warn('Failed to fetch device ID from Android bridge', error);
        }
        return null;
    }
}

const authService = new AuthService();
export default authService;

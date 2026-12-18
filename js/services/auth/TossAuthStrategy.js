import { getAnonymousKey } from '@apps-in-toss/web-framework';
import { AuthStrategy } from './AuthStrategy.js';
import { delay } from '../../utils/AsyncUtils.js';
import CONFIG from '../../config/Config.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { persistenceService } from '../../services/PersistenceService.js';

/**
 * TossAuthStrategy.js
 * Toss 플랫폼 인증 Strategy
 */
export class TossAuthStrategy extends AuthStrategy {
    constructor(logger) {
        super();
        this.logger = logger;
        this.logManager = null;
        this.MAX_RETRIES = 3; // [Modified] 3 -> 5회로 증가
        this.RETRY_DELAY = 1000; // [Modified] 1.0 -> 1.5초로 증가
    }

    /** LogManager 주입 (원격 로깅용) */
    setLogManager(logManager) {
        this.logManager = logManager;
    }

    /** ID 유효성 검사 (오염된 데이터 필터링) */
    _isValidId(id) {
        if (!id) return false;
        const s = String(id);
        if (s === '[object Object]' || s === 'undefined' || s === 'null' || s === '') return false;
        return true;
    }

    /**
     * Toss anonKey 로그인 (재시도 로직 포함)
     *
     * `getAnonymousKey()`는 로그인/약관 동의 없이 앱 사용자를 식별하는
     * 토스의 익명 사용자 키를 반환합니다. 응답의 `hash`가 서버 연동에
     * 사용하는 anonKey이며, 토스 계정 로그인이나 개인정보 동의를 요구하지
     * 않습니다.
     */
    async login() {
        let lastError = null;

        // [Added] 첫 시도 전 브리지 인젝션을 위한 초기 대기
        await delay(500);

        for (let attempt = 1; attempt <= this.MAX_RETRIES; attempt++) {
            try {
                this.logger.log(`Toss login attempt ${attempt}/${this.MAX_RETRIES}`);

                // [Enhanced Logging] SDK 상태 상세 기록
                const sdkState = {
                    hasTossGaming: typeof window['TossGaming'] !== 'undefined',
                    hasToss: typeof window['toss'] !== 'undefined',
                    hasTossUpper: typeof window['Toss'] !== 'undefined',
                    hasGetAnonymousKey: typeof getAnonymousKey === 'function',
                    userAgent: navigator.userAgent,
                    attempt
                };

                this.logManager?.log('AUTH_DEBUG', 'SDK_CHECK', sdkState);

                // 1. SDK를 통한 anonKey 조회 시도
                const response = await getAnonymousKey();
                let userId = null;

                if (typeof response === 'string') {
                    if (response !== 'ERROR' && response !== 'INVALID_CATEGORY') {
                        userId = response;
                    }
                } else if (response && typeof response === 'object') {
                    // [Improved] 린트 에러 방지를 위해 any 캐스팅 후 필드 추출 시도
                    // hash 필드(Toss SDK 표준 중 하나)를 최우선으로 체크
                    const res = /** @type {any} */ (response);
                    userId = res.hash || res.userKey || res.userId || res.id || res.user_id;
                }

                // [Added] 정밀 유효성 검증
                if (userId && this._isValidId(userId)) {
                    const finalUserId = String(userId);
                    this.logger.log(`Toss anonKey resolved: ${finalUserId}`);
                    this.logManager?.log('AUTH_DEBUG', 'LOGIN_SUCCESS', {
                        userId: finalUserId,
                        attempt
                    });

                    // [Added] 성공 시 로컬 스토리지에 백업
                    try {
                        persistenceService.setItem(STORAGE_KEYS.USER_ID, finalUserId);
                    } catch (e) {
                        // ignore storage error
                    }
                    return { success: true, userId: finalUserId };
                }

                this.logger.warn(
                    `Toss login attempt ${attempt} failed: invalid or filtered response`,
                    response
                );
                this.logManager?.log('AUTH_DEBUG', 'LOGIN_EMPTY', { attempt, response });

                // [Removed] mock ID fallback per user request
                lastError = new Error(`Toss login attempt ${attempt} failed: no userId`);
            } catch (error) {
                this.logger.error(`Toss login attempt ${attempt} failed with error`, error);
                this.logManager?.logError('LOGIN_FAIL_SDK', error, { attempt });

                lastError = error;
            }

            // 재시도 대기
            if (attempt < this.MAX_RETRIES) {
                await delay(this.RETRY_DELAY);
            }
        }

        // [Crucial Fallback] 모든 재시도 실패 시, 로컬 스토리지에서 복구 시도
        this.logger.warn('All SDK login attempts failed. Trying local recovery...');

        try {
            // 1. 명시적으로 저장된 USER_ID 확인
            const localUserId = persistenceService.getItem(STORAGE_KEYS.USER_ID);
            if (localUserId) {
                if (this._isValidId(localUserId)) {
                    this.logger.log(`Recovered userId from localStorage: ${localUserId}`);
                    return { success: true, userId: localUserId, isRecovered: true };
                } else {
                    // [Added] 오염된 데이터 발견 시 자동 삭제
                    this.logger.warn(`Deleting invalid userId from localStorage: ${localUserId}`);
                    persistenceService.setItem(STORAGE_KEYS.USER_ID, null);
                }
            }

            // 2. Supabase 세션에서 복구 시도
            const recoveredIdFromSession = persistenceService.recoverUserIdFromSession();
            if (recoveredIdFromSession && this._isValidId(recoveredIdFromSession)) {
                this.logger.log(`Recovered userId from Supabase session: ${recoveredIdFromSession}`);
                // 복구된 ID를 다시 USER_ID 키에 저장해둠
                persistenceService.setItem(STORAGE_KEYS.USER_ID, recoveredIdFromSession);
                return { success: true, userId: recoveredIdFromSession, isRecovered: true };
            }
        } catch (recoveryError) {
            this.logger.error('Local recovery failed', recoveryError);
        }

        this.logger.error('Toss login finally failed after retries and recovery', lastError);
        throw lastError || new Error('Toss login failed after all retries');
    }

    /**
     * 보안 정책상 RPC(submit_score 등)는 authenticated 롤만 실행 가능하므로
     * 토스 유저 ID와 별개로 Supabase 익명 세션을 확보한다.
     */
    async ensureBackendSession() {
        try {
            const client = supabaseManager.supabase.auth;
            const { data } = await client.getSession();
            if (data?.session) return true;

            const { error } = await client.signInAnonymously();
            if (error) throw error;
            return true;
        } catch (error) {
            this.logger.error('Failed to establish Supabase session for Toss', error);
            this.logManager?.logError('TOSS_BACKEND_SESSION_FAIL', error);
            return false;
        }
    }

    /**
     * 사용자 이름 업데이트 (Toss는 Supabase 사용)
     */
    async updateUserName(userId, newName) {
        try {
            await supabaseManager.updateUserName(userId, newName);
            return true;
        } catch (error) {
            this.logger.error('Failed to update user name', error);
            throw error;
        }
    }

    /**
     * 계정 삭제 (Toss는 Supabase 사용)
     */
    async deleteAccount(userId) {
        try {
            await supabaseManager.deleteAccount(userId);
            return true;
        } catch (error) {
            this.logger.error('Failed to delete account', error);
            throw error;
        }
    }
}

export default TossAuthStrategy;

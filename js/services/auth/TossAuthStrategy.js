import { getUserKeyForGame } from '@apps-in-toss/web-framework';
import { AuthStrategy } from './AuthStrategy.js';
import { delay } from '../../utils/AsyncUtils.js';
import CONFIG from '../../config/Config.js';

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
     * Toss getUserKeyForGame 로그인 (재시도 로직 포함)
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
                    hasGetUserKey:
                        typeof (window['TossGaming'] || window['toss'] || window['Toss'])
                            ?.getUserKeyForGame === 'function',
                    userAgent: navigator.userAgent,
                    attempt
                };

                this.logManager?.log('AUTH_DEBUG', 'SDK_CHECK', sdkState);

                // 1. SDK를 통한 ID 조회 시도
                const response = await getUserKeyForGame();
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
                    this.logger.log(`Toss login successful: ${finalUserId}`);
                    this.logManager?.log('AUTH_DEBUG', 'LOGIN_SUCCESS', {
                        userId: finalUserId,
                        attempt
                    });

                    // [Added] 성공 시 로컬 스토리지에 백업
                    try {
                        const { default: STORAGE_KEYS } =
                            await import('../../utils/StorageKeys.js');
                        localStorage.setItem(STORAGE_KEYS.USER_ID, finalUserId);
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
            const { default: STORAGE_KEYS } = await import('../../utils/StorageKeys.js');

            // 1. 명시적으로 저장된 USER_ID 확인
            const localUserId = localStorage.getItem(STORAGE_KEYS.USER_ID);
            if (localUserId) {
                if (this._isValidId(localUserId)) {
                    this.logger.log(`Recovered userId from localStorage: ${localUserId}`);
                    return { success: true, userId: localUserId, isRecovered: true };
                } else {
                    // [Added] 오염된 데이터 발견 시 자동 삭제
                    this.logger.warn(`Deleting invalid userId from localStorage: ${localUserId}`);
                    localStorage.removeItem(STORAGE_KEYS.USER_ID);
                }
            }

            // 2. Supabase 세션에서 복구 시도 (sb-<project-id>-auth-token)
            const sessionKeyPrefix = 'sb-';
            const sessionKeySuffix = '-auth-token';
            let recoveredIdFromSession = null;

            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith(sessionKeyPrefix) && key.endsWith(sessionKeySuffix)) {
                    try {
                        const sessionData = JSON.parse(localStorage.getItem(key));
                        const sessionId = sessionData?.user?.id;
                        if (sessionId && this._isValidId(sessionId)) {
                            recoveredIdFromSession = sessionId;
                            this.logger.log(
                                `Recovered userId from Supabase session: ${recoveredIdFromSession}`
                            );
                            break;
                        }
                    } catch (e) {
                        // ignore parsing error
                    }
                }
            }

            if (recoveredIdFromSession) {
                // 복구된 ID를 다시 USER_ID 키에 저장해둠
                localStorage.setItem(STORAGE_KEYS.USER_ID, recoveredIdFromSession);
                return { success: true, userId: recoveredIdFromSession, isRecovered: true };
            }
        } catch (recoveryError) {
            this.logger.error('Local recovery failed', recoveryError);
        }

        this.logger.error('Toss login finally failed after retries and recovery', lastError);
        throw lastError || new Error('Toss login failed after all retries');
    }

    /**
     * 사용자 이름 업데이트 (Toss는 Supabase 사용)
     */
    async updateUserName(userId, newName) {
        try {
            const { supabaseManager } =
                await import('../../integrations/supabase/SupabaseManager.js');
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
            const { supabaseManager } =
                await import('../../integrations/supabase/SupabaseManager.js');
            await supabaseManager.deleteAccount(userId);
            return true;
        } catch (error) {
            this.logger.error('Failed to delete account', error);
            throw error;
        }
    }
}

export default TossAuthStrategy;

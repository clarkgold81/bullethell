import CONFIG from '../config/Config.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import BaseSingleton from '../core/BaseSingleton.js';
import { Logger } from '../utils/Logger.js';

/**
 * LogManager.js
 * 클라이언트 로그를 중앙에서 관리하고 Supabase로 전송하는 매니저
 *
 * BaseSingleton을 상속받아 싱글톤으로 관리되며,
 * 내부 로깅은 표준 Logger를 사용합니다.
 */
export default class LogManager extends BaseSingleton {
    /**
     * @param {import('../core/Game.js').default} game
     */
    constructor(game) {
        super();
        if (this.initialized) return LogManager.instance;

        this.game = game;
        this.logger = new Logger('LogManager');
        this.errorCache = new Map(); // 에러 중복 체크용 캐시
        this.throttleLimit = 5; // 1분당 최대 전송 에러 수
        this.errorCount = 0;
        this.lastResetTime = Date.now();
        this.sessionId = this.generateSessionId();
        this.logBuffer = [];
        this.maxLogBufferSize = 200;
        // 인증/프로필 초기화 중 발생하는 정상적인 부트 로그는 새로고침마다
        // game_logs를 오염시키므로 로비 표시 전에는 DB로 전송하지 않는다.
        this.lobbyReady = false;

        // 1분마다 쓰로틀링 카운터 초기화
        setInterval(() => this.resetThrottle(), 60000);

        this.initialized = true;
        this.logger.log('LogManager Initialized', { sessionId: this.sessionId });
    }

    generateSessionId() {
        if (typeof crypto !== 'undefined' && crypto.randomUUID) {
            return crypto.randomUUID();
        }
        return 'sess_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    resetThrottle() {
        this.errorCount = 0;
        this.lastResetTime = Date.now();
        // 오래된 캐시 정리 (10분 지난 항목 제거)
        const now = Date.now();
        for (const [key, time] of this.errorCache) {
            if (now - time > 600000) this.errorCache.delete(key);
        }
    }

    _addToBuffer(level, category, message, payload) {
        const timestamp = new Date().toISOString();
        const logEntry = `[${timestamp}] [${level}] [${category}] ${message} ${payload ? JSON.stringify(payload) : ''}`;
        this.logBuffer.push(logEntry);
        if (this.logBuffer.length > this.maxLogBufferSize) {
            this.logBuffer.shift();
        }
    }

    getFormattedLogs() {
        return this.logBuffer.join('\n');
    }

    markLobbyReady() {
        this.lobbyReady = true;
    }

    /**
     * 일반 로그 전송
     * @param {string} category
     * @param {string} type
     * @param {object} payload
     */
    async log(category, type, payload = {}) {
        const isDev = import.meta.env.DEV;

        // 개발 환경이면 콘솔에도 출력 (Logger 사용)
        if (isDev) {
            this.logger.log(`${category}::${type}`, payload);
        }

        this._addToBuffer('INFO', category, type, payload);

        const isErrorLog =
            category === 'ERROR' ||
            type.endsWith('_FAIL') ||
            type.includes('ERROR') ||
            type.includes('CRITICAL');
        if (!this.lobbyReady && !isErrorLog) return;

        try {
            const user = /** @type {any} */ (this.game.authService?.user);
            const authenticatedId = user?.uid;

            // 유효한 유저 ID가 있더라도, 프로필 초기화가 완료되지 않았거나 초기화 관련 로그(START/RETRY/FAIL)인 경우
            // DB 외래키 제약조건(user_profiles 참조) 위반 방지를 위해 user_id를 null로 처리
            const isInitLog = type.startsWith('USER_INIT_');
            const isInitialized = this.game.supabaseManager?.profile !== null;

            const logUserId =
                authenticatedId && isInitialized && !isInitLog ? authenticatedId : null;
            const anonymousId = !logUserId
                ? 'anonymous-toss-' + this.sessionId.substring(0, 8)
                : null;

            let expiresAt = null;
            const expireDate = new Date();

            if (isDev) {
                if (category !== 'ERROR') {
                    expireDate.setDate(expireDate.getDate() + 3);
                    expiresAt = expireDate.toISOString();
                }
            } else {
                if (category === 'ERROR') {
                    expiresAt = null;
                } else {
                    expireDate.setDate(expireDate.getDate() + 90);
                    expiresAt = expireDate.toISOString();
                }
            }

            await supabaseManager.supabase
                .from('game_logs')
                .insert({
                    user_id: logUserId,
                    event_category: category,
                    event_type: type,
                    payload: Object.assign(
                        {
                            session_id: this.sessionId,
                            anonymous_id: anonymousId
                        },
                        payload
                    ),
                    client_version: CONFIG.version,
                    expires_at: expiresAt
                })
                .then(({ error }) => {
                    if (error) {
                        // 로그 전송 실패가 게임 흐름을 방해하지 않도록 에러만 기록
                        this.logger.error('Insert failed:', error.message);
                    }
                });
        } catch (e) {
            this.logger.warn('Failed to send log gracefully:', e);
        }
    }

    /**
     * 에러 로그 전송
     * @param {string} type
     * @param {Error|string} error
     * @param {object} extra
     */
    async logError(type, error, extra = {}) {
        let msg = '';
        let stack = '';

        if (error instanceof Error) {
            msg = error.message;
            stack = error.stack || '';
        } else if (error !== null && typeof error === 'object') {
            const errObj = /** @type {any} */ (error);
            msg = errObj.message || errObj.msg || JSON.stringify(errObj);
            stack = errObj.stack || (errObj.details ? `Details: ${errObj.details}` : '');
        } else {
            msg = String(error);
        }

        this._addToBuffer('ERROR', type, msg, { stack, ...extra });

        if (this.errorCache.has(msg)) {
            if (import.meta.env.DEV) this.logger.log(`Duplicate error suppressed: ${msg}`);
            return;
        }
        this.errorCache.set(msg, Date.now());

        if (this.errorCount >= this.throttleLimit) {
            if (import.meta.env.DEV) this.logger.warn('Error log throttled.');
            return;
        }
        this.errorCount++;

        await this.log('SYSTEM', type, {
            error_message: msg,
            stack_trace: stack,
            ...extra
        });
    }

    /**
     * 표준 Logger 호환을 위한 error 메서드 알리어스
     */
    async error(type, error, extra = {}) {
        return this.logError(type, error, extra);
    }

    /**
     * 표준 Logger 호환을 위한 warn 메서드 알리어스
     */
    async warn(category, type, payload = {}) {
        this._addToBuffer('WARN', category, type, payload);
        return this.log(category, type, payload);
    }
}

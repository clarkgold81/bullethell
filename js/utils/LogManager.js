import CONFIG from '../config/Config.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import BaseSingleton from '../core/BaseSingleton.js';
import { Logger } from './Logger.js';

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

        try {
            const user = this.game.authManager?.user;
            if (!user) return;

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
                    user_id: user.uid,
                    event_category: category,
                    event_type: type,
                    payload: Object.assign({ session_id: this.sessionId }, payload),
                    client_version: CONFIG.version,
                    expires_at: expiresAt
                })
                .then(({ error }) => {
                    if (error) {
                        this.logger.error('Insert failed:', {
                            code: error.code,
                            message: error.message,
                            details: error.details,
                            category,
                            type
                        });
                        throw error;
                    }
                });
        } catch (e) {
            this.logger.warn('Failed to send log:', e);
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
}

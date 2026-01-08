import CONFIG from '../config/Config.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import Game from '../core/Game.js';

/**
 * LogManager
 * 클라이언트 로그를 중앙에서 관리하고 Supabase로 전송하는 매니저
 * 중복 에러 필터링 및 쓰로틀링 기능 포함
 */
export default class LogManager {
    /**
     * @param {Game} game
     */
    constructor(game) {
        this.game = game;
        this.errorCache = new Map(); // 에러 중복 체크용 캐시 (Key: ErrorMsg, Value: Timestamp)
        this.throttleLimit = 5; // 1분당 최대 전송 에러 수
        this.errorCount = 0; // 현재 1분 간격 내 전송된 에러 수
        this.lastResetTime = Date.now();

        // 세션 ID 생성 (브라우저/탭 단위 고유 식별자)
        this.sessionId = this.generateSessionId();

        // 1분마다 쓰로틀링 카운터 초기화
        setInterval(() => this.resetThrottle(), 60000);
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
     * @param {string} category 'ECONOMY' | 'GAMEPLAY' | 'ERROR'
     * @param {string} type 'GAME_OVER', 'ITEM_PURCHASE' 등
     * @param {object} payload 추가 데이터
     */
    async log(category, type, payload = {}) {
        const isDev = import.meta.env.DEV;

        // 개발 환경이면 콘솔에도 출력
        if (isDev) {
            console.log(`[LogManager] ${category}::${type}`, payload);
        }

        try {
            const user = this.game.authManager?.user;
            if (!user) return; // 비로그인 유저는 로그 남기지 않음 (정책에 따라 변경 가능)

            // 만료일 설정 (DBA 정책)
            let expiresAt = null;
            const expireDate = new Date();

            if (isDev) {
                // 1. 개발/테스트 로그: 카테고리 상관없이 3일 (단, ERROR는 영구)
                if (category !== 'ERROR') {
                    expireDate.setDate(expireDate.getDate() + 3);
                    expiresAt = expireDate.toISOString();
                }
            } else {
                // 2. 상용(Production) 로그 정책
                if (category === 'ERROR') {
                    // 시스템 에러: 영구 보관 (장기 히스토리 추적)
                    expiresAt = null;
                } else {
                    // 일반 게임플레이 로그 (ECONOMY 포함): 90일 보관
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
                    payload: Object.assign({ session_id: this.sessionId }, payload), // session_id 순서 강제화
                    client_version: CONFIG.version, // CONFIG.version과 동기화
                    expires_at: expiresAt
                })
                .then(({ error }) => {
                    if (error) {
                        console.error('[LogManager] Insert failed:', {
                            code: error.code,
                            message: error.message,
                            details: error.details,
                            hint: error.hint,
                            category,
                            type
                        });
                        throw error;
                    }
                });
        } catch (e) {
            console.warn('[LogManager] Failed to send log:', e);
        }
    }

    /**
     * 에러 로그 전송 (중복 필터링 및 쓰로틀링 적용)
     * @param {string} type 에러 타입 (예: 'AD_LOAD_FAIL')
     * @param {Error|string} error 에러 객체 또는 메시지
     * @param {object} extra 추가 정보
     */
    async logError(type, error, extra = {}) {
        let msg = '';
        let stack = '';

        if (error instanceof Error) {
            msg = error.message;
            stack = error.stack || '';
        } else if (error !== null && typeof error === 'object') {
            // Supabase 에러 객체 등 일반 객체 형태인 경우
            const errObj = /** @type {any} */ (error);
            msg = errObj.message || errObj.msg || JSON.stringify(errObj);
            stack = errObj.stack || (errObj.details ? `Details: ${errObj.details}` : '');
        } else {
            msg = String(error);
        }

        // 1. 중복 필터링: 동일 에러 메시지는 10분 내 재전송 안함
        if (this.errorCache.has(msg)) {
            if (import.meta.env.DEV) console.log(`[LogManager] Duplicate error suppressed: ${msg}`);
            return;
        }
        this.errorCache.set(msg, Date.now());

        // 2. 쓰로틀링: 분당 전송량 제한
        if (this.errorCount >= this.throttleLimit) {
            if (import.meta.env.DEV) console.warn('[LogManager] Error log throttled.');
            return;
        }
        this.errorCount++;

        // 3. 샘플링 (옵션): 특정 에러는 10% 확률로만 로깅 등
        // if (type === 'AD_LOAD_FAIL' && Math.random() > 0.1) return;

        await this.log('SYSTEM', type, {
            error_message: msg,
            stack_trace: stack,
            ...extra
        });
    }
}

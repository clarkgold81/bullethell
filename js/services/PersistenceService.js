import STORAGE_KEYS from '../utils/StorageKeys.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';

/**
 * PersistenceService.js
 * 게임의 모든 로컬 데이터 영속성을 관리하는 전역 서비스입니다.
 * LocalStorage를 단일 진실의 원천(SSoT)으로 관리합니다.
 */
class PersistenceService {
    constructor() {
        this.logger = LoggerFactory.create('PersistenceService');

        // [Server-First] 핵심 데이터 메모리 캐시 (SSoT)
        this.cache = {
            bestScore: 0,
            shieldCount: 0,
            playCount: 0,
            playerName: ''
        };

        // 로컬 설정 전용 키 목록 (이 키들만 localStorage 사용 허용)
        this.LOCAL_ONLY_KEYS = [
            STORAGE_KEYS.BGM_ENABLED,
            STORAGE_KEYS.SFX_ENABLED,
            STORAGE_KEYS.CONSENT,
            STORAGE_KEYS.CONSENT_MARKETING,
            STORAGE_KEYS.PENDING_SCORES,
            STORAGE_KEYS.DEPLOYMENT_ID,
            STORAGE_KEYS.APP_VERSION,
            STORAGE_KEYS.USER_ID,
            STORAGE_KEYS.SKIP_RECOVERY,
            STORAGE_KEYS.ADMIN_BYPASS
        ];
    }

    /**
     * 특정 키의 데이터를 가져옵니다.
     * @param {string} key STORAGE_KEYS 중 하나
     * @param {any} defaultValue 값이 없을 경우 반환할 기본값
     * @returns {any}
     */
    getItem(key, defaultValue = null) {
        // [Server-First] 핵심 데이터는 캐시에서 먼저 조회
        if (!this.LOCAL_ONLY_KEYS.includes(key)) {
            const cacheKey = this._getCacheKeyFromStorageKey(key);
            if (cacheKey && this.cache[cacheKey] !== undefined) {
                return this.cache[cacheKey];
            }
        }

        try {
            const value = localStorage.getItem(key);
            if (value === null) return defaultValue;

            // JSON 파싱 시도
            try {
                return JSON.parse(value);
            } catch (e) {
                return value; // 단순 문자열인 경우
            }
        } catch (error) {
            this.logger.error(`Error reading key ${key}:`, error);
            return defaultValue;
        }
    }

    /**
     * 특정 키에 데이터를 저장합니다.
     * @param {string} key STORAGE_KEYS 중 하나
     * @param {any} value 저장할 값
     */
    setItem(key, value) {
        // [Server-First] 핵심 데이터는 메모리 캐시에만 저장 (localStorage 쓰기 금지)
        if (!this.LOCAL_ONLY_KEYS.includes(key)) {
            const cacheKey = this._getCacheKeyFromStorageKey(key);
            if (cacheKey) {
                // @ts-ignore: dynamic key access
                this.cache[cacheKey] = value;
                // [Sync] 서버 전용 데이터이므로 localStorage는 삭제하여 정리
                localStorage.removeItem(key);
                return;
            }
        }

        try {
            const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
            localStorage.setItem(key, stringValue);
        } catch (error) {
            this.logger.error(`Error writing key ${key}:`, error);
        }
    }

    /**
     * 핵심 데이터 한 번에 가져오기 (초기 로딩용)
     */
    getUserStats() {
        return {
            bestScore: this.cache.bestScore,
            shieldCount: this.cache.shieldCount,
            playCount: this.cache.playCount,
            playerName: this.cache.playerName
        };
    }

    /**
     * 최고 점수 갱신 체크 및 저장
     * @param {number} newScore
     * @returns {boolean} 최고 기록 경신 여부
     */
    updateBestScore(newScore) {
        const currentBest = this.getItem(STORAGE_KEYS.BEST_SCORE, 0);
        if (newScore > currentBest) {
            this.setItem(STORAGE_KEYS.BEST_SCORE, newScore);
            return true;
        }
        return false;
    }

    /**
     * 실드 개수 업데이트
     * @param {number} delta
     */
    addShields(delta) {
        const current = parseInt(this.getItem(STORAGE_KEYS.SHIELD_COUNT, 0));
        const next = Math.max(0, current + delta);
        this.setItem(STORAGE_KEYS.SHIELD_COUNT, next);
        return next;
    }

    /**
     * 서버 데이터를 로컬에 강제 동기화 (SSoT)
     * @param {Object} profile Supabase에서 받은 정규화된 프로필 데이터
     */
    syncFromServer(profile) {
        if (!profile) return;

        // 1. 먼저 로컬/메모리 데이터 정리 (Whitelist 제외 모든 데이터 삭제)
        // 이를 통해 로컬에 남아있던 부차적인 데이터들을 깨끗이 정리합니다.
        this.clearCoreData();

        this.logger.log('Applying server data to memory cache...', {
            score: profile.high_score,
            shields: profile.shield_count,
            plays: profile.play_count
        });

        // 2. 서버 데이터로 메모리 캐시 최신화
        if (typeof profile.high_score === 'number') {
            this.cache.bestScore = profile.high_score;
        }

        if (typeof profile.shield_count === 'number') {
            this.cache.shieldCount = profile.shield_count;
        }

        if (typeof profile.play_count === 'number') {
            this.cache.playCount = profile.play_count;
        }

        if (profile.player_name) {
            this.cache.playerName = profile.player_name;
        }

        // 기타 레거시/임시 키 추가 정리 (명시적)
        localStorage.removeItem(STORAGE_KEYS.MIGRATION_COMPLETE);
        localStorage.removeItem(STORAGE_KEYS.SKIP_RECOVERY);

        this.logger.log('Sync completed. SSoT enforced via memory cache.');
    }

    /**
     * 코어 데이터 초기화 (로그아웃 또는 초기화 시 사용)
     * Whitelist(LOCAL_ONLY_KEYS + Supabase 토큰)를 제외한 모든 로컬 데이터를 삭제합니다.
     */
    clearCoreData() {
        // 1. 메모리 캐시 초기화
        this.cache = {
            bestScore: 0,
            shieldCount: 0,
            playCount: 0,
            playerName: ''
        };

        // 2. LocalStorage 한방에 정리 (Whitelist 기반)
        const keysToKeep = [...this.LOCAL_ONLY_KEYS];

        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            // Whitelist에 없고, Supabase 인증 토큰(sb-)이 아닌 경우에만 삭제
            if (key && !keysToKeep.includes(key) && !key.startsWith('sb-')) {
                localStorage.removeItem(key);
                i--; // 삭제 후 인덱스 보정
            }
        }

        this.logger.log('Core data cleared from memory and storage (Whitelist preserved)');
    }

    /**
     * 모든 데이터 초기화 (계정 삭제 시 사용)
     */
    clearAll() {
        this.cache = {
            bestScore: 0,
            shieldCount: 0,
            playCount: 0,
            playerName: ''
        };
        localStorage.clear();
        this.logger.log('All persistence data cleared');
    }

    /**
     * Supabase 세션에서 userId 복구 시도 (sb-<project-id>-auth-token)
     * @returns {string|null}
     */
    recoverUserIdFromSession() {
        const sessionKeyPrefix = 'sb-';
        const sessionKeySuffix = '-auth-token';

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (key && key.startsWith(sessionKeyPrefix) && key.endsWith(sessionKeySuffix)) {
                    try {
                        const sessionData = JSON.parse(localStorage.getItem(key));
                        const sessionId = sessionData?.user?.id;
                        if (sessionId) return sessionId;
                    } catch (e) {
                        // ignore parsing error
                    }
                }
            }
        } catch (error) {
            this.logger.error('Failed to recover userId from session storage', error);
        }
        return null;
    }

    /**
     * StorageKey를 내부 캐시 키로 변환
     * @private
     */
    _getCacheKeyFromStorageKey(key) {
        switch (key) {
            case STORAGE_KEYS.BEST_SCORE:
                return 'bestScore';
            case STORAGE_KEYS.SHIELD_COUNT:
                return 'shieldCount';
            case STORAGE_KEYS.PLAY_COUNT:
                return 'playCount';
            case STORAGE_KEYS.PLAYER_NAME:
                return 'playerName';
            default:
                return null;
        }
    }

    /**
     * 플레이 횟수 증가
     */
    incrementPlayCount() {
        const current = this.getItem(STORAGE_KEYS.PLAY_COUNT, 0);
        this.setItem(STORAGE_KEYS.PLAY_COUNT, current + 1);
    }
}

export const persistenceService = new PersistenceService();
export default persistenceService;

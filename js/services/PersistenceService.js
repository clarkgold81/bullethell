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
            STORAGE_KEYS.CONSENT_MARKETING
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

        this.logger.log('Syncing from server data (Memory ONLY)...', {
            score: profile.high_score,
            shields: profile.shield_count,
            plays: profile.play_count
        });

        // 1. 최고 점수 (high_score)
        if (typeof profile.high_score === 'number') {
            this.cache.bestScore = Math.max(this.cache.bestScore, profile.high_score);
            localStorage.removeItem(STORAGE_KEYS.BEST_SCORE);
        }

        // 2. 실드 개수 (shield_count)
        if (typeof profile.shield_count === 'number') {
            this.cache.shieldCount = profile.shield_count;
            localStorage.removeItem(STORAGE_KEYS.SHIELD_COUNT);
        }

        // 3. 플레이 횟수 (play_count)
        if (typeof profile.play_count === 'number') {
            this.cache.playCount = Math.max(this.cache.playCount, profile.play_count);
            localStorage.removeItem(STORAGE_KEYS.PLAY_COUNT);
        }

        // 4. 플레이어 이름 (player_name)
        if (profile.player_name) {
            this.cache.playerName = profile.player_name;
            localStorage.removeItem(STORAGE_KEYS.PLAYER_NAME);
        }

        // 기타 localStorage 핵심 데이터 정리
        localStorage.removeItem(STORAGE_KEYS.PENDING_SCORES);
        localStorage.removeItem(STORAGE_KEYS.MIGRATION_COMPLETE);

        this.logger.log('Sync completed. Local core storage cleared.');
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

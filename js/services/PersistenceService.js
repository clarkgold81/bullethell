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
    }

    /**
     * 특정 키의 데이터를 가져옵니다.
     * @param {string} key STORAGE_KEYS 중 하나
     * @param {any} defaultValue 값이 없을 경우 반환할 기본값
     * @returns {any}
     */
    getItem(key, defaultValue = null) {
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
            bestScore: this.getItem(STORAGE_KEYS.BEST_SCORE, 0),
            shieldCount: this.getItem(STORAGE_KEYS.SHIELD_COUNT, 0),
            playCount: this.getItem(STORAGE_KEYS.PLAY_COUNT, 0),
            playerName: this.getItem(STORAGE_KEYS.PLAYER_NAME, '')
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
        const current = this.getItem(STORAGE_KEYS.SHIELD_COUNT, 0);
        this.setItem(STORAGE_KEYS.SHIELD_COUNT, Math.max(0, current + delta));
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

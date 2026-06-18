import { describe, it, expect, beforeEach, vi } from 'vitest';
import { persistenceService } from '@/services/PersistenceService.js';
import STORAGE_KEYS from '@/utils/StorageKeys.js';

describe('PersistenceService', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
    });

    describe('기본 데이터 관리', () => {
        it('값을 저장하고 JSON 객체로 가져올 수 있어야 함', () => {
            const testData = { foo: 'bar', count: 42 };
            persistenceService.setItem(STORAGE_KEYS.PLAYER_NAME, testData);

            const result = persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME);
            expect(result).toEqual(testData);
            expect(typeof result).toBe('object');
        });

        it('데이터가 없을 경우 기본값을 반환해야 함', () => {
            const result = persistenceService.getItem(STORAGE_KEYS.BEST_SCORE, 100);
            expect(result).toBe(100);
        });

        it('getUserStats가 핵심 데이터들을 한 번에 반환해야 함', () => {
            persistenceService.setItem(STORAGE_KEYS.BEST_SCORE, 500);

            const stats = persistenceService.getUserStats();
            expect(stats.bestScore).toBe(500);
            expect(stats.playCount).toBe(0); // 기본값
        });
    });

    describe('비즈니스 로직 검증 (TDD)', () => {
        it('updateBestScore: 기존보다 높은 점수일 때만 갱신되어야 함', () => {
            persistenceService.setItem(STORAGE_KEYS.BEST_SCORE, 100);

            // 1. 낮은 점수 시도
            const lowRes = persistenceService.updateBestScore(50);
            expect(lowRes).toBe(false);
            expect(persistenceService.getItem(STORAGE_KEYS.BEST_SCORE)).toBe(100);

            // 2. 높은 점수 시도
            const highRes = persistenceService.updateBestScore(200);
            expect(highRes).toBe(true);
            expect(persistenceService.getItem(STORAGE_KEYS.BEST_SCORE)).toBe(200);
        });


        it('incrementPlayCount: 호출 시마다 플레이 횟수가 1씩 증가해야 함', () => {
            persistenceService.incrementPlayCount();
            expect(persistenceService.getItem(STORAGE_KEYS.PLAY_COUNT)).toBe(1);

            persistenceService.incrementPlayCount();
            expect(persistenceService.getItem(STORAGE_KEYS.PLAY_COUNT)).toBe(2);
        });
    });
});

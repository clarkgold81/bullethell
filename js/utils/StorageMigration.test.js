import { describe, test, expect, beforeEach, vi } from 'vitest';
import { migrateStorage } from './StorageMigration.js';

/**
 * StorageMigration 유닛 테스트
 */
describe('StorageMigration', () => {
    // LocalStorage Mocking
    const localStorageMock = (() => {
        let store = {};
        return {
            getItem: vi.fn((key) => store[key] || null),
            setItem: vi.fn((key, value) => {
                store[key] = value.toString();
            }),
            removeItem: vi.fn((key) => {
                delete store[key];
            }),
            clear: vi.fn(() => {
                store = {};
            }),
            getStore: () => store
        };
    })();

    // 브라우저 환경의 localStorage를 Mock으로 교체
    vi.stubGlobal('localStorage', localStorageMock);

    beforeEach(() => {
        localStorageMock.clear();
        vi.clearAllMocks();
    });

    test('마이그레이션 후 특정 키들이 제거되어야 한다', () => {
        // Given: 구형 데이터 설정
        localStorage.setItem('flash_dodge_daily_best_score', '100');
        localStorage.setItem('flash_dodge_play_count', '5');
        localStorage.setItem('keep_me', 'important');

        // When: 마이그레이션 실행
        migrateStorage();

        // Then: 구형 키는 제거되고, 유지해야 할 키는 남아있어야 함
        expect(localStorage.getItem('flash_dodge_daily_best_score')).toBeNull();
        expect(localStorage.getItem('flash_dodge_play_count')).toBeNull();
        expect(localStorage.getItem('keep_me')).toBe('important');

        // 마이그레이션 플래그 설정 확인
        expect(localStorage.getItem('flash_dodge_storage_v2_migrated')).toBe('true');
    });

    test('이미 마이그레이션 된 경우 다시 실행되지 않아야 한다', () => {
        // Given: 이미 완료된 상태
        localStorage.setItem('flash_dodge_storage_v2_migrated', 'true');
        localStorage.setItem('flash_dodge_daily_best_score', '200'); // 원래는 지워져야 할 것

        // When: 마이그레이션 실행
        migrateStorage();

        // Then: 이미 완료되었으므로 로직이 스킵되어 키가 남아있어야 함
        expect(localStorage.getItem('flash_dodge_daily_best_score')).toBe('200');
    });
});

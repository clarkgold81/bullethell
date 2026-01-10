import { describe, test, expect, beforeEach, vi } from 'vitest';
import { migrateStorage } from '../../..js/../js/StorageMigration.js';

/**
 * StorageMigration ? ë‹› ?ŒìŠ¤??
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

    // ë¸Œë¼?°ì? ?˜ê²½??localStorageë¥?Mock?¼ë¡œ êµì²´
    vi.stubGlobal('localStorage', localStorageMock);

    beforeEach(() => {
        localStorageMock.clear();
        vi.clearAllMocks();
    });

    test('ë§ˆì´ê·¸ë ˆ?´ì…˜ ???¹ì • ?¤ë“¤???œê±°?˜ì–´???œë‹¤', () => {
        // Given: êµ¬í˜• ?°ì´???¤ì •
        localStorage.setItem('flash_dodge_daily_best_score', '100');
        localStorage.setItem('flash_dodge_play_count', '5');
        localStorage.setItem('keep_me', 'important');

        // When: ë§ˆì´ê·¸ë ˆ?´ì…˜ ?¤í–‰
        migrateStorage();

        // Then: êµ¬í˜• ?¤ëŠ” ?œê±°?˜ê³ , ? ì??´ì•¼ ???¤ëŠ” ?¨ì•„?ˆì–´????
        expect(localStorage.getItem('flash_dodge_daily_best_score')).toBeNull();
        expect(localStorage.getItem('flash_dodge_play_count')).toBeNull();
        expect(localStorage.getItem('keep_me')).toBe('important');

        // ë§ˆì´ê·¸ë ˆ?´ì…˜ ?Œë˜ê·??¤ì • ?•ì¸
        expect(localStorage.getItem('flash_dodge_storage_v2_migrated')).toBe('true');
    });

    test('?´ë? ë§ˆì´ê·¸ë ˆ?´ì…˜ ??ê²½ìš° ?¤ì‹œ ?¤í–‰?˜ì? ?Šì•„???œë‹¤', () => {
        // Given: ?´ë? ?„ë£Œ???íƒœ
        localStorage.setItem('flash_dodge_storage_v2_migrated', 'true');
        localStorage.setItem('flash_dodge_daily_best_score', '200'); // ?ë˜??ì§€?Œì ¸????ê²?

        // When: ë§ˆì´ê·¸ë ˆ?´ì…˜ ?¤í–‰
        migrateStorage();

        // Then: ?´ë? ?„ë£Œ?˜ì—ˆ?¼ë?ë¡?ë¡œì§???¤í‚µ?˜ì–´ ?¤ê? ?¨ì•„?ˆì–´????
        expect(localStorage.getItem('flash_dodge_daily_best_score')).toBe('200');
    });
});

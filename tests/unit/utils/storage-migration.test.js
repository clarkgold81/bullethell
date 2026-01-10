import { describe, test, expect, beforeEach, vi } from 'vitest';
import { migrateStorage } from '@/utils/StorageMigration.js';

vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    },
    default: vi.fn().mockImplementation(() => ({
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    }))
}));


/**
 * StorageMigration ??�� ??��??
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

    // ���???? ??��??localStorage??Mock??�� ��ü
    vi.stubGlobal('localStorage', localStorageMock);

    beforeEach(() => {
        localStorageMock.clear();
        vi.clearAllMocks();
    });

    test('���̱׷�??�� ????�� ??��????��??��????��', () => {
        // Given: ���� ??��????��
        localStorage.setItem('flash_dodge_daily_best_score', '100');
        localStorage.setItem('flash_dodge_play_count', '5');
        localStorage.setItem('keep_me', 'important');

        // When: ���̱׷�??�� ??��
        migrateStorage();

        // Then: ���� ??�� ??��??��, ??????�� ????�� ??��??��????
        expect(localStorage.getItem('flash_dodge_daily_best_score')).toBeNull();
        expect(localStorage.getItem('flash_dodge_play_count')).toBeNull();
        expect(localStorage.getItem('keep_me')).toBe('important');

        // ���̱׷�??�� ??��????�� ??��
        expect(localStorage.getItem('flash_dodge_storage_v2_migrated')).toBe('true');
    });

    test('???? ���̱׷�??�� ??��� ??�� ??��???? ??��????��', () => {
        // Given: ???? ??��????��
        localStorage.setItem('flash_dodge_storage_v2_migrated', 'true');
        localStorage.setItem('flash_dodge_daily_best_score', '200'); // ??��??��??��??????

        // When: ���̱׷�??�� ??��
        migrateStorage();

        // Then: ???? ??��??��??????����????ŵ??�� ???? ??��??��????
        expect(localStorage.getItem('flash_dodge_daily_best_score')).toBe('200');
    });
});



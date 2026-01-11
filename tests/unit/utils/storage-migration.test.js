import { describe, it, expect, vi, beforeEach } from 'vitest';
import { StorageMigration } from '../../../js/utils/StorageMigration.js';

describe('StorageMigration Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // localStorage 모킹 (실제 환경이 아니므로)
        const localStorageMock = (function () {
            let store = {};
            return {
                getItem: vi.fn((key) => store[key] || null),
                setItem: vi.fn((key, value) => {
                    store[key] = value.toString();
                }),
                clear: vi.fn(() => {
                    store = {};
                }),
                removeItem: vi.fn((key) => {
                    delete store[key];
                })
            };
        })();
        Object.defineProperty(window, 'localStorage', { value: localStorageMock });
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        const migration = new StorageMigration();
        expect(migration.logger).toBeDefined();
        expect(migration.logger.className).toBe('StorageMigration');
    });

    it('migrate 호출 시 성공 로그가 Logger를 통해 기록되어야 한다', () => {
        const migration = new StorageMigration();
        const logSpy = vi.spyOn(migration.logger, 'log');

        migration.migrate();

        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Starting storage migration'));
    });
});

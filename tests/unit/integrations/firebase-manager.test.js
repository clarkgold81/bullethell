import { describe, it, expect, vi, beforeEach } from 'vitest';
import FirebaseManager from '../../../js/integrations/firebase/FirebaseManager.js';
import BaseSingleton from '../../../js/core/BaseSingleton.js';

// Firebase SDK 모킹
vi.mock('firebase/app', () => ({
    initializeApp: vi.fn(),
    getApps: vi.fn(() => [])
}));
vi.mock('firebase/auth', () => ({
    getAuth: vi.fn()
}));
vi.mock('firebase/analytics', () => ({
    getAnalytics: vi.fn()
}));

describe('FirebaseManager Refactoring', () => {
    let firebaseManager;

    beforeEach(() => {
        vi.clearAllMocks();
        // 싱글톤 상태 초기화를 위해 static 속성 직접 리셋 (테스트용)
        FirebaseManager.instance = null;
        firebaseManager = new FirebaseManager();
    });

    it('BaseSingleton을 상속받아야 한다', () => {
        expect(firebaseManager).toBeInstanceOf(BaseSingleton);
    });

    it('싱글톤 인스턴스로 관리되어야 한다', () => {
        const instance1 = new FirebaseManager();
        const instance2 = new FirebaseManager();
        expect(instance1).toBe(instance2);
    });

    it('생성 시 Logger가 올바르게 초기화되어야 한다', () => {
        expect(firebaseManager.logger).toBeDefined();
        expect(firebaseManager.logger.className).toBe('FirebaseManager');
    });
});

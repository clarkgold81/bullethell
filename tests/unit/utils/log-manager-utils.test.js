import { describe, it, expect, vi, beforeEach } from 'vitest';

// 1. vi.hoisted를 사용하여 모킹될 객체를 미리 정의 (호이스팅 문제 해결)
const mocks = vi.hoisted(() => {
    const mockInsert = vi.fn(() => Promise.resolve({ error: null }));
    const mockFrom = vi.fn(() => ({ insert: mockInsert }));
    return {
        insert: mockInsert,
        from: mockFrom
    };
});

// 2. 모듈 모킹
vi.mock('../../../js/config/Config.js', () => ({
    default: {
        version: '1.0.0',
        PLATFORM: 'WEB'
    }
}));

vi.mock('../../../js/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        supabase: {
            from: mocks.from,
            auth: {
                onAuthStateChange: vi.fn() // 테스트에서 사용되지 않더라도 정의 필요
            }
        }
    }
}));

// Game.js 모킹
vi.mock('../../../js/core/Game.js', () => {
    return {
        default: class MockGame {}
    };
});

// 테스트 대상 임포트
import LogManager from '../../../js/utils/LogManager.js';
import BaseSingleton from '../../../js/core/BaseSingleton.js';

describe('Utils/LogManager Refactoring', () => {
    let logManager;
    let gameMock;

    beforeEach(() => {
        vi.clearAllMocks();
        LogManager.instance = null;

        gameMock = {
            authManager: {
                user: { uid: 'test-user-id' }
            }
        };

        logManager = new LogManager(gameMock);
    });

    it('BaseSingleton을 상속받아야 한다', () => {
        expect(logManager).toBeInstanceOf(BaseSingleton);
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        expect(logManager.logger).toBeDefined();
        expect(logManager.logger.className).toBe('LogManager');
    });

    it('log 호출 시 Supabase insert가 호출되어야 한다', async () => {
        await logManager.log('TEST_CATEGORY', 'TEST_TYPE', { foo: 'bar' });

        expect(mocks.insert).toHaveBeenCalledWith(
            expect.objectContaining({
                user_id: 'test-user-id',
                event_category: 'TEST_CATEGORY',
                event_type: 'TEST_TYPE',
                client_version: '1.0.0'
            })
        );
    });
});

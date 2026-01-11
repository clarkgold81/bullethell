import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoggerFactory } from '../../../js/utils/LoggerFactory.js';

// LoggerFactory 모킹
vi.mock('../../../js/utils/LoggerFactory.js', () => ({
    LoggerFactory: {
        create: vi.fn((className) => ({
            className,
            log: vi.fn(),
            warn: vi.fn(),
            error: vi.fn()
        }))
    }
}));

// ShieldManager는 BaseManager를 상속받으므로 BaseManager도 모킹 필요 가능성 있음.
// 하지만 여기선 동적 import로 실제 클래스를 로드하되, 상위 클래스가 Logger를 생성하는지 확인.
// BaseManager는 이미 리팩토링되었으므로 LoggerFactory를 사용할 것임.

// 모킹이 필요한 의존성들
vi.mock('../../../js/utils/StorageKeys.js', () => ({ default: { SHIELD_COUNT: 'shield_count' } }));
vi.mock('../../../js/services/AuthManager.js', () => ({
    default: { isLoggedIn: false, user: null, getUserId: () => null }
}));
vi.mock('../../../js/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: { getShieldCount: vi.fn() }
}));
vi.mock('../../../js/services/AnalyticsManager.js', () => ({
    default: { setTotalShields: vi.fn() }
}));
vi.mock('../../../js/config/Config.js', () => ({ default: {} }));
vi.mock('../../../js/states/GameState.js', () => ({ default: {} }));
vi.mock('../../../js/config/Constants.js', () => ({ SoundKeys: {} }));
vi.mock('../../../js/core/EventEmitter.js', () => ({ eventBus: { emit: vi.fn() } }));
vi.mock('../../../js/config/Events.js', () => ({
    EVENTS: { ASSETS: { SHIELD_COUNT_CHANGED: 'shield_count_changed' } }
}));
vi.mock('../../../js/utils/AsyncUtils.js', () => ({ delay: vi.fn() }));

describe('Game/ShieldManager Refactoring', () => {
    let ShieldManager;
    let shieldManager;
    let mockGame;

    beforeEach(async () => {
        vi.clearAllMocks();
        const module = await import('../../../js/game/managers/ShieldManager.js');
        ShieldManager = module.default;

        mockGame = { uiManager: { showModal: vi.fn() } };

        // 싱글톤 초기화 우회 (BaseManager 상속)
        ShieldManager.instance = null;
        shieldManager = new ShieldManager(mockGame);
    });

    it('인스턴스 생성 시 Logger가 생성되어야 한다', () => {
        expect(shieldManager.logger).toBeDefined();
        // BaseManager가 수정되었으므로 LoggerFactory.create가 호출되었을 것임
        expect(LoggerFactory.create).toHaveBeenCalledWith('ShieldManager');
    });

    it('loadFromStorage 호출 시 로깅이 수행되어야 한다', async () => {
        // Red Phase: 현재 코드에는 성공 시 명시적 로그가 부족할 수 있음
        await shieldManager.loadFromStorage();
        // 성공 로그나 상태 로그가 남아야 한다고 가정
        expect(shieldManager.logger.log).toHaveBeenCalled();
    });
});

// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ShieldManager from './ShieldManager.js';
import { eventBus } from '../../core/EventEmitter.js';

// Mock dependencies
vi.mock('../../utils/StorageKeys.js', () => ({
    default: { SHIELD_COUNT: 'shield_count' }
}));
vi.mock('../../services/AuthManager.js', () => ({
    default: { isLoggedIn: false, getUserId: () => null }
}));
vi.mock('../../integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        getShieldCount: vi.fn(),
        useShield: vi.fn()
    }
}));
vi.mock('../../services/AnalyticsManager.js', () => ({
    default: { setTotalShields: vi.fn() }
}));
vi.mock('../../config/Config.js', () => ({
    default: { PLATFORM: 'GOOGLE' }
}));
vi.mock('../../config/Events.js', () => ({
    EVENTS: {
        ASSETS: {
            SHIELD_COUNT_CHANGED: 'shield_count_changed',
            SHIELD_SELECTION_CHANGED: 'shield_selection_changed'
        }
    }
}));

describe('ShieldManager', () => {
    let game;
    let manager;

    beforeEach(() => {
        localStorage.clear();
        game = {
            uiManager: { showModal: vi.fn(), setInteractionLocked: vi.fn() },
            soundManager: { playSFX: vi.fn() },
            localization: { get: vi.fn() },
            player: { isShieldActive: false }
        };
        manager = new ShieldManager(game);
        vi.clearAllMocks();
    });

    it('실드가 0개일 때 사용하려고 하면 false를 반환해야 한다', () => {
        manager.count = 0;
        manager.isSelected = true;

        const result = manager.useIfSelected();

        expect(result).toBe(false);
        expect(manager.count).toBe(0);
        expect(manager.isActive).toBe(false);
    });

    it('실드를 추가할 때 양수만 허용해야 한다 (현재 실패할 수 있음)', () => {
        manager.count = 5;
        manager.addShields(-10);

        // 음수 추가 시 무시하거나 최소 0으로 유지해야 함
        expect(manager.count).toBeGreaterThanOrEqual(0);
        expect(manager.count).toBe(5); // 무시되는 것이 이상적
    });

    it('실제 실드 수량이 0이 되면 선택 상태가 해제되어야 한다 (편집증적 시나리오)', () => {
        manager.count = 1;
        manager.isSelected = true;

        manager.useIfSelected(); // 1개 소모 -> 0개 됨

        expect(manager.count).toBe(0);
        expect(manager.isSelected).toBe(false);

        // 다시 0개인 상태에서 선택 시도
        manager.setSelected(true);
        // 보유량이 0이면 선택이 되지 않아야 함 (신규 요구사항)
        expect(manager.isSelected).toBe(false);
    });

    it('이벤트 발행이 정확한 데이터와 함께 일어나야 한다', () => {
        const spy = vi.spyOn(eventBus, 'emit');
        manager.count = 3;
        manager.updateUI();

        expect(spy).toHaveBeenCalledWith(
            'shield_count_changed',
            expect.objectContaining({
                count: 3
            })
        );
    });
});

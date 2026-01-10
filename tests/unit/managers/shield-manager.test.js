// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ShieldManager from '@/game/managers/ShieldManager.js';
import { eventBus } from '@/core/EventEmitter.js';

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


// Mock dependencies
vi.mock('@/utils/StorageKeys.js', () => ({
    default: { SHIELD_COUNT: 'shield_count' }
}));
vi.mock('@/services/AuthManager.js', () => ({
    authManager: { 
        isLoggedIn: false, 
        getUserId: () => null 
    },
    default: { 
        isLoggedIn: false, 
        getUserId: () => null 
    },
    AuthManager: {
        instance: {
            isLoggedIn: false,
            getUserId: () => null
        }
    }
}));
vi.mock('@/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        getShieldCount: vi.fn(),
        useShield: vi.fn(),
        supabase: {
            auth: {
                getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
                onAuthStateChange: vi.fn(() => ({
                    data: { subscription: { unsubscribe: vi.fn() } }
                }))
            }
        }
    }
}));
vi.mock('@/services/AnalyticsManager.js', () => ({
    AnalyticsManager: { setTotalShields: vi.fn(), logEvent: vi.fn() },
    default: { setTotalShields: vi.fn(), logEvent: vi.fn() }
}));
vi.mock('@/config/Config.js', () => ({
    default: { PLATFORM: 'GOOGLE' }
}));
vi.mock('@/config/Events.js', () => ({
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

    it('쉴드가 0개일 때 사용 시도하면 false를 반환해야 한다', () => {
        manager.count = 0;
        manager.isSelected = true;

        const result = manager.useIfSelected();

        expect(result).toBe(false);
        expect(manager.count).toBe(0);
        expect(manager.isActive).toBe(false);
    });

    it('음수 개수의 쉴드 추가 시도가 무시되어야 한다', () => {
        manager.count = 5;
        manager.addShields(-10);

        expect(manager.count).toBe(5); 
    });

    it('쉴드 사용 시 개수가 감소하고 0개가 되면 선택 해제되어야 한다', () => {
        manager.count = 1;
        manager.isSelected = true;

        manager.useIfSelected();

        expect(manager.count).toBe(0);
        expect(manager.isSelected).toBe(false);

        manager.setSelected(true);
        expect(manager.isSelected).toBe(false);
    });

    it('개수 변경 시 UI 업데이트 이벤트가 발생해야 한다', () => {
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
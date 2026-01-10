// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ShieldManager from '../../..js/../js/ShieldManager.js';
import { eventBus } from '../../..js/../core/EventEmitter.js';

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

    it('?¤ë“œê°€ 0ê°œì¼ ???¬ìš©?˜ë ¤ê³??˜ë©´ falseë¥?ë°˜í™˜?´ì•¼ ?œë‹¤', () => {
        manager.count = 0;
        manager.isSelected = true;

        const result = manager.useIfSelected();

        expect(result).toBe(false);
        expect(manager.count).toBe(0);
        expect(manager.isActive).toBe(false);
    });

    it('?¤ë“œë¥?ì¶”ê??????‘ìˆ˜ë§??ˆìš©?´ì•¼ ?œë‹¤ (?„ìž¬ ?¤íŒ¨?????ˆìŒ)', () => {
        manager.count = 5;
        manager.addShields(-10);

        // ?Œìˆ˜ ì¶”ê? ??ë¬´ì‹œ?˜ê±°??ìµœì†Œ 0?¼ë¡œ ? ì??´ì•¼ ??
        expect(manager.count).toBeGreaterThanOrEqual(0);
        expect(manager.count).toBe(5); // ë¬´ì‹œ?˜ëŠ” ê²ƒì´ ?´ìƒ??
    });

    it('?¤ì œ ?¤ë“œ ?˜ëŸ‰??0???˜ë©´ ? íƒ ?íƒœê°€ ?´ì œ?˜ì–´???œë‹¤ (?¸ì§‘ì¦ì  ?œë‚˜ë¦¬ì˜¤)', () => {
        manager.count = 1;
        manager.isSelected = true;

        manager.useIfSelected(); // 1ê°??Œëª¨ -> 0ê°???

        expect(manager.count).toBe(0);
        expect(manager.isSelected).toBe(false);

        // ?¤ì‹œ 0ê°œì¸ ?íƒœ?ì„œ ? íƒ ?œë„
        manager.setSelected(true);
        // ë³´ìœ ?‰ì´ 0?´ë©´ ? íƒ???˜ì? ?Šì•„????(? ê·œ ?”êµ¬?¬í•­)
        expect(manager.isSelected).toBe(false);
    });

    it('?´ë²¤??ë°œí–‰???•í™•???°ì´?°ì? ?¨ê»˜ ?¼ì–´?˜ì•¼ ?œë‹¤', () => {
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

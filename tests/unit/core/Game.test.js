import { vi, describe, test, expect, beforeEach, afterEach } from 'vitest';
import Game from '../../../js/core/Game.js';

// Mock dependencies
vi.mock('../../../js/utils/LoggerFactory.js', () => ({
    LoggerFactory: {
        create: () => ({
            log: vi.fn(),
            error: vi.fn(),
            warn: vi.fn()
        })
    }
}));
vi.mock('../../../js/config/Config.js', () => ({
    default: { canvasWidth: 800, canvasHeight: 600, PLATFORM: 'WEB' }
}));
vi.mock('../../../js/core/Registry.js', () => ({ default: { register: vi.fn(), clear: vi.fn() } }));
vi.mock('../../../js/core/ServiceInitializer.js', () => ({ default: { initialize: vi.fn() } }));
vi.mock('../../../js/services/PlatformManager.js', () => ({
    platformManager: { configureBackInterception: vi.fn() }
}));
vi.mock('../../../js/core/Bootstrapper.js', () => ({ bootstrapper: { initDevTools: vi.fn() } }));
vi.mock('../../../js/services/AnalyticsManager.js', () => ({ default: { logEvent: vi.fn() } }));
vi.mock('../../../js/utils/AsyncUtils.js', () => ({ delay: vi.fn() }));
vi.mock('gsap', () => ({ gsap: { to: vi.fn() } }));
vi.mock('../../../js/integrations/supabase/SupabaseManager.js', () => ({ supabaseManager: {} }));
vi.mock('../../../js/ui/popups/DailyRewardPopup.js', () => ({ default: class {} }));
vi.mock('../../../js/ui/popups/RankRewardPopup.js', () => ({ default: class {} }));
vi.mock('../../../js/config/Constants.js', () => ({ AnalyticsEvents: {}, SoundKeys: {} }));
vi.mock('../../../js/states/GameState.js', () => ({ default: { START: 'START' } }));

vi.mock('pixi.js', () => ({
    Application: class {
        init() {
            return Promise.resolve();
        }
        stage = { addChild: vi.fn() };
        canvas = { style: {} };
    },
    Container: class {},
    BlurFilter: class {}
}));

describe('Game Memory Leak Check', () => {
    let game;
    let addEventListenerSpy;
    let removeEventListenerSpy;

    beforeEach(() => {
        // Mock DOM
        document.getElementById = vi.fn((id) => {
            if (id === 'canvas-id') return { getContext: () => ({ clearRect: vi.fn() }) };
            return null;
        });

        // Spy on window events
        addEventListenerSpy = vi.spyOn(window, 'addEventListener');
        removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');

        game = new Game('canvas-id');
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    test('should add resize listener on init and REMOVE it on destroy', () => {
        // Verify Add
        expect(addEventListenerSpy).toHaveBeenCalledWith('resize', expect.any(Function));

        // Execute Destroy (cleanup)
        game.destroy();

        // Verify Remove (Expected Failure in current code)
        expect(removeEventListenerSpy).toHaveBeenCalledWith('resize', expect.any(Function));
    });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { IntroState } from '@/states/GameStates.js';
import Game from '@/core/Game.js';
import ShieldManager from '@/managers/ShieldManager.js';

// Mock dependencies
vi.mock('@/core/Game.js');
vi.mock('@/managers/ShieldManager.js');
vi.mock('@/services/SoundService.js', () => ({
    SoundService: vi.fn().mockImplementation(() => ({
        playSFX: vi.fn(),
        fadeOutBGM: vi.fn(),
        resumeContext: vi.fn()
    }))
}));
vi.mock('pixi.js', () => ({
    Application: vi.fn(),
    Container: vi.fn(),
    Sprite: vi.fn(),
    Graphics: vi.fn()
}));

vi.mock('@/services/AnalyticsService.js', () => ({
    default: {
        logEvent: vi.fn()
    }
}));
vi.mock('@/services/AuthService.js', () => ({
    default: {
        getUserId: vi.fn().mockReturnValue(null)
    }
}));
vi.mock('@/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        incrementPlayCount: vi.fn().mockResolvedValue(1)
    }
}));
vi.mock('@/services/PlatformService.js', () => ({
    platformService: {
        isNative: false
    }
}));

describe('IntroState Shield Logic Bug', () => {
    let introState;
    let gameMock;
    let shieldManagerMock;

    beforeEach(() => {
        // Setup Game Mock
        gameMock = new Game('canvas');

        // Setup Player Mock
        gameMock.player = {
            reset: vi.fn(),
            isShieldActive: false,
            setInvincible: vi.fn(),
            x: 0,
            y: 0
        };

        // Setup ShieldManager Mock with async behavior
        shieldManagerMock = new ShieldManager(gameMock);
        // Important: useIfSelected returns a Promise that resolves to FALSE.
        // If not awaited properly, the Promise object itself is truthy in 'if' condition.
        shieldManagerMock.useIfSelected = vi.fn().mockImplementation(async () => {
            await new Promise((resolve) => setTimeout(resolve, 10));
            return false;
        });

        gameMock.shieldManager = shieldManagerMock;

        // Other mocks needed for onEnter
        gameMock.adService = { updateContextualPreload: vi.fn() };
        gameMock.soundManager = { playSFX: vi.fn(), fadeOutBGM: vi.fn() };
        gameMock.screens = {
            gameover: { hide: vi.fn() },
            start: { hide: vi.fn() }
        };
        gameMock.camera = { reset: vi.fn() };
        gameMock.uiController = {
            recalcStartScreenPosition: vi.fn().mockReturnValue({ x: 100, y: 100 })
        };
        gameMock.bulletManager = { reset: vi.fn() };
        gameMock.bulletSpawner = { reset: vi.fn() };
        gameMock.effectManager = { reset: vi.fn() };
        gameMock.uiManager = {
            reset: vi.fn(),
            setGameUI: vi.fn(),
            setDevMode: vi.fn(),
            showStartMessage: vi.fn()
        };
        gameMock.localization = { get: vi.fn().mockReturnValue('Start!') };

        introState = new IntroState(gameMock);
        // Suppress logger
        introState.logger = { log: vi.fn() };
    });

    it('should correctly handle async ShieldManager.useIfSelected', async () => {
        // Execution
        await introState.onEnter();

        // Wait for microtasks/timeouts used in mock
        await new Promise((resolve) => setTimeout(resolve, 20));

        // Verification
        expect(gameMock.player.isShieldActive).toBe(false);
    });
});

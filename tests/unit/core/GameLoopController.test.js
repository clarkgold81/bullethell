import { GameLoopController } from '../../../js/core/GameLoopController.js';
import GameState from '../../../js/states/GameState.js';
import { vi, describe, test, expect, beforeEach } from 'vitest';

describe('GameLoopController Performance', () => {
    let gameLoopController;
    let mockGame;
    let mockUIManager;
    let mockStateManager;
    let mockBackgroundManager;
    let mockCamera;
    let mockEffectManager;

    beforeEach(() => {
        mockUIManager = {
            update: vi.fn(),
            draw: vi.fn(),
            setInteractionLocked: vi.fn(),
            reset: vi.fn(),
            setGameUI: vi.fn(),
            setDevMode: vi.fn(),
            showStartMessage: vi.fn()
        };
        mockStateManager = {
            addState: vi.fn(),
            changeState: vi.fn(),
            update: vi.fn(),
            draw: vi.fn()
        };
        mockBackgroundManager = {
            update: vi.fn(),
            draw: vi.fn()
        };
        mockCamera = {
            update: vi.fn(),
            applyTransform: vi.fn(),
            shakeOffset: { x: 0, y: 0 },
            focus: { x: 0, y: 0 },
            scale: 1,
            resize: vi.fn(),
            reset: vi.fn()
        };
        mockEffectManager = {
            update: vi.fn(),
            draw: vi.fn(),
            reset: vi.fn()
        };

        mockGame = {
            state: GameState.PLAYING,
            uiManager: mockUIManager,
            backgroundManager: mockBackgroundManager,
            camera: mockCamera,
            effectManager: mockEffectManager,
            ctx: {
                setTransform: vi.fn(),
                clearRect: vi.fn(),
                save: vi.fn(),
                restore: vi.fn()
            },
            canvas: { width: 800, height: 600 },
            player: {
                x: 0,
                y: 0,
                reset: vi.fn(),
                renderer: { setVisible: vi.fn() },
                blinkAlpha: 1
            },
            pixiReady: false,
            screens: {
                gameover: { hide: vi.fn() },
                start: {
                    show: vi.fn(),
                    hide: vi.fn(),
                    updateShieldAnimation: vi.fn(),
                    getShieldAnimLevel: vi.fn()
                }
            },
            adsManager: {
                showBanner: vi.fn(),
                hideBanner: vi.fn(),
                updateContextualPreload: vi.fn()
            },
            soundManager: { playBGM: vi.fn(), playSFX: vi.fn(), fadeOutBGM: vi.fn() },
            gameFlowManager: { showGameOverScreen: vi.fn() },
            shieldManager: { useIfSelected: vi.fn() },
            bulletManager: { reset: vi.fn(), update: vi.fn() },
            bulletSpawner: { reset: vi.fn() },
            effectManager: mockEffectManager,
            inputHandler: { resetPlayerAnchor: vi.fn() },
            localization: { get: vi.fn() },
            uiController: { recalcStartScreenPosition: vi.fn() }
        };

        // Initialize controller
        gameLoopController = new GameLoopController(mockGame);
        // Inject mock state manager since constructor creates a real one
        gameLoopController.stateManager = mockStateManager;
    });

    test('should call uiManager.update() only ONCE per frame even with multiple physics steps', () => {
        // Setup: Accumulate enough time for 2 physics updates
        // fps = 60, interval = 16.66ms
        const interval = 1000 / 60;

        // precise control: lastFrameTime = 0
        gameLoopController.lastFrameTime = 0;
        // We want accumulated time to be exactly 2.1 * interval
        // Since accumulator += (timestamp - lastFrameTime)
        // timestamp should be (interval * 2.1)
        const targetTime = interval * 2.1;

        // Mock requestAnimationFrame
        global.requestAnimationFrame = vi.fn();

        // Enable Running
        gameLoopController.isRunning = true;

        // Execute loop with precise timestamp
        gameLoopController.loop(targetTime);

        // Assert: Physics related updates should be called twice (fixed timestep)
        // Background update happens inside gameLoopController.update()
        // So if stateManager.update is called twice, backgroundManager.update is likely called twice too.
        expect(mockStateManager.update).toHaveBeenCalledTimes(2);

        // Assert: UI Update should be called ONLY ONCE (Optimized behavior)
        expect(mockUIManager.update).toHaveBeenCalledTimes(1);
    });
});

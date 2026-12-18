import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntroState } from '../../../js/states/GameStates.js';
import GameState from '../../../js/states/GameState.js';
import CONFIG from '../../../js/config/Config.js';

describe('IntroState', () => {
    let mockGame;
    let introState;

    beforeEach(() => {
        mockGame = {
            state: GameState.INTRO,
            startTime: 0,
            introStartTime: 0,
            pauseStartTime: 10000,
            introStartX: 360,
            introStartY: 600,
            isShieldEquipped: false,
            shieldUsedThisRun: false,
            hasRevived: false,
            score: 0,
            playCount: 0,
            persistentPlayCount: 0,
            player: {
                x: 360,
                y: 600,
                targetX: 360,
                targetY: 600,
                hasShield: false,
                reset: vi.fn(),
                setInvincible: vi.fn(),
                draw: vi.fn()
            },
            camera: { reset: vi.fn() },
            bulletManager: { reset: vi.fn() },
            bulletSpawner: { reset: vi.fn(), setModifiers: vi.fn() },
            effectManager: { reset: vi.fn() },
            uiController: {
                recalcStartScreenPosition: vi.fn(() => ({ x: 360, y: 600 }))
            },
            uiManager: {
                reset: vi.fn(),
                setGameUI: vi.fn(),
                setDevMode: vi.fn(),
                showStartMessage: vi.fn()
            },
            screens: {
                start: { hide: vi.fn() },
                gameover: { hide: vi.fn() }
            },
            soundManager: {
                playSFX: vi.fn(),
                fadeOutBGM: vi.fn()
            },
            localization: { get: vi.fn(() => 'START!') },
            adService: { hideBanner: vi.fn() },
            setPixiUIInteractive: vi.fn(),
            stateManager: { changeState: vi.fn() },
            eventHandler: {
                isPaused: true,
                resumeFromBackground: vi.fn()
            }
        };

        Object.defineProperty(document, 'hidden', {
            configurable: true,
            get: () => false
        });

        introState = new IntroState(mockGame);
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('clears stale pauseStartTime and recovers paused state on enter', () => {
        introState.onEnter({ invincible: false });

        expect(mockGame.pauseStartTime).toBe(0);
        expect(mockGame.eventHandler.resumeFromBackground).toHaveBeenCalledOnce();
    });

    it('clamps negative progress so player does not fly off-screen when introStartTime is ahead of now', () => {
        const nowSpy = vi.spyOn(performance, 'now');
        nowSpy.mockReturnValue(10000);
        mockGame.introStartTime = 40000; // now보다 미래인 비정상 상태

        introState.update(16.67, 1);

        expect(mockGame.player.x).toBe(360);
        expect(mockGame.player.y).toBe(600);
        expect(mockGame.stateManager.changeState).not.toHaveBeenCalled();

        introState.draw({});
        expect(mockGame.player.draw).toHaveBeenCalledWith({}, 2.4);

        nowSpy.mockReturnValue(40000 + CONFIG.gameplay.introDuration);
        introState.update(16.67, 1);
        expect(mockGame.stateManager.changeState).toHaveBeenCalledWith(GameState.PLAYING);
    });
});

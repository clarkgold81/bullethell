import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameEventHandler from '../../../js/core/GameEventHandler.js';
import GameState from '../../../js/states/GameState.js';
import AnalyticsService from '../../../js/services/AnalyticsService.js';

describe('GameEventHandler background audio handling', () => {
    let mockGame;
    let handler;
    let hiddenValue;

    beforeEach(() => {
        hiddenValue = false;
        Object.defineProperty(document, 'hidden', {
            configurable: true,
            get: () => hiddenValue
        });

        vi.spyOn(AnalyticsService, 'logEvent').mockImplementation(() => {});

        mockGame = {
            state: GameState.PLAYING,
            startTime: 1000,
            introStartTime: 500,
            pauseStartTime: 0,
            soundManager: {
                setBackground: vi.fn(),
                playBGM: vi.fn(),
                suspendContext: vi.fn(),
                resumeContext: vi.fn(),
                stopBGM: vi.fn()
            }
        };

        handler = new GameEventHandler(mockGame);
        handler.bindEvents();
    });

    afterEach(() => {
        handler.unbindEvents();
        vi.restoreAllMocks();
    });

    it('pauses BGM on visibilitychange when hidden and resumes on visible', () => {
        hiddenValue = true;
        document.dispatchEvent(new Event('visibilitychange'));

        expect(mockGame.soundManager.setBackground).toHaveBeenCalledWith(true);
        expect(mockGame.pauseStartTime).toBeGreaterThan(0);

        hiddenValue = false;
        document.dispatchEvent(new Event('visibilitychange'));

        expect(mockGame.soundManager.setBackground).toHaveBeenCalledWith(false);
        expect(mockGame.soundManager.playBGM).toHaveBeenCalledWith('bgm', 0.1);
        expect(mockGame.pauseStartTime).toBe(0);
    });

    it('pauses BGM on window blur and pagehide even when document.hidden is false', () => {
        window.dispatchEvent(new Event('blur'));
        window.dispatchEvent(new Event('pagehide'));

        expect(mockGame.soundManager.setBackground).toHaveBeenCalledTimes(1);
        expect(mockGame.soundManager.setBackground).toHaveBeenCalledWith(true);
    });

    it('does not resume BGM on window focus if document is still hidden', () => {
        window.dispatchEvent(new Event('blur'));
        hiddenValue = true;
        window.dispatchEvent(new Event('focus'));

        expect(mockGame.soundManager.setBackground).not.toHaveBeenCalledWith(false);
        expect(mockGame.soundManager.playBGM).not.toHaveBeenCalled();
    });

    it('resumes lobby BGM when returning from background in START state', () => {
        mockGame.state = GameState.START;
        window.dispatchEvent(new Event('pagehide'));
        window.dispatchEvent(new Event('pageshow'));

        expect(mockGame.soundManager.setBackground).toHaveBeenCalledWith(false);
        expect(mockGame.soundManager.playBGM).toHaveBeenCalledWith('bgm_lobby');
    });

    it('does not shift introStartTime or startTime when pause started before the new run', () => {
        const nowSpy = vi.spyOn(performance, 'now');
        nowSpy.mockReturnValue(10000);
        mockGame.state = GameState.GAME_OVER;
        window.dispatchEvent(new Event('blur'));

        // 광고 종료 후 새 게임(INTRO)이 먼저 시작되었고, 이후 뒤늦게 focus가 도착한 상황
        nowSpy.mockReturnValue(40000);
        mockGame.state = GameState.INTRO;
        mockGame.introStartTime = 40000;
        mockGame.startTime = 40000;

        nowSpy.mockReturnValue(40050);
        window.dispatchEvent(new Event('focus'));

        expect(mockGame.introStartTime).toBe(40000);
        expect(mockGame.startTime).toBe(40000);
        expect(mockGame.pauseStartTime).toBe(0);
    });
});

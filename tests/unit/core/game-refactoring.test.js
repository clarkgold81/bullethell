import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Game from '../../../js/core/Game.js';
import { Logger } from '../../../js/utils/Logger.js';

// ---- Mocks ----
// 1. Config
vi.mock('../../../js/config/Config.js', () => ({
    default: {
        canvasWidth: 800,
        canvasHeight: 600,
        PLATFORM: 'WEB'
    }
}));

// SoundManager 모킹 (AudioContext 문제 방지)
vi.mock('../../../js/services/SoundManager.js', () => ({
    SoundManager: vi.fn(),
    soundManager: {
        resumeContext: vi.fn(),
        suspendContext: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        playSFX: vi.fn()
    }
}));

// BasePopup 모킹 (UI Manager 의존성)
vi.mock('../../../js/ui/popups/BasePopup.js', () => ({
    default: class MockBasePopup {
        show() {
            return Promise.resolve(true);
        }
        hide() {}
        destroy() {}
    }
}));
vi.mock('../../../js/ui/popups/DailyRewardPopup.js', () => ({
    default: class MockDailyRewardPopup {
        show() {
            return Promise.resolve(true);
        }
        hide() {}
        destroy() {}
    }
}));
vi.mock('../../../js/ui/popups/RankRewardPopup.js', () => ({
    default: class MockRankRewardPopup {
        show() {
            return Promise.resolve(true);
        }
        hide() {}
        destroy() {}
    }
}));

// 2. PIXI
vi.mock('pixi.js', () => {
    const Application = vi.fn();
    Application.prototype.init = vi.fn().mockResolvedValue();
    Application.prototype.stage = { addChild: vi.fn() };
    Application.prototype.canvas = document.createElement('canvas');

    // Container
    const Container = vi.fn();
    Container.prototype.addChild = vi.fn();
    Container.prototype.filters = [];

    return {
        Application,
        Container,
        BlurFilter: vi.fn(),
        Assets: { load: vi.fn() }
    };
});

// 4. Other Core dependencies
vi.mock('../../../js/core/Registry.js', () => ({ default: { clear: vi.fn() } }));
vi.mock('../../../js/core/ServiceInitializer.js', () => ({ default: { initialize: vi.fn() } }));
vi.mock('../../../js/core/Bootstrapper.js', () => ({
    bootstrapper: {
        initDevTools: vi.fn(),
        boot: vi.fn().mockResolvedValue()
    }
}));
vi.mock('../../../js/services/PlatformManager.js', () => ({
    platformManager: { configureBackInterception: vi.fn() }
}));
vi.mock('../../../js/services/AnalyticsManager.js', () => ({ default: { logEvent: vi.fn() } }));
vi.mock('../../../js/utils/AsyncUtils.js', () => ({ delay: vi.fn().mockResolvedValue() }));
vi.mock('gsap', () => ({ gsap: { to: vi.fn() } }));

// Supabase
vi.mock('../../../js/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        getRankRewardStatus: vi.fn().mockResolvedValue(null)
    }
}));

describe('Core/Game.js Refactoring', () => {
    let game;
    let canvas;

    beforeEach(() => {
        // DOM 설정
        document.body.innerHTML = `
            <div id="game-content">
                <canvas id="game-canvas"></canvas>
            </div>
            <div id="loading-screen"></div>
            <div id="btn-modal-confirm"></div>
            <div id="btn-modal-cancel"></div>
        `;
        canvas = document.getElementById('game-canvas');
        canvas.getContext = vi.fn().mockReturnValue({});

        vi.clearAllMocks();
    });

    afterEach(() => {
        if (game) {
            try {
                game.destroy();
            } catch (e) {}
            game = null;
        }
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        game = new Game('game-canvas');

        expect(game.logger).toBeDefined();
        expect(game.logger).toBeInstanceOf(Logger);
        expect(game.logger.className).toBe('Game');
    });

    it('init 호출 시 초기화 로그가 Logger를 통해 기록되어야 한다', async () => {
        game = new Game('game-canvas');

        // Red Phase: 리팩토링 전이므로 game.logger가 undefined -> 에러 발생 예상
        const logSpy = vi.spyOn(game.logger, 'log');

        // 의존성 주입 (최소한의 실행을 위해)
        game.uiManager = {
            showLoading: vi.fn(),
            hideLoading: vi.fn(),
            setInteractionLocked: vi.fn(),
            popupManager: {
                consentPopup: { hasConsented: vi.fn().mockReturnValue(true) },
                dailyRewardPopup: { show: vi.fn().mockResolvedValue(true) },
                settingsPopup: { setCallbacks: vi.fn(), loadUserInfo: vi.fn() },
                systemPopup: { show: vi.fn() },
                rankRewardPopup: { show: vi.fn(), onHide: null, destroy: vi.fn() },
                webViewPopup: { show: vi.fn() }
            }
        };
        game.soundManager = {
            resumeContext: vi.fn(),
            playBGM: vi.fn(),
            playSFX: vi.fn(),
            stopBGM: vi.fn(),
            suspendContext: vi.fn()
        };
        game.localization = { apply: vi.fn(), get: vi.fn().mockReturnValue('text') };
        game.authManager = {
            login: vi.fn().mockResolvedValue(),
            isLoggedIn: false,
            getUserId: vi.fn().mockReturnValue('mock-user-id'),
            hasSession: vi.fn().mockResolvedValue(true)
        };
        game.adsManager = { showBanner: vi.fn() };
        game.loopController = { start: vi.fn(), stop: vi.fn() };
        game.backButtonHandler = { onBackPress: vi.fn() };
        game.logManager = { log: vi.fn() };
        game.camera = { resize: vi.fn() };
        game.backgroundManager = { resize: vi.fn() };
        game.shieldManager = {
            updateUI: vi.fn(),
            loadFromStorage: vi.fn().mockResolvedValue(),
            count: 0,
            isActive: false,
            isSelected: false
        };

        // Screens Mock
        game.screens = {
            start: { show: vi.fn(), updateTitle: vi.fn(), updateButtonStatus: vi.fn() }
        };

        await game.init();

        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Boot sequence started'));
    });
});

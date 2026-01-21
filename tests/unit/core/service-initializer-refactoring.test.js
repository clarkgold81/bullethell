import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ServiceInitializer from '../../../js/core/ServiceInitializer.js';
import { Logger } from '../../../js/utils/Logger.js';
import registry from '../../../js/core/Registry.js';

// ---- Mocks ----
vi.mock('../../../js/core/Registry.js', () => ({
    default: {
        register: vi.fn((key, instance) => instance),
        get: vi.fn(),
        clear: vi.fn()
    }
}));

// 모든 의존성 모킹 (ServiceInitializer는 많은 모듈을 import함)
vi.mock('../../../js/ui/managers/ThemeManager.js', () => ({ default: { init: vi.fn() } }));
vi.mock('../../../js/entities/Player.js', () => ({
    default: class MockPlayer {
        setRenderer() {}
    }
}));
vi.mock('../../../js/game/managers/BulletManager.js', () => ({
    default: class MockBulletManager {}
}));
vi.mock('../../../js/game/managers/PixiBulletManager.js', () => ({
    default: class MockPixiBulletManager {}
}));
vi.mock('../../../js/game/managers/BulletSpawner.js', () => ({
    default: class MockBulletSpawner {}
}));
vi.mock('../../../js/game/managers/GameFlowManager.js', () => ({
    default: class MockGameFlowManager {}
}));
vi.mock('../../../js/game/managers/BackgroundManager.js', () => ({
    default: class MockBackgroundManager {}
}));
vi.mock('../../../js/game/managers/PixiNebulaManager.js', () => ({
    default: class MockPixiNebulaManager {}
}));
vi.mock('../../../js/entities/PixiPlayerRenderer.js', () => ({
    default: class MockPixiPlayerRenderer {}
}));
vi.mock('../../../js/game/managers/EffectManager.js', () => ({
    default: class MockEffectManager {
        setCamera() {}
    }
}));
// [Fix] MockPixiEffectManager에도 setCamera가 필요할 수 있음 (또는 로직상 setCamera가 호출되는 객체가 무엇인지 명확히)
vi.mock('../../../js/game/managers/PixiEffectManager.js', () => ({
    default: class MockPixiEffectManager {
        setCamera() {}
    }
}));
vi.mock('../../../js/game/managers/CameraManager.js', () => ({
    default: class MockCameraManager {}
}));
vi.mock('../../../js/game/managers/ShieldManager.js', () => ({
    default: class MockShieldManager {
        updateUI() {}
    }
}));
vi.mock('../../../js/utils/LogManager.js', () => ({ default: class MockLogManager {} }));
vi.mock('../../../js/ui/managers/HintManager.js', () => ({
    default: class MockHintManager {
        startCycle() {}
    }
}));
vi.mock('../../../js/ui/managers/UIManager.js', () => ({
    default: class MockUIManager {
        constructor() {
            this.popupManager = {
                setGame: vi.fn(),
                settingsPopup: { updateSoundButtons: vi.fn() },
                consentPopup: {}
            };
        }
        setGame() {}
        initSafeArea() {}
        setDevMode() {}
    }
}));
vi.mock('../../../js/core/InputHandler.js', () => ({ default: class MockInputHandler {} }));
vi.mock('../../../js/ui/StartScreen.js', () => ({
    default: class MockStartScreen {
        updateTitle() {}
        updateButtonStatus() {}
    }
}));
vi.mock('../../../js/ui/popups/GameOverPopup.js', () => ({ default: class MockGameOverPopup {} }));
vi.mock('../../../js/game/managers/TextureAtlasManager.js', () => ({
    default: class MockTextureAtlasManager {}
}));
vi.mock('../../../js/game/GameCallbacks.js', () => ({
    createStartScreenCallbacks: vi.fn(),
    createGameOverCallbacks: vi.fn()
}));
vi.mock('../../../js/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: { setLogger: vi.fn() }
}));
vi.mock('../../../js/services/HapticManager.js', () => ({ hapticManager: {} }));
vi.mock('../../../js/services/SoundManager.js', () => ({ soundManager: {} }));
vi.mock('../../../js/services/AdsManager.js', () => ({ adsManager: {} }));
vi.mock('../../../js/services/AuthManager.js', () => ({ default: {} }));
vi.mock('../../../js/config/Localization.js', () => ({ localization: { lang: 'en' } }));
vi.mock('../../../js/ui/managers/GameUIController.js', () => ({
    GameUIController: class MockGameUIController {}
}));
vi.mock('../../../js/core/GameLoopController.js', () => ({
    GameLoopController: class MockGameLoopController {}
}));
vi.mock('../../../js/services/BackButtonHandler.js', () => ({
    BackButtonHandler: class MockBackButtonHandler {}
}));

describe('Core/ServiceInitializer Refactoring', () => {
    let gameMock;

    beforeEach(() => {
        vi.clearAllMocks();
        gameMock = {
            canvas: { width: 800, height: 600 },
            pixiReady: true,
            pixiApp: {},
            pixiGameLayer: {}
        };
    });

    it('ServiceInitializer는 정적 logger 속성을 가져야 한다', () => {
        expect(ServiceInitializer.logger).toBeDefined();
        expect(ServiceInitializer.logger).toBeInstanceOf(Logger);
        expect(ServiceInitializer.logger.className).toBe('ServiceInitializer');
    });

    it('initialize 호출 시 Logger.log가 호출되어야 한다', async () => {
        const logSpy = vi.spyOn(ServiceInitializer.logger, 'log');

        await ServiceInitializer.initialize(gameMock);

        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('초기화 시작'));
    });
});

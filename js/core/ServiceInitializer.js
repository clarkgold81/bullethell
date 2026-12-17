import CONFIG from '../config/Config.js';
import registry from './Registry.js';
import ManagerFactory from './ManagerFactory.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';

// 싱글톤 서비스만 직접 import (이미 생성된 인스턴스)
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import { hapticService } from '../services/HapticService.js';
import { soundService } from '../services/SoundService.js';
import { adService } from '../services/AdService.js';
import authService from '../services/AuthService.js';
import { localization } from '../config/Localization.js';
import themeManager from '../ui/managers/ThemeManager.js';
import { energyService } from '../services/EnergyService.js';

/**
 * ServiceInitializer.js
 * Game 인스턴스에 필요한 모든 서비스와 매니저의 인스턴스화 및 조립을 담당합니다.
 * Factory 패턴과 Lazy Loading을 사용하여 의존성을 최소화합니다.
 */
export class ServiceInitializer {
    static logger = LoggerFactory.create('ServiceInitializer');

    static async initialize(game) {
        ServiceInitializer.logger.log('초기화 시작...');

        // 0. 테마 시스템 초기화 (CSS 변수 설정)
        themeManager.init();

        // 1. 기본 인프라 및 싱글톤 등록
        registry.register('game', game);
        registry.register('energy', energyService);
        game.energyService = energyService;
        registry.register('localization', localization);
        registry.register('sound', soundService);
        registry.register('ads', adService);
        registry.register('auth', authService);
        registry.register('supabase', supabaseManager);
        registry.register('haptic', hapticService);

        // 2. 엔진 관련 매니저 생성 및 등록 (병렬 생성)
        const [logManager, hintManager, uiManager] = await Promise.all([
            ManagerFactory.createLogManager(game),
            ManagerFactory.createHintManager(localization),
            ManagerFactory.createUIManager()
        ]);


        registry.register('logger', logManager);
        registry.register('hint', hintManager);
        registry.register('ui', uiManager);

        // Supabase 및 Auth 로거 설정
        supabaseManager.setLogger(logManager);
        authService.setLogManager(logManager);
        adService.setLogManager(logManager);

        // 의존성 수동 연결 (기존 구조 호환)
        uiManager.setGame(game);
        uiManager.popupManager.setGame(game);

        // 3. 그래픽 및 입력 매니저
        let textureAtlasManager = null;
        if (!game.pixiReady) {
            textureAtlasManager = await ManagerFactory.createTextureAtlasManager();
            registry.register('atlas', textureAtlasManager);
        }

        const backgroundManager = await ManagerFactory.createBackgroundManager(
            game.canvas.width,
            game.canvas.height
        );
        registry.register('background', backgroundManager);

        // Pixi Nebula Manager (Pixi가 준비되었을 때만)
        let pixiNebula = null;
        if (game.pixiReady) {
            pixiNebula = await ManagerFactory.createPixiNebulaManager(
                game.pixiApp,
                game.canvas.width,
                game.canvas.height,
                game.pixiGameLayer
            );
            registry.register('pixiNebula', pixiNebula);
            backgroundManager.nebulaEnabled = false;
        }

        // EffectManager: Pixi 사용 시 PixiEffectManager 대체
        let effectManager;
        if (game.pixiReady) {
            effectManager = await ManagerFactory.createPixiEffectManager(game.pixiApp);
        } else {
            effectManager = await ManagerFactory.createEffectManager(textureAtlasManager);
        }
        registry.register('effect', effectManager);

        const camera = await ManagerFactory.createCameraManager(
            game.canvas.width,
            game.canvas.height
        );
        registry.register('camera', camera);
        effectManager.setCamera(camera);

        // 4. 게임 엔티티 및 로직 매니저
        const player = await ManagerFactory.createPlayer();
        registry.register('player', player);

        // Pixi Player Renderer 교체
        if (game.pixiReady) {
            const pixiPlayerRenderer = await ManagerFactory.createPixiPlayerRenderer(game.pixiApp);
            player.setRenderer(pixiPlayerRenderer);
        } else {
            const canvasPlayerRenderer = await import('../entities/PlayerRenderer.js').then(
                (m) => new m.default()
            );
            player.setRenderer(canvasPlayerRenderer);
        }

        // BulletManager: Pixi.js가 준비되었으면 WebGL 버전 사용
        let bulletManager;
        if (game.pixiReady) {
            bulletManager = await ManagerFactory.createPixiBulletManager(game.pixiApp);
        } else {
            ServiceInitializer.logger.warn('Pixi.js not ready, using Canvas 2D BulletManager');
            bulletManager = await ManagerFactory.createBulletManager(textureAtlasManager);
        }
        registry.register('bullet', bulletManager);

        const [bulletSpawner, gameFlowManager] = await Promise.all([
            ManagerFactory.createBulletSpawner(bulletManager),
            ManagerFactory.createGameFlowManager(game)
        ]);

        registry.register('spawner', bulletSpawner);
        registry.register('flow', gameFlowManager);

        // Player가 생성된 후 InputHandler 생성
        const inputHandler = await ManagerFactory.createInputHandler(
            game.canvas,
            player,
            () => game.state
        );
        registry.register('input', inputHandler);

        // 5. 화면 및 팝업 생성
        const { createStartScreenCallbacks, createGameOverCallbacks } =
            await import('./GameCallbacks.js');

        const [startScreen, gameOverScreen] = await Promise.all([
            ManagerFactory.createStartScreen(createStartScreenCallbacks(game), localization, game),
            ManagerFactory.createGameOverPopup(
                uiManager.popupManager,
                game,
                localization,
                createGameOverCallbacks(game)
            )
        ]);

        const screens = {
            start: startScreen,
            gameover: gameOverScreen
        };
        registry.register('screens', screens);

        // 6. Game 인스턴스 멤버 변수 할당
        Object.assign(game, {

            logManager,
            hintManager,
            uiManager,
            player,
            bulletManager,
            bulletSpawner,
            gameFlowManager,
            backgroundManager,
            pixiNebula,
            effectManager,
            camera,
            inputHandler,
            textureAtlasManager,
            screens,
            soundManager: soundService,
            adService,
            energyService,
            authService,
            localization,
            consentManager: uiManager.popupManager.consentPopup
        });

        // 7. 컨트롤러 및 핸들러 등록 (병렬 생성)
        const [uiController, loopController, backButtonHandler, eventHandler, settingsController] =
            await Promise.all([
                ManagerFactory.createGameUIController(game),
                ManagerFactory.createGameLoopController(game),
                ManagerFactory.createBackButtonHandler(game),
                ManagerFactory.createGameEventHandler(game),
                ManagerFactory.createSettingsController(game)
            ]);

        registry.register('uiController', uiController);
        registry.register('loopController', loopController);
        registry.register('backButton', backButtonHandler);
        registry.register('eventHandler', eventHandler);
        registry.register('settingsController', settingsController);

        // 컨트롤러 할당
        game.uiController = uiController;
        game.loopController = loopController;
        game.backButtonHandler = backButtonHandler;
        game.eventHandler = eventHandler;
        game.settingsController = settingsController;

        // 시스템 이벤트 바인딩
        eventHandler.bindEvents();

        // FlowMediator 생성 (의존성: game, uiManager, authService)
        const flowMediator = await ManagerFactory.createGameFlowMediator(
            game,
            uiManager,
            authService
        );
        registry.register('flowMediator', flowMediator);
        game.flowMediator = flowMediator;

        // 8. 초기 UI 설정
        uiManager.initSafeArea();
        screens.start.updateTitle(localization);
        uiManager.setDevMode(CONFIG.isDev);

        if (uiManager.popupManager && uiManager.popupManager.settingsPopup) {
            uiManager.popupManager.settingsPopup.updateSoundButtons();
        }

        screens.start.updateButtonStatus(localization);

        hintManager.setRenderer((text) => screens.start.pixiScreen?.setHintText(text));
        hintManager.startCycle();

        ServiceInitializer.logger.log('초기화 완료.');
    }
}

export default ServiceInitializer;

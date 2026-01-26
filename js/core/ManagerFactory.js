import CONFIG from '../config/Config.js';

/**
 * ManagerFactory.js
 * 모든 Manager와 Service의 Factory 함수를 제공합니다.
 * Lazy Loading을 통해 필요한 시점에만 import하고 생성합니다.
 */

export class ManagerFactory {
    /**
     * ShieldManager Factory
     */
    static createShieldManager(game) {
        return import('../managers/ShieldManager.js').then((module) => new module.default(game));
    }

    /**
     * LogManager Factory
     */
    static createLogManager(game) {
        return import('../managers/LogManager.js').then((module) => new module.default(game));
    }

    /**
     * HintManager Factory
     */
    static createHintManager(localization) {
        return import('../ui/managers/HintManager.js').then(
            (module) => new module.default(localization)
        );
    }

    /**
     * UIManager Factory
     */
    static createUIManager() {
        return import('../ui/managers/UIManager.js').then((module) => new module.default());
    }

    /**
     * TextureAtlasManager Factory
     */
    static createTextureAtlasManager() {
        return import('../managers/TextureAtlasManager.js').then((module) => new module.default());
    }

    /**
     * BackgroundManager Factory
     */
    static createBackgroundManager(width, height) {
        return import('../managers/BackgroundManager.js').then(
            (module) => new module.default(width, height)
        );
    }

    /**
     * PixiNebulaManager Factory
     */
    static createPixiNebulaManager(pixiApp, width, height, gameLayer) {
        return import('../managers/PixiNebulaManager.js').then(
            (module) => new module.default(pixiApp, width, height, gameLayer)
        );
    }

    /**
     * EffectManager Factory (Canvas 2D)
     */
    static createEffectManager(textureAtlasManager) {
        return import('../managers/effects/EffectManager.js').then(
            (module) => new module.default(textureAtlasManager)
        );
    }

    /**
     * PixiEffectManager Factory (WebGL)
     */
    static createPixiEffectManager(pixiApp) {
        return import('../managers/effects/PixiEffectManager.js').then(
            (module) => new module.default(pixiApp)
        );
    }

    /**
     * CameraManager Factory
     */
    static createCameraManager(width, height) {
        return import('../managers/CameraManager.js').then(
            (module) => new module.default(width, height)
        );
    }

    /**
     * Player Factory
     */
    static createPlayer() {
        return import('../entities/Player.js').then((module) => new module.default());
    }

    /**
     * PixiPlayerRenderer Factory
     */
    static createPixiPlayerRenderer(pixiApp) {
        return import('../entities/PixiPlayerRenderer.js').then(
            (module) => new module.default(pixiApp)
        );
    }

    /**
     * BulletManager Factory (Canvas 2D)
     */
    static createBulletManager(textureAtlasManager) {
        return import('../managers/BulletManager.js').then(
            (module) => new module.default(textureAtlasManager)
        );
    }

    /**
     * PixiBulletManager Factory (WebGL)
     */
    static createPixiBulletManager(pixiApp) {
        return import('../managers/PixiBulletManager.js').then(
            (module) => new module.default(pixiApp)
        );
    }

    /**
     * BulletSpawner Factory
     */
    static createBulletSpawner(bulletManager) {
        return import('../managers/BulletSpawner.js').then(
            (module) => new module.default(bulletManager)
        );
    }

    /**
     * GameFlowManager Factory
     */
    static createGameFlowManager(game) {
        return import('../managers/GameFlowManager.js').then((module) => new module.default(game));
    }

    /**
     * InputHandler Factory
     */
    static createInputHandler(canvas, player, getState) {
        return import('./InputHandler.js').then(
            (module) => new module.default(canvas, player, getState)
        );
    }

    /**
     * StartScreen Factory
     */
    static createStartScreen(callbacks, localization) {
        return import('../ui/StartScreen.js').then(
            (module) => new module.default('start-screen', callbacks, localization)
        );
    }

    /**
     * GameOverPopup Factory
     */
    static createGameOverPopup(popupManager, game, localization, callbacks) {
        return import('../ui/popups/GameOverPopup.js').then(
            (module) =>
                new module.default('game-over-screen', popupManager, game, localization, callbacks)
        );
    }

    /**
     * GameUIController Factory
     */
    static createGameUIController(game) {
        return import('../ui/managers/GameUIController.js').then(
            (module) => new module.GameUIController(game)
        );
    }

    /**
     * GameLoopController Factory
     */
    static createGameLoopController(game) {
        return import('./GameLoopController.js').then(
            (module) => new module.GameLoopController(game)
        );
    }

    /**
     * BackButtonHandler Factory
     */
    static createBackButtonHandler(game) {
        return import('../services/BackButtonHandler.js').then(
            (module) => new module.BackButtonHandler(game)
        );
    }

    /**
     * GameFlowMediator Factory
     */
    static createGameFlowMediator(game, uiManager, authService, shieldManager) {
        return import('./GameFlowMediator.js').then(
            (module) => new module.default(game, uiManager, authService, shieldManager)
        );
    }

    /**
     * GameEventHandler Factory
     */
    static createGameEventHandler(game) {
        return import('./GameEventHandler.js').then((module) => new module.default(game));
    }

    /**
     * SettingsController Factory
     */
    static createSettingsController(game) {
        return import('./SettingsController.js').then((module) => new module.default(game));
    }
}

export default ManagerFactory;

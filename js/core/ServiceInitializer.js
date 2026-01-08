import CONFIG from '../config/Config.js';
import registry from './Registry.js';

// 매니저/클래스 임포트
import ThemeManager from '../ui/managers/ThemeManager.js';
import Player from '../entities/Player.js';
import BulletManager from '../game/managers/BulletManager.js'; // Canvas 2D 버전 (백업)
import PixiBulletManager from '../game/managers/PixiBulletManager.js'; // WebGL 버전
import BulletSpawner from '../game/managers/BulletSpawner.js';
import GameFlowManager from '../game/managers/GameFlowManager.js';
import BackgroundManager from '../game/managers/BackgroundManager.js';
import PixiNebulaManager from '../game/managers/PixiNebulaManager.js';
import EffectManager from '../game/managers/EffectManager.js';
import CameraManager from '../game/managers/CameraManager.js';
import ShieldManager from '../game/managers/ShieldManager.js';
import LogManager from '../utils/LogManager.js';
import HintManager from '../ui/managers/HintManager.js';
import UIManager from '../ui/managers/UIManager.js';
import InputHandler from './InputHandler.js';
import StartScreen from '../ui/StartScreen.js';
import GameOverPopup from '../ui/popups/GameOverPopup.js';
import TextureAtlasManager from '../game/managers/TextureAtlasManager.js'; // Added
import { createStartScreenCallbacks, createGameOverCallbacks } from '../game/GameCallbacks.js';

// 싱글톤 서비스 임포트
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import { hapticManager } from '../services/HapticManager.js';
import { soundManager } from '../services/SoundManager.js';
import { adsManager } from '../services/AdsManager.js';
import authManager from '../services/AuthManager.js';
import { localization } from '../config/Localization.js';

// 컨트롤러 임포트
import { GameUIController } from '../ui/managers/GameUIController.js';
import { GameLoopController } from './GameLoopController.js';
import { BackButtonHandler } from '../services/BackButtonHandler.js';

/**
 * ServiceInitializer.js
 * Game 인스턴스에 필요한 모든 서비스와 매니저의 인스턴스화 및 조립을 담당합니다.
 */
export class ServiceInitializer {
    static initialize(game) {
        console.log('[ServiceInitializer] 초기화 시작...');

        // 0. 테마 시스템 초기화 (CSS 변수 설정)
        ThemeManager.init();

        // 1. 기본 인프라 및 싱글톤 등록
        registry.register('game', game);
        registry.register('localization', localization);
        registry.register('sound', soundManager);
        registry.register('ads', adsManager);
        registry.register('auth', authManager);
        registry.register('supabase', supabaseManager);
        registry.register('haptic', hapticManager);

        // 2. 엔진 관련 매니저 생성 및 등록
        const shieldManager = registry.register('shield', new ShieldManager(game));
        const logManager = registry.register('logger', new LogManager(game));
        const hintManager = registry.register('hint', new HintManager(localization));
        const uiManager = registry.register('ui', new UIManager());

        // Supabase 로거 설정
        supabaseManager.setLogger(logManager);

        // 의존성 수동 연결 (기존 구조 호환)
        uiManager.setGame(game);
        uiManager.popupManager.setGame(game);

        // 3. 그래픽 및 입력 매니저 (TextureAtlasManager 생성)
        const textureAtlasManager = registry.register('atlas', new TextureAtlasManager());
        const backgroundManager = registry.register(
            'background',
            new BackgroundManager(game.canvas.width, game.canvas.height)
        );

        // Pixi Nebula Manager (Pixi가 준비되었을 때만)
        if (game.pixiReady) {
            registry.register(
                'pixiNebula',
                new PixiNebulaManager(game.pixiApp, game.canvas.width, game.canvas.height)
            );
            // BackgroundManager의 성운 비활성화 (Pixi가 대신 처리)
            backgroundManager.nebulaEnabled = false;
        }

        const effectManager = registry.register('effect', new EffectManager(textureAtlasManager));
        const camera = registry.register(
            'camera',
            new CameraManager(game.canvas.width, game.canvas.height)
        );
        effectManager.setCamera(camera);

        // 4. 게임 엔티티 및 로직 매니저 (Player 생성 후 InputHandler 주입)
        const player = registry.register('player', new Player());

        // BulletManager: Pixi.js가 준비되었으면 WebGL 버전 사용, 아니면 Canvas 2D 사용
        let bulletManager;
        if (game.pixiReady) {
            bulletManager = registry.register('bullet', new PixiBulletManager(game.pixiApp));
        } else {
            console.warn('[ServiceInitializer] Pixi.js not ready, using Canvas 2D BulletManager');
            bulletManager = registry.register('bullet', new BulletManager(textureAtlasManager));
        }

        const bulletSpawner = registry.register('spawner', new BulletSpawner(bulletManager));
        const gameFlowManager = registry.register('flow', new GameFlowManager(game));

        // Player가 생성된 후 InputHandler 생성
        const inputHandler = registry.register(
            'input',
            new InputHandler(game.canvas, player, () => game.state)
        );

        // 5. UI 화면 및 팝업 (가장 마지막에 생성)
        const screens = {
            start: new StartScreen('start-screen', createStartScreenCallbacks(game), localization),
            gameover: new GameOverPopup(
                'game-over-screen',
                uiManager.popupManager,
                game,
                localization,
                createGameOverCallbacks(game)
            )
        };
        registry.register('screens', screens);

        // 6. Game 인스턴스 멤버 변수 할당
        Object.assign(game, {
            shieldManager,
            logManager,
            hintManager,
            uiManager,
            player,
            bulletManager,
            bulletSpawner,
            gameFlowManager,
            backgroundManager,
            effectManager,
            camera,
            inputHandler,
            textureAtlasManager, // Atlas 추가
            screens,
            soundManager,
            adsManager,
            authManager,
            localization,
            consentManager: uiManager.popupManager.consentPopup
        });

        // 7. 컨트롤러 및 핸들러 등록
        const uiController = registry.register('uiController', new GameUIController(game));
        const loopController = registry.register('loopController', new GameLoopController(game));
        const backButtonHandler = registry.register('backButton', new BackButtonHandler(game));

        // 컨트롤러 할당
        game.uiController = uiController;
        game.loopController = loopController;
        game.backButtonHandler = backButtonHandler;

        // 8. 초기 UI 설정
        uiManager.initSafeArea();
        screens.start.updateTitle(localization);
        uiManager.setDevMode(CONFIG.isDev);

        if (uiManager.popupManager && uiManager.popupManager.settingsPopup) {
            uiManager.popupManager.settingsPopup.updateSoundButtons();
        }

        screens.start.updateButtonStatus(localization);
        shieldManager.updateUI();
        hintManager.startCycle();

        console.log('[ServiceInitializer] 초기화 완료.');
    }
}

export default ServiceInitializer;

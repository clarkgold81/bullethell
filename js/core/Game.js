import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import registry from './Registry.js';
import * as PIXI from 'pixi.js';
import ServiceInitializer from './ServiceInitializer.js';
import { platformService } from '../services/PlatformService.js';
import { bootstrapper } from './Bootstrapper.js';
import AnalyticsService from '../services/AnalyticsService.js';
import { delay } from '../utils/AsyncUtils.js';
import { gsap } from 'gsap';
import { AnalyticsEvents } from '../config/Constants.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';
import { persistenceService } from '../services/PersistenceService.js';
import { STORAGE_KEYS } from '../utils/StorageKeys.js';

/**
 * Game.js
 * 게임의 메인 로직과 루프를 관리하는 핵심 클래스입니다.
 */
export default class Game {
    /** @type {import('../ui/managers/UIManager.js').default} */
    uiManager;
    /** @type {import('../services/SoundService.js').SoundService} */
    soundManager;
    /** @type {import('../config/Localization.js').Localization} */
    localization;
    /** @type {Object.<string, any>} */
    screens;

    /** @type {import('../managers/CameraManager.js').default} */
    camera;
    /** @type {import('../managers/BackgroundManager.js').default} */
    backgroundManager;
    /** @type {import('../ui/managers/GameUIController.js').GameUIController} */
    uiController;
    /** @type {import('../services/BackButtonHandler.js').BackButtonHandler} */
    backButtonHandler;
    /** @type {import('../entities/Player.js').default} */
    player;
    /** @type {import('../managers/BulletManager.js').default} */
    bulletManager;
    /** @type {import('../managers/BulletSpawner.js').default} */
    bulletSpawner;
    /** @type {import('../managers/effects/EffectManager.js').default} */
    effectManager;
    /** @type {import('./GameLoopController.js').GameLoopController} */
    loopController;
    /** @type {import('../managers/GameFlowManager.js').default} */
    gameFlowManager;
    /** @type {import('../services/AuthService.js').AuthService} */
    authService;
    /** @type {import('../services/AdService.js').AdService} */
    adService;
    /** @type {import('../services/EnergyService.js').EnergyService} */
    energyService;
    /** @type {import('./InputHandler.js').default} */
    inputHandler;
    /** @type {import('../managers/LogManager.js').default} */
    logManager;
    /** @type {import('../ui/managers/HintManager.js').default} */
    hintManager;
    /** @type {Promise<any> | undefined} 게임 종료 후 점수 제출 작업 */
    scoreSyncPromise;
    /** @type {any} */
    consentManager;
    /** @type {import('../states/GameStateManager.js').default} */
    stateManager;
    /** @type {number} */
    playCount = 0;
    /** @type {number} */
    persistentPlayCount = 0;
    /** @type {import('./GameFlowMediator.js').default | null} */
    flowMediator = null;
    /** @type {any} */
    eventHandler;
    /** @type {any} */
    settingsController;

    constructor(canvasId) {
        // Logger 초기화 (Factory Pattern)
        this.logger = LoggerFactory.create('Game');

        /** @type {HTMLCanvasElement} */
        this.canvas = /** @type {any} */ (document.getElementById(canvasId));
        /** @type {CanvasRenderingContext2D} */
        this.ctx = /** @type {any} */ (this.canvas.getContext('2d'));

        // Pixi.js Application (WebGL 렌더링)
        this.pixiApp = new PIXI.Application();
        this.pixiReady = false;

        /** @type {import('pixi.js').Container | null} */
        this.pixiGameLayer = null;
        /** @type {import('pixi.js').Container | null} */
        this.pixiUILayer = null;
        /** @type {import('../managers/PixiNebulaManager.js').default | null} */
        this.pixiNebula = null;

        this.registry = registry;

        // 상태 요약 변수들
        this.state = GameState.START;
        this.score = 0;
        /** 이번 판 근접 회피 보너스 점수 */
        this.grazeBonus = 0;
        /** @type {import("../utils/GrazeScorer.js").default | null} */
        this.grazeScorer = null;
        this.startTime = 0;
        this.introStartTime = 0;
        this.pauseStartTime = 0;
        this.playCount = 0;
        this.persistentPlayCount = 0;
        this.consecutiveRestartCount = 0;
        this.hasRevived = false;
        this.shieldUsedThisRun = false;
        const savedShield = Boolean(persistenceService.getItem(STORAGE_KEYS.SHIELD_EQUIPPED));
        this.isShieldEquipped = savedShield;
        if (savedShield && this.player) {
            this.player.hasShield = true;
        }
        this.deathTime = 0;
        this.lastTime = 0;
        this.backEventCleanup = null;

        // 리사이즈 처리
        this.canvas.width = CONFIG.canvasWidth;
        this.canvas.height = CONFIG.canvasHeight;

        // 이벤트 바인딩은 GameEventHandler에서 처리하도록 ServiceInitializer에서 구성됨
        // this.eventHandler.bindEvents(); // [Remv] Moved inside GameEventHandler constructor or bindEvents called in ServiceInitializer (need to check)

        this.introStartX = 0;
        this.introStartY = 0;
        this.cachedStartPlayerX = undefined;
        this.cachedStartPlayerY = undefined;
    }

    /**
     * 공통 모달 텍스트 업데이트
     */
    updateModalLocalization() {
        const btnConfirm = document.getElementById('btn-modal-confirm');
        const btnCancel = document.getElementById('btn-modal-cancel');
        if (btnConfirm) btnConfirm.textContent = this.localization.get('btn_confirm');
        if (btnCancel) btnCancel.textContent = this.localization.get('btn_cancel');
    }

    async init() {
        try {
            // Pixi.js Application 초기화 (WebGL 렌더링)
            // Cap high-DPR mobile render targets to avoid multiplying WebGL work.
            const devicePixelRatio = window.devicePixelRatio || 1;
            const renderResolution = Math.min(devicePixelRatio, 2);

            await this.pixiApp.init({
                width: CONFIG.canvasWidth,
                height: CONFIG.canvasHeight,
                backgroundColor: 0x000000,
                backgroundAlpha: 0, // 투명 배경 (Canvas 2D 위에 겹침)
                antialias: renderResolution <= 1,
                resolution: renderResolution,
                autoDensity: true,
                // Rendering is driven by GameLoopController so Pixi does not run a second RAF loop.
                autoStart: false
            });

            // Keep this explicit as a guard for Pixi versions/configurations that start the ticker.
            this.pixiApp.ticker.stop();

            // 레이어 분리: gameLayer (카메라 변환 적용) + uiLayer (고정)
            this.pixiGameLayer = new PIXI.Container();
            this.pixiGameLayer.label = 'GameLayer';
            this.pixiGameLayer.isRenderGroup = true; // [Opt] v8 Render Group Optimization
            this.pixiApp.stage.addChild(this.pixiGameLayer);

            this.pixiUILayer = new PIXI.Container();
            this.pixiUILayer.label = 'UILayer';
            this.pixiUILayer.isRenderGroup = true; // [Opt] v8 Render Group Optimization
            this.pixiApp.stage.addChild(this.pixiUILayer);

            // [Perf Opt] 레이어 레벨 전역 BlurFilter 제거
            // 총알/파티클 텍스처 자체에 글로우가 베이킹되어 있어 필터 없이도 네온 비주얼이 유지되며,
            // 매 프레임 GPU 오프스크린 FBO 렌더 패스를 없애 모바일/웹뷰 프레임 드랍을 방지합니다.

            // Pixi canvas를 기존 canvas 위에 배치
            const gameContent = document.getElementById('game-content');
            gameContent.insertBefore(this.pixiApp.canvas, this.canvas);

            // Pixi canvas 스타일 조정 (#gameCanvas(z-index:1) 위에 올라와야 클릭 수신 가능)
            this.pixiApp.canvas.id = 'pixiCanvas';
            this.pixiApp.canvas.style.position = 'absolute';
            this.pixiApp.canvas.style.top = '0';
            this.pixiApp.canvas.style.left = '0';
            this.pixiApp.canvas.style.width = '100%';
            this.pixiApp.canvas.style.height = '100%';
            this.pixiApp.canvas.style.zIndex = '5';
            this.pixiApp.canvas.style.pointerEvents = 'auto'; // UI 레이어 클릭 수신 (인게임 중에는 none으로 전환)

            this.pixiReady = true;

            // 서비스 초기화 (Factory 기반 Lazy Loading)
            await ServiceInitializer.initialize(this);

            // 공통 UI 요소 텍스트 수동 설정 (추후 UIManager로 완전 이관 검토)
            this.updateModalLocalization();

            // 설정 모달 및 사운드 토글 콜백 등록
            this.settingsController.setupCallbacks();

            // 다국어 적용
            this.localization.apply();

            // 앱 오픈 로그
            AnalyticsService.logEvent(AnalyticsEvents.APP_OPEN);

            // 개발 도구 초기화 (비동기)
            bootstrapper.initDevTools(this);

            // 백버튼 설정
            platformService.configureBackInterception(true, () => {
                this.backButtonHandler.onBackPress(false);
            });

            // 웹 백버튼 시뮬레이션
            window.addEventListener('popstate', (e) => {
                this.backButtonHandler.onBackPress(true);
            });

            // 시스템 부팅 및 에셋 로딩
            this.uiManager.showLoading();

            const minLoadingTime = 2500; // 최소 로딩 시간 2.5초
            const bootStartTime = performance.now();
            this.logger.log('Boot sequence started. Interaction Locked.');

            try {
                await bootstrapper.boot(this);
            } catch (bootError) {
                this.logger.error('Boot failed:', bootError);
                this.uiManager.hideLoading();
                throw new Error('Failed to load game resources: ' + bootError.message);
            }

            // 오디오 컨텍스트 재개 시도
            this.soundManager.resumeContext();

            // 최소 로딩 시간 보장
            const elapsed = performance.now() - bootStartTime;
            const remainingTime = Math.max(0, minLoadingTime - elapsed);

            if (remainingTime > 0) {
                this.logger.log(`Waiting for minimum loading time: ${remainingTime.toFixed(0)}ms`);
                await delay(remainingTime);
            }
            this.logger.log('Boot completed. Transitioning to start screen sequence.');

            // [Remv] flowMediator is now created and assigned in ServiceInitializer
            // this.flowMediator = new GameFlowMediator(...);

            // [Refactor] Game Loop Start - 리워드/온보딩 팝업 표시 전 루프를 시작하여 배경 렌더링 유지
            this.loopController.start();

            if (this.isShieldEquipped && this.player) {
                this.player.hasShield = true;
                if (this.screens && this.screens.start) {
                    this.screens.start.updateShieldStatus();
                }
            }

            // 약관 동의, 온보딩, 보상 팝업 시퀀스를 Mediator에 위임 (홈 화면 진입 시 배너 노출 포함)
            if (this.flowMediator) {
                await this.flowMediator.handleInitializationFlow();
            }
        } catch (error) {
            this.logger.error('Initialization failed:', error);

            // 로딩 화면 숨기기
            if (this.uiManager) {
                this.uiManager.hideLoading();
            }

            // 에러 다이얼로그 표시
            if (this.uiManager?.popupManager?.systemPopup) {
                this.uiManager.popupManager.systemPopup.show({
                    title: '초기화 실패',
                    message: '게임을 시작할 수 없습니다.\n다시 시도하시겠습니까?',
                    confirmText: '재시작',
                    onConfirm: () => {
                        this.logger.log('User chose to reload after init failure');
                        window.location.reload();
                    }
                });
            } else {
                // Fallback
                const shouldReload = confirm(
                    '게임 초기화에 실패했습니다.\n페이지를 새로고침하시겠습니까?'
                );
                if (shouldReload) {
                    window.location.reload();
                }
            }

            // 에러를 상위로 전파 (ErrorBoundary가 처리)
            throw error;
        }
    }

    destroy() {
        this.logger.log('Starting cleanup...');

        // 1. 게임 루프 중지 (가장 먼저)
        if (this.loopController) {
            this.loopController.stop();
            this.loopController = null;
        }

        // 2. 모든 매니저 정리 (순서 중요 - UI 먼저, 서비스 나중)
        const managers = [
            // Flow Mediator
            'flowMediator',

            // UI 레이어 (사용자 인터랙션 차단)
            'uiManager',
            'uiController',
            'hintManager',

            // 게임 로직
            'gameFlowManager',
            'stateManager',
            'bulletManager',
            'bulletSpawner',
            'effectManager',

            // 엔티티
            'player',

            // 렌더링
            'camera',
            'backgroundManager',

            // 입력
            'inputHandler',

            // 서비스 (마지막)
            'soundManager',
            'adsManager',
            'authManager',
            'backButtonHandler',
            'logManager',
            'consentManager'
        ];

        managers.forEach((key) => {
            if (this[key]) {
                if (typeof this[key].destroy === 'function') {
                    try {
                        this[key].destroy();
                    } catch (e) {
                        this.logger.error(`Failed to destroy ${key}:`, e);
                    }
                }
                this[key] = null;
            }
        });

        // 3. 이벤트 리스너 제거
        if (this.eventHandler) {
            this.eventHandler.unbindEvents();
            this.eventHandler = null;
        }

        if (this.backEventCleanup) {
            try {
                this.backEventCleanup();
            } catch (e) {
                this.logger.error('Failed to cleanup back event:', e);
            }
            this.backEventCleanup = null;
        }

        // 4. Canvas 정리
        if (this.ctx) {
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
            this.ctx = null;
        }
        this.canvas = null;

        // 5. Registry 정리 (순환 참조 방지)
        if (this.registry) {
            if (typeof this.registry.clear === 'function') {
                this.registry.clear();
            }
            this.registry = null;
        }

        // 6. 기타 참조 정리
        this.screens = null;
        this.localization = null;

        this.logger.log('Cleanup complete');
    }

    setPixiUIInteractive(interactive) {
        if (this.pixiApp?.canvas) {
            this.pixiApp.canvas.style.pointerEvents = interactive ? 'auto' : 'none';
        }
    }

    /**
     * 게임 시작 (인트로 상태로 진입)
     */
    startGame(invincible = false) {
        this.logManager.log('GAMEPLAY', 'GAME_START');
        // 시작 화면 전용 글로우는 실제 게임 진입과 동시에 숨긴다.
        this.player?.renderer?.setStartShieldState?.('hidden');
        // 스타트 실드 적용 및 리셋
        if (this.isShieldEquipped) {
            this.player.hasShield = true;
            this.isShieldEquipped = false;
            persistenceService.setItem(STORAGE_KEYS.SHIELD_EQUIPPED, false);
        } else {
            this.player.hasShield = false;
            persistenceService.setItem(STORAGE_KEYS.SHIELD_EQUIPPED, false);
        }
        if (this.screens && this.screens.start) {
            this.screens.start.updateShieldStatus();
        }
        this.stateManager.changeState(GameState.INTRO, { invincible });
    }

    /**
     * 하위 호환성을 위해 남겨둔 백버튼 이벤트 처리
     */
    async onBackPress(fromPopState = false) {
        return this.backButtonHandler.onBackPress(fromPopState);
    }

    /**
     * 게임 오버 상태로 전환
     */
    gameOver() {
        this.stateManager.changeState(GameState.GAME_OVER);
    }

    /**
     * 외부 위임 용 유틸리티 메서드들
     */
    update(dt) {
        this.loopController.update(dt);
    }

    draw() {
        this.loopController.draw();
    }

    recalcStartScreenPosition() {
        this.uiController.recalcStartScreenPosition();
    }

    updateStartScreenPlayerPosition() {
        this.uiController.updateStartScreenPlayerPosition();
    }
}

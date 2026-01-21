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
import { AnalyticsEvents, SoundKeys } from '../config/Constants.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';
import GameFlowMediator from './GameFlowMediator.js';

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
    /** @type {import('../managers/ShieldManager.js').default} */
    shieldManager;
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
    /** @type {import('../managers/EffectManager.js').default} */
    effectManager;
    /** @type {import('./GameLoopController.js').GameLoopController} */
    loopController;
    /** @type {import('../managers/GameFlowManager.js').default} */
    gameFlowManager;
    /** @type {import('../services/AuthService.js').AuthService} */
    authService;
    /** @type {import('../services/AdService.js').AdService} */
    adService;
    /** @type {import('./InputHandler.js').default} */
    inputHandler;
    /** @type {import('../utils/LogManager.js').default} */
    logManager;
    /** @type {import('../ui/managers/HintManager.js').default} */
    hintManager;
    /** @type {any} */
    consentManager;
    /** @type {import('../states/GameStateManager.js').default} */
    stateManager;
    /** @type {number} */
    playCount = 0;
    /** @type {number} */
    persistentPlayCount = 0;
    /** @type {number} */
    interstitialCounter = 0;
    /** @type {import('./GameFlowMediator.js').default | null} */
    flowMediator = null;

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
        this.startTime = 0;
        this.introStartTime = 0;
        this.pauseStartTime = 0;
        this.playCount = 0;
        this.persistentPlayCount = 0;
        this.interstitialCounter = 0;
        this.consecutiveRestartCount = 0;
        this.hasRevived = false;
        this.deathTime = 0;
        this.lastTime = 0;
        this.backEventCleanup = null;

        // 리사이즈 처리
        this.canvas.width = CONFIG.canvasWidth;
        this.canvas.height = CONFIG.canvasHeight;

        // [Fix] 이벤트 리스너 바인딩 (참조 유지)
        this.onVisibilityChange = this.handleVisibilityChange.bind(this);

        // 서비스 초기화는 init()에서 Pixi.js 초기화 후 수행됨
        // ServiceInitializer.initialize(this)를 init()로 이동

        // 화면 리사이즈 처리 리스너
        this.setupResizeListener();

        this.introStartX = 0;
        this.introStartY = 0;
        this.cachedStartPlayerX = undefined;
        this.cachedStartPlayerY = undefined;
    }

    /**
     * 설정 팝업의 콜백들을 설정합니다.
     */
    setupSettingsCallbacks() {
        this.uiManager.popupManager.settingsPopup.setCallbacks({
            onBGMToggle: (isEnabled) => {
                if (isEnabled) {
                    if (this.state === GameState.START) {
                        this.soundManager.playBGM(SoundKeys.BGM_LOBBY);
                    } else if (
                        this.state === GameState.PLAYING ||
                        this.state === GameState.GAME_OVER
                    ) {
                        this.soundManager.playBGM('bgm', 0.05);
                    }
                } else {
                    this.soundManager.stopBGM();
                }
            },
            onSFXToggle: (isEnabled) => {
                // SFX 토글 시 필요한 로직이 있다면 여기에 추가
            },
            getLink: (type) => {
                const lang = this.localization.lang;
                const platform = CONFIG.PLATFORM;

                if (type === 'terms') {
                    return lang === 'ko' ? 'terms_ko.html' : 'terms_en.html';
                }

                // 개인정보처리방침
                if (platform === 'TOSS') {
                    return lang === 'ko' ? 'privacy_toss_ko.html' : 'privacy_toss_en.html';
                }
                if (platform === 'GOOGLE') {
                    return lang === 'ko' ? 'privacy_google_ko.html' : 'privacy_google_en.html';
                }

                return lang === 'ko' ? 'privacy_google_ko.html' : 'privacy_google_en.html';
            },
            onNameChange: async (currentName) => {
                if (this.uiManager.popupManager) {
                    const newName = await this.uiManager.popupManager.handleNameChangeFlow(
                        currentName,
                        undefined
                    );
                    return newName;
                }
                return null;
            },
            onDeleteAccount: async () => {
                const title = this.localization.get('delete_account_confirm_title') || '계정 삭제';
                const lang = this.localization.lang;
                const url = lang === 'ko' ? 'data-deletion.html' : 'data-deletion_en.html';
                this.uiManager.popupManager.webViewPopup.show(url, title);
            },
            onLanguageChange: () => {
                this.screens.start.updateTitle(this.localization);
                this.screens.start.updateButtonStatus(this.localization);
                this.shieldManager.updateUI();
                this.updateModalLocalization();
                this.uiManager.popupManager.settingsPopup.loadUserInfo();
                if (this.screens.gameover) this.screens.gameover.updateLocalization();
            }
        });
    }

    /**
     * 리사이즈 리스너 설정
     */
    setupResizeListener() {
        this.onResize = () => {
            // 입력 기능 활성화 중 리사이즈(키보드 등) 무시
            if (
                document.activeElement &&
                (document.activeElement.tagName === 'INPUT' ||
                    document.activeElement.tagName === 'TEXTAREA')
            ) {
                return;
            }

            // [Toss Fix] 토스 플랫폼에서는 키보드 팝업 등으로 인한 리사이즈를 무시함
            // main.js의 전역 resizeCount를 활용하거나 독자적으로 체크
            if (
                CONFIG.PLATFORM === 'TOSS' &&
                typeof window['game'] !== 'undefined' &&
                window['game'].initialized
            ) {
                return;
            }

            // [플리커링 수정] 캔버스의 width/height를 직접 재설정하면 캔버스 내용이 즉시 지워지며 깜빡임이 발생합니다.
            // 현재 해상도는 CONFIG에서 고정되어 있으며 크기 조절은 main.js에서 CSS transform: scale()로 처리하므로
            // 여기서 width/height를 건드릴 필요가 없습니다.

            if (this.camera) this.camera.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
            if (this.backgroundManager)
                this.backgroundManager.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
            if (this.pixiNebula) this.pixiNebula.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
            if (this.uiController) this.uiController.recalcStartScreenPosition();
        };
        window.addEventListener('resize', this.onResize);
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

    // 실드 관련 Getter/Setter (ShieldManager로 위임)
    get shieldCount() {
        return this.shieldManager.count;
    }
    set shieldCount(v) {
        this.shieldManager.count = v;
    }
    get isShieldActive() {
        return this.shieldManager.isActive;
    }
    set isShieldActive(v) {
        this.shieldManager.isActive = v;
    }
    get isShieldSelected() {
        return this.shieldManager.isSelected;
    }
    set isShieldSelected(v) {
        this.shieldManager.isSelected = v;
    }

    async init() {
        try {
            // Pixi.js Application 초기화 (WebGL 렌더링)
            await this.pixiApp.init({
                width: CONFIG.canvasWidth,
                height: CONFIG.canvasHeight,
                backgroundColor: 0x000000,
                backgroundAlpha: 0, // 투명 배경 (Canvas 2D 위에 겹침)
                antialias: true,
                resolution: window.devicePixelRatio || 1,
                autoDensity: true
            });

            // 레이어 분리: gameLayer (카메라 변환 적용) + uiLayer (고정)
            this.pixiGameLayer = new PIXI.Container();
            this.pixiGameLayer.label = 'GameLayer';
            this.pixiApp.stage.addChild(this.pixiGameLayer);

            this.pixiUILayer = new PIXI.Container();
            this.pixiUILayer.label = 'UILayer';
            this.pixiApp.stage.addChild(this.pixiUILayer);

            // Bloom 필터 (글로우) 효과 적용 (PixiJS v8 내장 BlurFilter 활용)
            // 전용 BloomFilter 유틸이 없으므로 가벼운 블러로 글로우 효과 미세 적용
            const blurFilter = new PIXI.BlurFilter();
            blurFilter.strength = 1; // 아주 미세한 글로우 (Pixi 8.3+: use strength not blur)
            blurFilter.quality = 2;
            this.pixiGameLayer.filters = [blurFilter];

            // Pixi canvas를 기존 canvas 위에 배치
            const gameContent = document.getElementById('game-content');
            gameContent.insertBefore(this.pixiApp.canvas, this.canvas);

            // Pixi canvas 스타일 조정
            this.pixiApp.canvas.id = 'pixiCanvas';
            this.pixiApp.canvas.style.position = 'absolute';
            this.pixiApp.canvas.style.top = '0';
            this.pixiApp.canvas.style.left = '0';
            this.pixiApp.canvas.style.pointerEvents = 'none'; // 터치 이벤트는 기존 canvas로

            this.pixiReady = true;

            // 서비스 초기화 (Factory 기반 Lazy Loading)
            await ServiceInitializer.initialize(this);

            // 공통 UI 요소 텍스트 수동 설정 (추후 UIManager로 완전 이관 검토)
            this.updateModalLocalization();

            // 설정 모달 및 사운드 토글 콜백 등록
            this.setupSettingsCallbacks();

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

            // GameFlowMediator 생성 및 초기화 흐름 위임
            this.flowMediator = new GameFlowMediator(
                this,
                this.uiManager,
                this.authService,
                this.shieldManager
            );

            // [Refactor] Game Loop Start - 리워드/온보딩 팝업 표시 전 루프를 시작하여 배경 렌더링 유지
            this.loopController.start();

            // 약관 동의, 온보딩, 보상 팝업 시퀀스를 Mediator에 위임
            await this.flowMediator.handleInitializationFlow();

            // 로그인 완료 후 실드 개수 동기화
            if (this.authService.isLoggedIn) {
                await this.shieldManager.loadFromStorage();
            }

            document.addEventListener('visibilitychange', this.onVisibilityChange);

            // 광고 배너 노출
            if (CONFIG.PLATFORM === 'GOOGLE') {
                this.adService.showBanner();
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
            'shieldManager',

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
        document.removeEventListener('visibilitychange', this.onVisibilityChange);

        // resize 리스너 제거
        if (this.onResize) {
            window.removeEventListener('resize', this.onResize);
            this.onResize = null;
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

    handleVisibilityChange() {
        if (document.hidden) {
            AnalyticsService.logEvent(AnalyticsEvents.GAME_PAUSE);
            this.soundManager.suspendContext();
            this.soundManager.stopBGM();
            this.pauseStartTime = performance.now();
        } else {
            AnalyticsService.logEvent(AnalyticsEvents.GAME_RESUME);
            this.soundManager.resumeContext();

            if (this.pauseStartTime > 0) {
                const pauseDuration = performance.now() - this.pauseStartTime;

                if (this.state === GameState.PLAYING || this.state === GameState.INTRO) {
                    this.startTime += pauseDuration;
                    this.introStartTime += pauseDuration;
                }
                this.pauseStartTime = 0;

                if (this.state === GameState.PLAYING || this.state === GameState.INTRO) {
                    this.soundManager.playBGM('bgm', 0.1);
                }
            }
        }
    }

    /**
     * 게임 시작 (인트로 상태로 진입)
     */
    startGame(invincible = false) {
        this.logManager.log('GAMEPLAY', 'GAME_START', {
            shield_used: this.isShieldSelected
        });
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

    showShieldOfferModal() {
        this.uiController.showShieldOfferModal();
    }

    async handleShieldAdReward() {
        await this.uiController.handleShieldAdReward();
    }
}

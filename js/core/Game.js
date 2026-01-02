import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import registry from './Registry.js';
import ServiceInitializer from './ServiceInitializer.js';
import { platformManager } from '../services/PlatformManager.js';
import { bootstrapper } from './Bootstrapper.js';
import AnalyticsManager from '../services/AnalyticsManager.js';

/**
 * Game.js
 * 게임의 메인 로직과 루프를 관리하는 핵심 클래스입니다.
 */
export default class Game {
  /** @type {import('../ui/managers/UIManager.js').default} */
  uiManager;
  /** @type {import('../services/SoundManager.js').SoundManager} */
  soundManager;
  /** @type {import('../config/Localization.js').Localization} */
  localization;
  /** @type {Object.<string, any>} */
  screens;
  /** @type {import('../game/managers/ShieldManager.js').default} */
  shieldManager;
  /** @type {import('../game/managers/CameraManager.js').default} */
  camera;
  /** @type {import('../game/managers/BackgroundManager.js').default} */
  backgroundManager;
  /** @type {import('../ui/managers/GameUIController.js').GameUIController} */
  uiController;
  /** @type {import('../services/BackButtonHandler.js').BackButtonHandler} */
  backButtonHandler;
  /** @type {import('../entities/Player.js').default} */
  player;
  /** @type {import('../game/managers/BulletManager.js').default} */
  bulletManager;
  /** @type {import('../game/managers/BulletSpawner.js').default} */
  bulletSpawner;
  /** @type {import('../game/managers/EffectManager.js').default} */
  effectManager;
  /** @type {import('./GameLoopController.js').GameLoopController} */
  loopController;
  /** @type {import('../game/managers/GameFlowManager.js').default} */
  gameFlowManager;
  /** @type {import('../services/AuthManager.js').AuthManager} */
  authManager;
  /** @type {import('../services/AdsManager.js').AdsManager} */
  adsManager;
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

  constructor(canvasId) {
    /** @type {HTMLCanvasElement} */
    this.canvas = (/** @type {any} */ (document.getElementById(canvasId)));
    /** @type {CanvasRenderingContext2D} */
    this.ctx = (/** @type {any} */ (this.canvas.getContext('2d')));

    this.registry = registry;

    // 상태 요약 변수들
    this.state = GameState.START;
    this.score = 0;
    this.startTime = 0;
    this.introStartTime = 0;
    this.pauseStartTime = 0;
    this.playCount = 0;
    this.consecutiveRestartCount = 0;
    this.hasRevived = false;
    this.deathTime = 0;
    this.lastTime = 0;
    this.backEventCleanup = null;

    // 리사이즈 처리
    this.canvas.width = CONFIG.canvasWidth;
    this.canvas.height = CONFIG.canvasHeight;

    // 서비스 초기화 (Service Locator 패턴 도입)
    ServiceInitializer.initialize(this);

    // 공통 UI 요소 텍스트 수동 설정 (추후 UIManager로 완전 이관 검토)
    this.updateModalLocalization();

    // 설정 모달 및 사운드 토글 콜백 등록
    this.setupSettingsCallbacks();

    this.loop = this.loop.bind(this);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);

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
      onSoundToggle: () => {
        const isEnabled = this.soundManager.toggleGlobalSound();
        this.soundManager.playSFX('click');
        this.uiManager.popupManager.settingsPopup.updateSoundButtons();

        if (isEnabled && (this.state === GameState.PLAYING || this.state === GameState.GAME_OVER)) {
            this.soundManager.playBGM('bgm', 0.1);
        }
      },
      getLink: (type) => {
        const lang = this.localization.lang;
        if (type === 'terms') {
          return lang === 'ko' ? 'terms_ko.html' : 'terms_en.html';
        }
        return lang === 'ko' ? 'privacy_ko.html' : 'privacy_en.html';
      },
      onNameChange: async (currentName) => {
        if (this.uiManager.popupManager) {
          const newName = await this.uiManager.popupManager.handleNameChangeFlow(currentName, undefined);
          if (newName) localStorage.setItem('user_name', newName);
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
        this.uiManager.popupManager.settingsPopup.updateLanguageUI();
        this.uiManager.popupManager.settingsPopup.loadUserInfo();
        if (this.screens.gameover) this.screens.gameover.updateLocalization();
      }
    });
  }

  /**
   * 리사이즈 리스너 설정
   */
  setupResizeListener() {
    window.addEventListener('resize', () => {
      this.canvas.width = CONFIG.canvasWidth;
      this.canvas.height = CONFIG.canvasHeight;

      if (this.camera) this.camera.resize(this.canvas.width, this.canvas.height);
      if (this.backgroundManager) this.backgroundManager.resize(this.canvas.width, this.canvas.height);
      if (this.uiController) this.uiController.recalcStartScreenPosition();
    });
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
  get shieldCount() { return this.shieldManager.count; }
  set shieldCount(v) { this.shieldManager.count = v; }
  get isShieldActive() { return this.shieldManager.isActive; }
  set isShieldActive(v) { this.shieldManager.isActive = v; }
  get isShieldSelected() { return this.shieldManager.isSelected; }
  set isShieldSelected(v) { this.shieldManager.isSelected = v; }

  async init() {
    // 다국어 적용
    this.localization.apply();

    // 앱 오픈 로그
    AnalyticsManager.logAppOpen();

    // 개발 도구 초기화 (비동기)
    bootstrapper.initDevTools(this);

    // 백버튼 설정
    platformManager.configureBackInterception(true, () => {
      this.backButtonHandler.onBackPress(false);
    });

    // 웹 백버튼 시뮬레이션
    window.addEventListener('popstate', (e) => {
      this.backButtonHandler.onBackPress(true);
    });

    // 시스템 부팅 및 에셋 로딩
    this.uiManager.showLoading();
    this.uiManager.setInteractionLocked(true);

    const minLoadingTime = 2500; // 최소 로딩 시간 2.5초
    const bootStartTime = performance.now();

    await bootstrapper.boot(this);

    // 오디오 컨텍스트 재개 시도
    this.soundManager.resumeContext();

    // 최소 로딩 시간 보장
    const elapsed = performance.now() - bootStartTime;
    const remainingTime = Math.max(0, minLoadingTime - elapsed);

    if (remainingTime > 0) {
      await new Promise((resolve) => setTimeout(resolve, remainingTime));
    }

    const loadingScreen = document.getElementById('loading-screen');
    if (loadingScreen) {
      // 필수 약관 동의 확인
      if (this.uiManager.popupManager.consentPopup.hasConsented()) {
        loadingScreen.classList.remove('is-initial');
        AnalyticsManager.logLoadingComplete();

        setTimeout(() => {
          loadingScreen.classList.add('hidden');
          this.screens.start.show();
          AnalyticsManager.logStartScreenView();
        }, 500);
      } else {
        AnalyticsManager.logLoadingComplete();
        loadingScreen.classList.add('awaiting-consent');
        AnalyticsManager.logConsentView();

        this.uiManager.popupManager.consentPopup.show(
          () => {
            this.soundManager.playSFX('click');
            loadingScreen.classList.remove('awaiting-consent');
            loadingScreen.classList.remove('is-initial');
            loadingScreen.classList.add('hidden');
            
            this.screens.start.show();
            AnalyticsManager.logStartScreenView();

            this._handleDailyRewardAutoShow(800);
          },
          (url, title) => {
            this.uiManager.popupManager.webViewPopup.show(url, title);
          }
        );
      }
    }

    // 팝업 클래스 비동기 임포트 및 초기화
    const DailyRewardPopup = (await import('../ui/popups/DailyRewardPopup.js')).default;
    this.uiManager.popupManager.dailyRewardPopup = new DailyRewardPopup(
      this.uiManager.popupManager,
      this.shieldManager
    );

    const RankRewardPopup = (await import('../ui/popups/RankRewardPopup.js')).default;
    this.uiManager.popupManager.rankRewardPopup = new RankRewardPopup(
      this.uiManager.popupManager
    );

    // 팝업 닫힘 콜백 설정
    this.uiManager.popupManager.dailyRewardPopup.onHide = () => {
      this._handleRankRewardAutoShow();
    };

    this.uiManager.popupManager.rankRewardPopup.onHide = () => {
      this.uiManager.setInteractionLocked(false);
    };

    // 일일 보상 팝업 자동 표시 시도
    if (this.uiManager.popupManager.consentPopup.hasConsented()) {
      this._handleDailyRewardAutoShow(500);
    }

    // 로그인 완료 후 실드 개수 동기화
    if (this.authManager.isLoggedIn) {
      await this.shieldManager.loadFromStorage();
    }

    requestAnimationFrame(this.loop);

    document.addEventListener(
      'visibilitychange',
      this.handleVisibilityChange.bind(this)
    );

    // 5초 후에도 잠겨있을 경우 강제 해제 (안정성)
    setTimeout(() => {
      if (document.body.classList.contains('interact-lock')) {
        console.warn('[Game] Interaction still locked after 5s. Forcing unlock.');
        this.uiManager.setInteractionLocked(false);
      }
    }, 5000);

    // 광고 배너 노출
    this.adsManager.showBanner();
  }

  /**
   * 일일 보상 팝업 자동 표시 처리
   */
  async _handleDailyRewardAutoShow(delay = 0) {
    if (this.uiManager.popupManager.dailyRewardPopup) {
      setTimeout(async () => {
        try {
          const shown = await this.uiManager.popupManager.dailyRewardPopup.show();
          if (!shown) {
            this._handleRankRewardAutoShow();
          }
        } catch (e) {
          console.error('[DailyReward] Auto-show failed', e);
          this._handleRankRewardAutoShow();
        }
      }, delay);
    } else {
      this._handleRankRewardAutoShow();
    }
  }

  /**
   * 데일리 순위 보상 팝업 자동 표시 처리
   */
  async _handleRankRewardAutoShow() {
    const userId = this.authManager.getUserId();
    if (!userId) {
      this.uiManager.setInteractionLocked(false);
      return;
    }

    try {
      const { supabaseManager } = await import('../integrations/supabase/SupabaseManager.js');
      const status = /** @type {any} */ (await supabaseManager.getRankRewardStatus(userId));

      if (status && !status.alreadyClaimed && status.rewardCount > 0 && this.uiManager.popupManager.rankRewardPopup) {
        this.uiManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
        await this.shieldManager.loadFromStorage();
      } else {
        this.uiManager.setInteractionLocked(false);
      }
    } catch (e) {
      console.error('[RankReward] Failed to check reward', e);
      this.uiManager.setInteractionLocked(false);
    }
  }

  destroy() {
    document.removeEventListener(
      'visibilitychange',
      this.handleVisibilityChange
    );
    if (this.backEventCleanup) {
      this.backEventCleanup();
      this.backEventCleanup = null;
    }
    if (this.uiManager) {
      this.uiManager.destroy();
    }
  }

  handleVisibilityChange() {
    if (document.hidden) {
      this.soundManager.suspendContext();
      this.soundManager.stopBGM();
      this.pauseStartTime = performance.now();
    } else {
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

  startGame(invincible = false) {
    console.log('startGame', invincible);
    this.adsManager.hideBanner();
    this.adsManager.updateContextualPreload('game_start');

    this.stateManager.changeState(GameState.INTRO);
    AnalyticsManager.logGameStart(this.isShieldActive);

    this.playCount++;

    this.soundManager.playSFX('start', 1.0, 1.8);
    this.soundManager.fadeOutBGM(1.5);

    setTimeout(() => {
      if (this.state === GameState.INTRO || this.state === GameState.PLAYING) {
        this.soundManager.playBGM('bgm', 0.1);
      }
    }, 1800);

    this.screens.gameover.hide();
    this.screens.start.hide();

    this.camera.reset();

    const currentPlaceholderPos = this.uiController.recalcStartScreenPosition();
    if (currentPlaceholderPos) {
      this.player.x = currentPlaceholderPos.x;
      this.player.y = currentPlaceholderPos.y;
    }

    const startX = this.player.x;
    const startY = this.player.y;

    this.player.reset();

    if (this.shieldManager.useIfSelected()) {
      this.player.isShieldActive = true;
    } else {
      this.player.isShieldActive = false;
    }

    this.player.x = startX;
    this.player.y = startY;
    this.introStartX = startX;
    this.introStartY = startY;

    this.player.setInvincible(invincible);
    this.bulletManager.reset();
    this.bulletSpawner.reset();
    this.effectManager.reset();

    this.hasRevived = false;
    this.score = 0;
    this.startTime = performance.now();
    this.introStartTime = performance.now();

    this.uiManager.reset();
    this.uiManager.setGameUI(true);
    this.uiManager.setDevMode(CONFIG.isDev);

    const msg = this.localization.get('start_message');
    this.uiManager.showStartMessage(msg);

    if (!platformManager.isNative) {
      try {
        history.pushState(null, '', location.href);
      } catch (e) {
        console.error('History API not supported', e);
      }
    }
  }

  async onBackPress(fromPopState = false) {
    return this.backButtonHandler.onBackPress(fromPopState);
  }

  gameOver() {
    this.stateManager.changeState(GameState.GAME_OVER);
    this.uiManager.setGameUI(false);
    this.deathTime = performance.now();

    if (this.backEventCleanup) {
      this.backEventCleanup();
      this.backEventCleanup = null;
    }

    this.camera.startZoomSequence('gameover', this.player.x, this.player.y);

    this.effectManager.createExplosion(
      this.player.x,
      this.player.y,
      CONFIG.colors.primary,
      CONFIG.effects.explosionCount * 2,
      2.5
    );
    this.effectManager.shakeScreen();

    this.soundManager.fadeOutBGM(0.5);

    const finalElapsed = (this.deathTime - this.startTime) / 1000;
    this.score = Math.round(finalElapsed * CONFIG.gameplay.scoreMultiplier);

    AnalyticsManager.logGameOver(this.score, finalElapsed, this.player.isShieldActive);
    
    this.uiManager.updateTime(finalElapsed);
  }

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

  loop(timestamp) {
    this.loopController.loop(timestamp);
  }

  showShieldOfferModal() {
    this.uiController.showShieldOfferModal();
  }

  async handleShieldAdReward() {
    await this.uiController.handleShieldAdReward();
  }
}

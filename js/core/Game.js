/**
 * Game.js
 * 게임의 메인 로직과 루프를 관리하는 핵심 클래스입니다.
 */
import CONFIG from '../config/Config.js';
import Player from '../entities/Player.js';
import BulletManager from '../game/managers/BulletManager.js';
import BulletSpawner from '../game/managers/BulletSpawner.js';
import GameFlowManager from '../game/managers/GameFlowManager.js';
import InputHandler from './InputHandler.js';
import GameState from '../states/GameState.js';
import { adsManager } from '../services/AdsManager.js';
import { localization } from '../config/Localization.js';
import StartScreen from '../ui/StartScreen.js';
import GameOverPopup from '../ui/popups/GameOverPopup.js';
import BackgroundManager from '../game/managers/BackgroundManager.js';
import EffectManager from '../game/managers/EffectManager.js';
import UIManager from '../ui/managers/UIManager.js';
import { soundManager } from '../services/SoundManager.js';
import CameraManager from '../game/managers/CameraManager.js';
import HintManager from '../ui/managers/HintManager.js';
import ShieldManager from '../game/managers/ShieldManager.js';
import authManager from '../services/AuthManager.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import {
  createStartScreenCallbacks,
  createGameOverCallbacks,
} from '../game/GameCallbacks.js';
import { hapticManager } from '../services/HapticManager.js';
import AnalyticsManager from '../services/AnalyticsManager.js';
import { BackButtonHandler } from '../services/BackButtonHandler.js';
import { GameUIController } from '../ui/managers/GameUIController.js';
import { GameLoopController } from './GameLoopController.js';
import { platformManager } from '../services/PlatformManager.js';
import { bootstrapper } from './Bootstrapper.js';
import LogManager from '../utils/LogManager.js';

/**
 * 게임의 메인 로직과 루프를 관리하는 핵심 클래스입니다.
 */
export default class Game {
  constructor(canvasId) {
    /** @type {HTMLCanvasElement} */
    this.canvas = (/** @type {any} */ (document.getElementById(canvasId)));
    /** @type {CanvasRenderingContext2D} */
    this.ctx = (/** @type {any} */ (this.canvas.getContext('2d')));

    this.stateManager = null;
    this.consentManager = null;
    this.uiController = null;
    this.loopController = null;
    this.backButtonHandler = null;

    // 다국어 지원 엔진 초기화
    this.localization = localization;
    this.localization.apply();

    // 앱 오픈 로그
    AnalyticsManager.logAppOpen();

    this.backEventCleanup = null;

    // 리사이즈 처리
    this.canvas.width = CONFIG.canvasWidth;
    this.canvas.height = CONFIG.canvasHeight;

    this.state = GameState.START;
    this.score = 0;
    this.startTime = 0;
    this.introStartTime = 0;
    this.pauseStartTime = 0;

    this.playCount = 0;
    this.consecutiveRestartCount = 0;

    // ShieldManager로 실드 로직 통합
    this.shieldManager = new ShieldManager(this);

    // 통합 로그 매니저 (Supabase 로깅)
    this.logManager = new LogManager(this);
    
    // SupabaseManager에 로그 매니저 주입 (순환 참조 방지)
    supabaseManager.setLogger(this.logManager);

    // 힌트 시스템 관리 (HintManager로 이관)
    this.hintManager = new HintManager(this.localization);

    this.soundManager = soundManager;

    this.uiManager = new UIManager();
    this.uiManager.setGame(this); // UIManager에 게임 인스턴스 전달
    this.uiManager.popupManager.setGame(this); // PopupManager에도 게임 인스턴스 전달

    this.consentManager = this.uiManager.popupManager.consentPopup;

    this.player = new Player();
    this.bulletManager = new BulletManager();
    this.bulletSpawner = new BulletSpawner(this.bulletManager);
    this.gameFlowManager = new GameFlowManager(this);

    this.backgroundManager = new BackgroundManager(
      this.canvas.width,
      this.canvas.height
    );
    this.effectManager = new EffectManager();
    this.camera = new CameraManager(this.canvas.width, this.canvas.height);

    this.inputHandler = new InputHandler(
      this.canvas,
      this.player,
      () => this.state
    );

    // 콜백 팩토리 함수 사용
    this.screens = {
      start: new StartScreen(
        'start-screen',
        createStartScreenCallbacks(this),
        this.localization
      ),
      gameover: new GameOverPopup(
        'game-over-screen',
        this.localization,
        createGameOverCallbacks(this)
      ),
    };

    // 화면 설정 후 초기 SafeArea 계산
    this.uiManager.initSafeArea();

    this.screens.start.updateTitle(this.localization);

    this.adsManager = adsManager;
    this.authManager = authManager;
    this.hasRevived = false;
    this.deathTime = 0;

    this.lastTime = 0;

    // 시작 화면을 위해 초기 Dev Mode UI 설정 확인
    this.uiManager.setDevMode(CONFIG.isDev);
    if (this.uiManager.popupManager) {
      this.uiManager.popupManager.settingsPopup.updateSoundButtons();
    }
    // uiController가 아직 초기화되지 않았으므로 직접 호출
    if (this.screens.start) {
      this.screens.start.updateButtonStatus(this.localization);
    }
    this.shieldManager.updateUI();
    this.hintManager.startCycle();

    // uiController가 아직 초기화되지 않았으므로 직접 호출
    const btnConfirm = document.getElementById('btn-modal-confirm');
    const btnCancel = document.getElementById('btn-modal-cancel');
    if (btnConfirm)
      btnConfirm.textContent = this.localization.get('btn_confirm');
    if (btnCancel) btnCancel.textContent = this.localization.get('btn_cancel');

    // 설정 모달 및 사운드 토글 초기화
    this.uiManager.popupManager.settingsPopup.setCallbacks({
      onSoundToggle: () => {
        const isEnabled = this.soundManager.toggleGlobalSound();
        this.soundManager.playSFX('click');
        this.uiManager.popupManager.settingsPopup.updateSoundButtons();

        // BGM 확인
        if (isEnabled) {
          if (
            this.state === GameState.PLAYING ||
            this.state === GameState.GAME_OVER
          ) {
            this.soundManager.playBGM('bgm', 0.1);
          }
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
          const newName =
            await this.uiManager.popupManager.handleNameChangeFlow(currentName, undefined);
          
          if (newName) {
             // 즉시 로컬 스토리지 업데이트 (UI 깜빡임 방지)
             localStorage.setItem('user_name', newName);

             // 성공 시 리더보드가 열려있다면 이름 업데이트
             if (this.uiManager.popupManager.leaderboardPopup) {
               this.uiManager.popupManager.leaderboardPopup.updateCurrentUserName(
                 newName
               );
             }
          }
          return newName;
        }
        return null;
      },
      onDeleteAccount: async () => {
        const title =
          this.localization.get('delete_account_confirm_title') || '계정 삭제';
        const lang = this.localization.lang;
        const url =
          lang === 'ko' ? 'data-deletion.html' : 'data-deletion_en.html';
        // WebView로 데이터 삭제 정책 페이지 열기
        this.uiManager.popupManager.webViewPopup.show(url, title);
      },
      onLanguageChange: () => {
        // 언어 변경 시 즉시 반영되어야 하는 UI 업데이트
        this.screens.start.updateTitle(this.localization);
        this.updateShieldUI();
        this.updateStartButtonStatus();
        this.updateModalLocalization();

        // 설정 팝업 내 언어 관련 UI 갱신
        this.uiManager.popupManager.settingsPopup.updateLanguageUI();
        this.uiManager.popupManager.settingsPopup.loadUserInfo();
        if (this.screens.gameover) {
          this.screens.gameover.updateLocalization();
        }
      },
    });

    this.loop = this.loop.bind(this);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);

    // 화면 리사이즈 처리
    window.addEventListener('resize', () => {
      const WIDTH = CONFIG.canvasWidth;
      const HEIGHT = CONFIG.canvasHeight;

      this.canvas.width = WIDTH;
      this.canvas.height = HEIGHT;

      if (this.camera) {
        this.camera.resize(WIDTH, HEIGHT);
      }
      if (this.backgroundManager) {
        this.backgroundManager.resize(WIDTH, HEIGHT);
      }

      // 리사이즈 시 StartScreen 플레이어 위치 재계산
      if (this.uiController) {
        this.uiController.recalcStartScreenPosition();
      }
    });

    this.introStartX = 0;
    this.introStartY = 0;
    this.cachedStartPlayerX = undefined;
    this.cachedStartPlayerY = undefined;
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
    // 개발 도구 초기화 (비동기)
    bootstrapper.initDevTools(this);

    // 컨트롤러 초기화
    this.uiController = new GameUIController(this);
    this.loopController = new GameLoopController(this);
    this.backButtonHandler = new BackButtonHandler(this);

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
        // 로딩 완료 로그
        AnalyticsManager.logLoadingComplete();

        // 전환 연출
        setTimeout(() => {
          loadingScreen.classList.add('hidden');
          // 로딩 화면이 사라진 후 시작 화면 표시
          this.screens.start.show();
          AnalyticsManager.logStartScreenView();
        }, 500);
      } else {
        // 동의하지 않았다면 스피너만 숨기고 배경은 유지
        AnalyticsManager.logLoadingComplete();
        loadingScreen.classList.add('awaiting-consent');

        // 약관 팝업 노출 로그
        AnalyticsManager.logConsentView();

        this.uiManager.popupManager.consentPopup.show(
          () => {
            this.soundManager.playSFX('click');

            // 동의 완료 후 로딩 스크린 제거
            loadingScreen.classList.remove('awaiting-consent');
            loadingScreen.classList.remove('is-initial');
            loadingScreen.classList.add('hidden');
            
            // 시작 화면 노출
            this.screens.start.show();
            AnalyticsManager.logStartScreenView();

            // 일일 보상 팝업 표시 시도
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
      this.updateShieldUI();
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
   * @param {number} delay - 표시 전 대기 시간 (ms)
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
    const userId = authManager.getUserId();
    if (!userId) {
      this.uiManager.setInteractionLocked(false);
      return;
    }

    try {
      // 랭킹 보상 상태 확인
      const status = /** @type {any} */ (await supabaseManager.getRankRewardStatus(userId));

      if (status && !status.alreadyClaimed && status.rewardCount > 0 && this.uiManager.popupManager.rankRewardPopup) {
        this.uiManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);

        // 실드 개수 갱신
        await this.shieldManager.loadFromStorage();
        this.updateShieldUI();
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

        if (
          this.state === GameState.PLAYING ||
          this.state === GameState.INTRO
        ) {
          this.soundManager.playBGM('bgm', 0.1);
        }
      }
    }
  }

  startGame(invincible = false) {
    console.log('startGame', invincible);
    this.adsManager.hideBanner();

    // 광고 미리 준비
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

    // 시작 위치 재계산 및 설정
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
      this.shieldManager.updateUI();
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

  /**
   * 백버튼 이벤트 처리
   */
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
    
    // [Log] 중복 제거: 서버 측 submitScore에서 로그 기록
    // 메타데이터만 submitScore에 전달하면 됨 (UI 갱신 시점 등에서 호출됨)

    this.uiManager.updateTime(finalElapsed);
  }

  /**
   * 게임 상태 업데이트
   */
  update(dt) {
    this.loopController.update(dt);
  }

  /**
   * 화면 그리기
   */
  draw() {
    this.loopController.draw();
  }

  /**
   * StartScreen 플레이어 위치 재계산
   */
  recalcStartScreenPosition() {
    this.uiController.recalcStartScreenPosition();
  }

  /**
   * 시작 화면 플레이어 위치 업데이트
   */
  updateStartScreenPlayerPosition() {
    this.uiController.updateStartScreenPlayerPosition();
  }

  /**
   * 메인 게임 루프
   */
  loop(timestamp) {
    this.loopController.loop(timestamp);
  }

  /**
   * 시작 버튼 상태 업데이트
   */
  updateStartButtonStatus() {
    this.uiController.updateStartButtonStatus();
  }

  /**
   * 실드 UI 갱신
   */
  updateShieldUI() {
    this.uiController.updateShieldUI();
  }

  /**
   * 실드 획득 제안 팝업
   */
  showShieldOfferModal() {
    this.uiController.showShieldOfferModal();
  }

  /**
   * 실드 광고 보상 처리
   */
  async handleShieldAdReward() {
    await this.uiController.handleShieldAdReward();
  }

  /**
   * 모달 현지화 업데이트
   */
  updateModalLocalization() {
    this.uiController.updateModalLocalization();
  }

}

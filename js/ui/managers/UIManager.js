import HUD from '../components/HUD.js';
import LoadingScreen from '../components/LoadingScreen.js';
import StartMessageComponent from '../components/StartMessage.js';
import PopupManager from './PopupManager.js';
import CONFIG from '../../config/Config.js';
import PerformanceMonitor from '../../utils/dev/PerformanceMonitor.js';
import VersionManager from '../../config/VersionManager.js';
import { getSafeAreaInsets as getLocalSafeAreaInsets } from '../utils/SafeAreaUtil.js';
import { platformService } from '../../services/PlatformService.js';
import { getSafeAreaInsets, SafeAreaInsets } from '@apps-in-toss/web-framework';
import { localization } from '../../config/Localization.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { BaseManager } from '../../core/BaseManager.js';

export default class UIManager extends BaseManager {
    constructor() {
        super('UIManager');
        this.hud = new HUD();
        this.loadingScreen = new LoadingScreen();
        this.startMessage = new StartMessageComponent();

        this.onResizeBound = this.initSafeArea.bind(this);
        this._lastInsetsStr = null;
        window.addEventListener('resize', this.onResizeBound);

        this.perfMonitor = new PerformanceMonitor();
        this.setDevMode(CONFIG.isDev);

        this.popupManager = new PopupManager();
        this.popupManager.setUIManager(this);
        this.popupManager.init();

        this.applyVersionConstraints();
        this.initSafeArea();

        this._eventUnsubs = [];
        this.initEventListeners();
    }

    initEventListeners() {
        // HUD 및 기타 컴포넌트들이 각자 이벤트를 구독하므로 UIManager에서의 중복 로직 제거
    }

    setGame(game) {
        this.game = game;
        this.perfMonitor.game = game;
        this.hud?.setGame?.(game);
    }

    initSafeArea() {
        let insets;
        try {
            // 토스 SDK는 토스 앱 밖(구글 앱·웹)에서도 가짜 값(top 54 등)을 돌려주므로 토스에서만 쓴다.
            // 그 밖에서는 CSS env() 값과, 앱이 알려주는 상단 여백(PlatformService)을 쓴다.
            if (CONFIG.PLATFORM !== 'TOSS') throw new Error('Not Toss');
            try {
                const classInsets = SafeAreaInsets.get();
                if (classInsets && typeof classInsets.top === 'number') {
                    insets = classInsets;
                }
            } catch (err) {}
            try {
                if (!insets) {
                    const funcInsets = getSafeAreaInsets();
                    insets = funcInsets;
                }
            } catch (err) {}
            if (!insets) throw new Error('No insets returned');
        } catch (e) {
            insets = getLocalSafeAreaInsets();
        }

        // [플리커링 수정] 실제 Insets 값이 변경되었을 때만 레이아웃 업데이트 수행
        const insetsStr = JSON.stringify(insets);
        if (this._lastInsetsStr === insetsStr) return;
        this._lastInsetsStr = insetsStr;

        this.applySafeArea(insets);
    }

    applySafeArea(insets) {
        if (!insets) insets = { top: 0, bottom: 0, left: 0, right: 0 };

        const safeAreaTop = insets.top;
        platformService.setSystemSafeTop(safeAreaTop);

        const startScreen = document.getElementById('start-screen');
        if (startScreen) {
            const ssEl = /** @type {any} */ (startScreen);
            if (safeAreaTop > 0) {
                ssEl.style.top = '0px';
                ssEl.style.height = '100%';
                ssEl.style.boxSizing = 'border-box';
                ssEl.style.paddingTop = `${safeAreaTop}px`;
            } else {
                ssEl.style.top = '';
                ssEl.style.height = '';
                ssEl.style.boxSizing = '';
                ssEl.style.paddingTop = '';
            }
        }

        if (this.hud) {
            this.hud.applySafeArea(insets);
        }

        const startTitle = document.querySelector('.start-main-content h1');
        if (startTitle) /** @type {any} */ (startTitle).style.marginTop = '';

        const brandGroup = document.querySelector('.studio-brand-group');
        if (brandGroup) /** @type {any} */ (brandGroup).style.bottom = '';
    }

    reset() {
        if (this.hud) {
            this.hud.render({ time: 0 });
        }
    }

    setGameUI(visible) {
        this.hud.setActive(visible);
    }

    setDevMode(isDev) {
        // 디버그 UI는 개발 환경이라도 기본적으로 숨긴다 (?debug=1 일 때만 노출)
        const showDebugUi = isDev && CONFIG.debugUiEnabled;
        this.perfMonitor.setVisible(showDebugUi);

        // God Mode 버튼
        const btnGod = document.getElementById('btn-god-mode');
        if (btnGod) {
            /** @type {any} */ (btnGod).style.setProperty(
                'display',
                showDebugUi ? 'block' : 'none',
                'important'
            );
        }

        // 🔫 Bullet Test 버튼
        const btnBulletTest = document.getElementById('btn-bullet-test');
        if (btnBulletTest) {
            /** @type {any} */ (btnBulletTest).style.setProperty(
                'display',
                showDebugUi ? 'block' : 'none',
                'important'
            );

            // 클릭 이벤트 (중복 방지)
            if (!btnBulletTest.hasAttribute('data-initialized')) {
                btnBulletTest.setAttribute('data-initialized', 'true');
                btnBulletTest.addEventListener('click', () => {
                    CONFIG.bulletTestMode = !CONFIG.bulletTestMode;
                    this.updateBulletTestButton();
                });
            }

            this.updateBulletTestButton();
        }

        const btnDevToggle = document.getElementById('btn-dev-mode-toggle');
        if (btnDevToggle) {
            btnDevToggle.innerText = isDev ? 'Dev: ON' : 'Dev: OFF';
            /** @type {any} */ (btnDevToggle).style.setProperty(
                'display',
                showDebugUi ? 'block' : 'none',
                'important'
            );
        }
    }

    updateBulletTestButton() {
        const btnBulletTest = document.getElementById('btn-bullet-test');
        if (btnBulletTest) {
            const isActive = CONFIG.bulletTestMode;
            btnBulletTest.textContent = isActive ? '🔫 Bullet Test: ON' : '🔫 Bullet Test: OFF';
            btnBulletTest.style.opacity = isActive ? '1' : '0.5';
        }
    }

    applyVersionConstraints() {
        const itemTray = document.querySelector('.item-tray');
        if (itemTray) {
            const hasAnyItem = VersionManager.isFeatureEnabled('adSkipItem');
            /** @type {any} */ (itemTray).style.display = hasAnyItem ? 'flex' : 'none';
        }
    }

    setInteractionLocked(locked) {
        this.logger.log(`setInteractionLocked called with: ${locked}`);

        if (locked) {
            document.body.classList.add('interact-lock');
            if (!this.interactionBlocker) {
                this.interactionBlocker = document.createElement('div');
                this.interactionBlocker.id = 'interaction-blocker';
                const blockEvent = (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    return false;
                };
                this.interactionBlocker.addEventListener('click', blockEvent, true);
                this.interactionBlocker.addEventListener('touchstart', blockEvent, true);
                this.interactionBlocker.addEventListener('touchend', blockEvent, true);
                this.interactionBlocker.addEventListener('pointerdown', blockEvent, true);
                this.interactionBlocker.addEventListener('mousedown', blockEvent, true);
            }

            const blockerZIndex = 998;

            const blockerEl = /** @type {any} */ (this.interactionBlocker);
            blockerEl.className = 'interaction-blocker';
            blockerEl.style.zIndex = blockerZIndex.toString();
            blockerEl.style.position = 'absolute';
            blockerEl.style.top = '0';
            blockerEl.style.left = '0';
            blockerEl.style.width = '100%';
            blockerEl.style.height = '100%';
            blockerEl.style.userSelect = 'none';

            const gameContainer = document.getElementById('game-container');
            if (gameContainer) {
                gameContainer.appendChild(this.interactionBlocker);
                this.logger.log('Interaction blocker appended to game-container');
            } else {
                document.body.appendChild(this.interactionBlocker);
                this.logger.log('Interaction blocker appended to body');
            }
        } else {
            this.logger.log('Removing interaction blocker');
            document.body.classList.remove('interact-lock');
            if (this.interactionBlocker && this.interactionBlocker.parentNode) {
                this.interactionBlocker.parentNode.removeChild(this.interactionBlocker);
                this.logger.log('Interaction blocker removed from DOM');
            } else {
                this.logger.log('Interaction blocker was not in DOM or not created');
            }
        }
    }

    showLoading() {
        this.loadingScreen.show();
    }

    hideLoading() {
        this.loadingScreen.hide();
    }

    showStartMessage(text) {
        this.startMessage.show(text);
    }

    update() {
        // Update Start Message Animation
        this.startMessage.update();

        // Update Performance Monitor
        this.perfMonitor.update();
    }

    draw(ctx) {
        // Draw Start Message
        this.startMessage.draw(ctx);

        // Draw Performance Monitor
        this.perfMonitor.draw();
    }

    showModal(title, message, onConfirm, onCancel) {
        this.popupManager.showModal(title, message, onConfirm, onCancel);
    }

    destroy() {
        // 이벤트 리스너 제거
        window.removeEventListener('resize', this.onResizeBound);

        // 이벤트 버스 구독 해제
        if (this._eventUnsubs) {
            this._eventUnsubs.forEach((unsub) => {
                if (typeof unsub === 'function') unsub();
            });
            this._eventUnsubs = [];
        }

        // 서브 매니저/컴포넌트 정리
        if (this.perfMonitor) this.perfMonitor.destroy();
        if (this.popupManager) this.popupManager.destroy();

        // 컴포넌트들 중 destroy가 정의된 경우 호출 (안전장치)
        const components = [this.hud, this.loadingScreen, this.startMessage];
        components.forEach((comp) => {
            if (comp && typeof comp.destroy === 'function') {
                comp.destroy();
            }
        });

        this.logger.log('Destroyed');
    }
}

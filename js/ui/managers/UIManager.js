import HUD from '../components/HUD.js';
import LoadingScreen from '../components/LoadingScreen.js';
import StartMessageComponent from '../components/StartMessage.js';
import PopupManager from './PopupManager.js';
import CONFIG from '../../config/Config.js';
import PerformanceMonitor from '../../utils/dev/PerformanceMonitor.js';
import VersionManager from '../../config/VersionManager.js';
import { getSafeAreaInsets as getLocalSafeAreaInsets } from '../../utils/SafeAreaUtil.js';
import { getSafeAreaInsets, SafeAreaInsets } from '@apps-in-toss/web-framework';
import { localization } from '../../config/Localization.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';

export default class UIManager {
    constructor() {
        this.hud = new HUD();
        this.loadingScreen = new LoadingScreen();
        this.startMessage = new StartMessageComponent();

        this.onResizeBound = this.initSafeArea.bind(this);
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
        this._eventUnsubs.push(
            eventBus.on(EVENTS.GAME.SCORE_UPDATED, (data) => {
                this.updateTime(data.time);
            })
        );
    }

    setGame(game) {
        this.game = game;
    }

    initSafeArea() {
        let insets;
        try {
            try {
                const classInsets = SafeAreaInsets.get();
            } catch (err) {}
            try {
                const funcInsets = getSafeAreaInsets();
                insets = funcInsets;
            } catch (err) {}
            if (!insets) throw new Error("No insets returned");
        } catch (e) {
            insets = getLocalSafeAreaInsets();
        }
        this.applySafeArea(insets);
    }

    applySafeArea(insets) {
        if (!insets) insets = { top: 0, bottom: 0, left: 0, right: 0 };

        const safeAreaTop = insets.top;

        const startScreen = document.getElementById('start-screen');
        if (startScreen) {
            const ssEl = (/** @type {any} */ (startScreen));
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

        if (this.hud.element) {
            const hudEl = (/** @type {any} */ (this.hud.element));
            hudEl.style.top = '';
            if (safeAreaTop > 0) {
                const hudBaseOffset = parseInt(getComputedStyle(hudEl).top) || 20;
                hudEl.style.top = `${safeAreaTop + hudBaseOffset}px`;
            }
        }

        const startTitle = document.querySelector('.start-main-content h1');
        if (startTitle) (/** @type {any} */ (startTitle)).style.marginTop = '';

        const brandGroup = document.querySelector('.studio-brand-group');
        if (brandGroup) (/** @type {any} */ (brandGroup)).style.bottom = '';
    }

    destroy() {
        if (this.onResizeBound) {
            window.removeEventListener('resize', this.onResizeBound);
        }
        if (this.perfMonitor) {
            this.perfMonitor.destroy();
        }
        if (this._eventUnsubs) {
            this._eventUnsubs.forEach(unsub => unsub());
            this._eventUnsubs = [];
        }
    }

    updateTime(seconds) {
        this.hud.render({ time: seconds });
    }

    reset() {
        this.updateTime(0);
    }

    setGameUI(visible) {
        this.hud.setActive(visible);
    }

    setDevMode(isDev) {
        this.perfMonitor.setVisible(isDev);
        const btnGod = document.getElementById('btn-god-mode');
        if (btnGod) {
            (/** @type {any} */ (btnGod)).style.setProperty('display', isDev ? 'block' : 'none', 'important');
        }
        const btnDevToggle = document.getElementById('btn-dev-mode-toggle');
        if (btnDevToggle) {
            btnDevToggle.innerText = isDev ? 'Dev: ON' : 'Dev: OFF';
        }
        const btnLangToggle = document.getElementById('btn-lang-toggle');
        if (btnLangToggle) {
            btnLangToggle.classList.toggle('hidden', !isDev);
        }
    }

    applyVersionConstraints() {
        const shieldSlot = document.getElementById('shield-slot');
        if (shieldSlot) {
            const isEnabled = VersionManager.isFeatureEnabled('shieldItem');
            (/** @type {any} */ (shieldSlot)).style.display = isEnabled ? 'block' : 'none';
        }
        const itemTray = document.querySelector('.item-tray');
        if (itemTray) {
            const hasAnyItem = VersionManager.isFeatureEnabled('shieldItem') ||
                VersionManager.isFeatureEnabled('adSkipItem');
            (/** @type {any} */ (itemTray)).style.display = hasAnyItem ? 'flex' : 'none';
        }
    }

    setInteractionLocked(locked) {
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

            const modals = document.querySelectorAll('.modal-overlay:not(.hidden)');
            let minModalZIndex = 10000;
            modals.forEach(modal => {
                const zIndex = parseInt(window.getComputedStyle(modal).zIndex) || 10000;
                if (zIndex < minModalZIndex) {
                    minModalZIndex = zIndex;
                }
            });

            const blockerZIndex = minModalZIndex - 1;
            const blockerEl = (/** @type {any} */ (this.interactionBlocker));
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
            } else {
                document.body.appendChild(this.interactionBlocker);
            }
        } else {
            document.body.classList.remove('interact-lock');
            if (this.interactionBlocker && this.interactionBlocker.parentNode) {
                this.interactionBlocker.parentNode.removeChild(this.interactionBlocker);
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
}

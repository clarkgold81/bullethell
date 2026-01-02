import CONFIG from '../../config/Config.js';
import PerformanceMonitor from '../../utils/dev/PerformanceMonitor.js';
import VersionManager from '../../config/VersionManager.js';
import { getSafeAreaInsets as getLocalSafeAreaInsets } from '../../utils/SafeAreaUtil.js';
import { getSafeAreaInsets, SafeAreaInsets } from '@apps-in-toss/web-framework';
import PopupManager from './PopupManager.js';
import { localization } from '../../config/Localization.js';
import StartMessageComponent from '../components/StartMessage.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';

/**
 * UI 관리 클래스
 * HUD, 팝업, 안전 영역 등 UI 요소를 관리합니다.
 */

export default class UIManager {
    constructor() {
        this.hud = document.getElementById('hud');

        // Safe Area Handling (Framework Integration)
        // Re-calculate on resize/orientation change (Fallback for no subscription)
        this.onResizeBound = this.initSafeArea.bind(this);
        window.addEventListener('resize', this.onResizeBound);

        // Performance Monitor
        this.perfMonitor = new PerformanceMonitor();
        // Visibility is handled in setDevMode dependent on CONFIG.isDev
        this.setDevMode(CONFIG.isDev);

        // Popup Manager responsible for all modals (Generic, Settings, Leaderboard)
        this.popupManager = new PopupManager();
        this.popupManager.setUIManager(this); // PopupManager에 UIManager 참조 전달
        this.popupManager.init();

        // Start Message Component
        this.startMessage = new StartMessageComponent();

        // 버전 제약 사항 적용 (전체 UI 초기화 후 실행)
        this.applyVersionConstraints();

        // Initial Call
        this.initSafeArea();

        this.lastTimeText = '';
        
        this._eventUnsubs = []; // 구독 해제 함수 보관
        this.initEventListeners();
    }

    /**
     * 이벤트 버스 리스너 초기화
     */
    initEventListeners() {
        // 점수/시간 업데이트 구독
        this._eventUnsubs.push(
            eventBus.on(EVENTS.GAME.SCORE_UPDATED, (data) => {
                this.updateTime(data.time);
            })
        );
    }

    setGame(game) {
        this.game = game;
    }

    /**
     * Public method to force re-calc if needed (e.g. game start)
     */
    initSafeArea() {
        let insets;
        try {
            // Compare Values (Debug)
            try {
                const classInsets = SafeAreaInsets.get();
            } catch (err) {
            }

            try {
                const funcInsets = getSafeAreaInsets();
                insets = funcInsets; // Use function as primary source
            } catch (err) {
            }

            // Basic validation to ensure it returned an object
            if (!insets) throw new Error("No insets returned");
        } catch (e) {
            // Fallback to local util
            insets = getLocalSafeAreaInsets();
        }

        this.applySafeArea(insets);
    }

    applySafeArea(insets) {
        if (!insets) insets = { top: 0, bottom: 0, left: 0, right: 0 };

        const safeAreaTop = insets.top;
        const safeAreaRight = insets.right;
        const safeAreaBottom = insets.bottom;

        // Apply to Start Screen Container
        const startScreen = document.getElementById('start-screen');
        if (startScreen) {
            const ssEl = (/** @type {any} */ (startScreen));
            if (safeAreaTop > 0) {
                ssEl.style.top = '0px';
                ssEl.style.height = '100%';
                ssEl.style.boxSizing = 'border-box';
                ssEl.style.paddingTop = `${safeAreaTop}px`;
            } else {
                // Reset to CSS defaults for Desktop/Web
                ssEl.style.top = '';
                ssEl.style.height = '';
                ssEl.style.boxSizing = '';
                ssEl.style.paddingTop = '';
            }
        }

        // Apply to HUD
        if (this.hud) {
            const hudEl = (/** @type {any} */ (this.hud));
            // Reset style first to get the clean base value from CSS
            hudEl.style.top = '';

            if (safeAreaTop > 0) {
                const hudBaseOffset = parseInt(getComputedStyle(hudEl).top) || 20;
                hudEl.style.top = `${safeAreaTop + hudBaseOffset}px`;
            }
        }

        // Clean up legacy safe area applications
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
        if (this.hud) {
            // 전달받은 초(유효숫자 2자리)를 그대로 문자열로 변환하여 정합성을 유지합니다.
            const newText = `${seconds.toFixed(2)}s`;
            if (newText !== this.lastTimeText) {
                this.hud.innerText = newText;
                this.lastTimeText = newText;
            }
        }
    }

    reset() {
        this.updateTime(0);
    }

    setGameUI(visible) {
        if (this.hud) {
            // Use class for animation (Slide In/Out) instead of display:none
            this.hud.classList.toggle('active', visible);
        }
    }

    setDevMode(isDev) {
        this.perfMonitor.setVisible(isDev);

        // Toggle God Mode Button
        const btnGod = document.getElementById('btn-god-mode');
        if (btnGod) {
            (/** @type {any} */ (btnGod)).style.setProperty('display', isDev ? 'block' : 'none', 'important');
        }

        // Update Toggle Button Text
        const btnDevToggle = document.getElementById('btn-dev-mode-toggle');
        if (btnDevToggle) {
            btnDevToggle.innerText = isDev ? 'Dev: ON' : 'Dev: OFF';
        }

        // Toggle Language Button
        const btnLangToggle = document.getElementById('btn-lang-toggle');
        if (btnLangToggle) {
            btnLangToggle.classList.toggle('hidden', !isDev);
        }
    }

    /**
     * 현재 버전에 따라 UI 요소의 노출 여부를 결정합니다.
     */
    applyVersionConstraints() {
        // 실드 아이템 슬롯 제어 (버전 1.2 이상)
        const shieldSlot = document.getElementById('shield-slot');
        if (shieldSlot) {
            const isEnabled = VersionManager.isFeatureEnabled('shieldItem');
            (/** @type {any} */ (shieldSlot)).style.display = isEnabled ? 'block' : 'none';
        }

        // 아이템 트레이 전체 제어 (아이템이 하나도 없을 경우 숨김)
        const itemTray = document.querySelector('.item-tray');
        if (itemTray) {
            const hasAnyItem = VersionManager.isFeatureEnabled('shieldItem') ||
                VersionManager.isFeatureEnabled('adSkipItem');
            (/** @type {any} */ (itemTray)).style.display = hasAnyItem ? 'flex' : 'none';
        }
    }

    /**
     * 메인 게임 화면의 상호작용을 차단하거나 해제합니다.
     */
    setInteractionLocked(locked) {
        console.log('setInteractionLocked', locked);

        if (locked) {
            // CSS 클래스 추가
            document.body.classList.add('interact-lock');

            // 강력한 차단: 투명 오버레이 생성
            if (!this.interactionBlocker) {
                this.interactionBlocker = document.createElement('div');
                this.interactionBlocker.id = 'interaction-blocker';

                // 모든 이벤트 차단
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

            // 모든 팝업의 z-index를 가져와서 최소값보다 1 낮게 설정
            const modals = document.querySelectorAll('.modal-overlay:not(.hidden)');
            let minModalZIndex = 10000; // 기본값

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

            // Force styles to ensure it covers the container
            blockerEl.style.position = 'absolute';
            blockerEl.style.top = '0';
            blockerEl.style.left = '0';
            blockerEl.style.width = '100%';
            blockerEl.style.height = '100%';
            blockerEl.style.userSelect = 'none';

            // Append to game-container to share stacking context with Popups
            const gameContainer = document.getElementById('game-container');
            if (gameContainer) {
                gameContainer.appendChild(this.interactionBlocker);
            } else {
                document.body.appendChild(this.interactionBlocker);
            }
        } else {
            // CSS 클래스 제거
            document.body.classList.remove('interact-lock');

            // 오버레이 제거
            if (this.interactionBlocker && this.interactionBlocker.parentNode) {
                this.interactionBlocker.parentNode.removeChild(this.interactionBlocker);
            }
        }
    }

    showLoading() {
        const loadingScreen = document.getElementById('loading-screen');
        if (loadingScreen) {
            // 랜덤 로딩 문구 설정
            const loadingTextDiv = loadingScreen.querySelector('.loading-text');
            if (loadingTextDiv) {
                loadingTextDiv.textContent = localization.getRandom('loading_messages');
            }
            loadingScreen.classList.remove('hidden');
        }
    }

    hideLoading() {
        const loadingScreen = document.getElementById('loading-screen');
        if (loadingScreen) {
            loadingScreen.classList.add('hidden');
        }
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

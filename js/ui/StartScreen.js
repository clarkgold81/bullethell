import BaseComponent from './BaseComponent.js';
import AnalyticsManager from '../services/AnalyticsManager.js';
import PlayerRenderer from '../entities/PlayerRenderer.js';
import { UIUtils } from '../utils/UIUtils.js';
import { GameConfig, AnalyticsEvents } from '../config/Constants.js';
import CONFIG from '../config/Config.js';
import { hapticManager } from '../services/HapticManager.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';
import { delay } from '../utils/AsyncUtils.js';

/**
 * 시작 화면 클래스
 * 게임 시작 전 메인 메뉴 화면을 관리합니다.
 */
export default class StartScreen extends BaseComponent {
    constructor(elementId, callbacks, localization) {
        super(elementId);
        this.callbacks = callbacks; // { onStart, onGodMode, onShieldCharge, onLeaderboard }
        this.localization = localization;
        this._tooltipTimeouts = {};
        this.isShieldActive = false;

        // 실드 애니메이션 속성
        this.shieldAnimValue = 0.0;
        this.shieldTargetValue = 0.0;
        this.lastFrameTime = performance.now();

        this.virtualCanvas = /** @type {HTMLCanvasElement} */ (this.qs('#virtual-player-canvas'));
        this.virtualCtx = null;
        this.playerRenderer = null;

        if (this.virtualCanvas) {
            this.virtualCtx = this.virtualCanvas.getContext('2d');
            this.playerRenderer = new PlayerRenderer();
        }

        this.animState = 'idle'; // 'idle' | 'exiting'
        this.exitStartTime = 0;

        // 초기 마운트 실행 (항상 상주하는 메인 화면이므로)
        this.mount();
    }

    /**
     * 생명주기: 마운트 시 이벤트 바인딩
     */
    onMount() {
        this.bindEvents();
        this.initEventListeners();
    }

    /**
     * 이벤트 버스 리스너 초기화
     */
    initEventListeners() {
        // 실드 개수 변경 구독
        this.subscribeEvent(EVENTS.ASSETS.SHIELD_COUNT_CHANGED, (data) => {
            this.updateShieldCount(data.count);
            this.setShieldActive(data.isSelected);
        });

        // 실드 선택 상태만 별도로 변경될 때 구독
        this.subscribeEvent(EVENTS.ASSETS.SHIELD_SELECTION_CHANGED, (isActive) => {
            this.setShieldActive(isActive);
        });

        // 유저 이름 변경 시 타이틀 등 갱신이 필요할 경우 대비
        this.subscribeEvent(EVENTS.USER.NAME_CHANGED, () => {
            if (this.localization) this.updateTitle(this.localization);
        });
    }

    bindEvents() {
        const btnStart = this.qs('#btn-start');
        const btnGodMode = this.qs('#btn-god-mode');
        const btnShieldToggle = this.qs('#btn-shield-toggle');
        const btnLeaderboard = this.qs('#btn-leaderboard');
        const shieldTooltip = this.qs('#shield-tooltip');
        const lockedSlot = this.qs('#locked-item-slot');

        if (btnStart) {
            this.bindFastClick(btnStart, () => {
                AnalyticsManager.logEvent(AnalyticsEvents.START_BUTTON_CLICK); // [Analytics] Start Button Click
                if (this.callbacks.onClick) this.callbacks.onClick();
                this.playExitAnimations();

                // 퇴장 애니메이션 대기 후 시작
                delay(GameConfig.Animation.EXIT_WAIT).then(() => {
                    if (this.callbacks.onStart) this.callbacks.onStart();
                });
            });
        }

        if (btnGodMode) {
            this.bindFastClick(btnGodMode, () => {
                AnalyticsManager.logEvent(AnalyticsEvents.GOD_MODE_CLICK); // [Analytics] God Mode Click
                if (this.callbacks.onGodMode) this.callbacks.onGodMode();
            });
        }

        if (btnShieldToggle) {
            this.bindFastClick(btnShieldToggle, (e) => {
                e.stopPropagation();
                if (this.callbacks.onClick) this.callbacks.onClick();

                const shieldCountLabel = this.qs('#shield-count-label');
                const countMatch = shieldCountLabel
                    ? shieldCountLabel.textContent.match(/\d+/)
                    : null;
                const count = countMatch ? parseInt(countMatch[0]) : 0;

                if (count === 0) {
                    this.showTooltip('shield-slot', this.localization.get('shield_empty_guide'));
                } else if (this.callbacks.onShieldToggle) {
                    this.hideAllTooltips();
                    this.callbacks.onShieldToggle();

                    // Let's assume the callback handles state, so we log the intent.)
                    // Actually, we can check the 'active' class *after* toggle, but here we are *triggering* it.
                    // Ideally ShieldManager logs the state change, but UI click is also meaningful.
                    // Let's rely on ShieldManager's event for state, but here we log the User Action.
                    // For now, let's log the click with current state derived or just 'toggle'.
                    const willTurnOn = !btnShieldToggle.classList.contains('active');
                    AnalyticsManager.logEvent(AnalyticsEvents.SHIELD_TOGGLE, {
                        state: willTurnOn ? 'on' : 'off'
                    });
                }
            });
        }

        if (shieldTooltip) {
            this.bindFastClick(shieldTooltip, (e) => {
                e.stopPropagation();
                AnalyticsManager.logEvent(AnalyticsEvents.SHIELD_CHARGE_CLICK); // [Analytics] Shield Charge/Tooltip Click
                if (this.callbacks.onShieldCharge) this.callbacks.onShieldCharge();
                this.hideAllTooltips();
            });
        }

        if (lockedSlot) {
            this.bindFastClick(lockedSlot, (e) => {
                e.stopPropagation();
                AnalyticsManager.logEvent(AnalyticsEvents.ITEM_LOCKED_CLICK); // [Analytics] Locked Item Click
                if (this.callbacks.onClick) this.callbacks.onClick();
                this.showTooltip('locked-item-slot', this.localization.get('item_coming_soon'));
            });
        }

        if (btnLeaderboard) {
            this.bindFastClick(btnLeaderboard, () => {
                AnalyticsManager.logEvent(AnalyticsEvents.RANK_BUTTON_CLICK); // [Analytics] Rank/Leaderboard Button Click
                if (this.callbacks.onLeaderboard) this.callbacks.onLeaderboard();
            });
        }

        // --- 모바일 터치 최적화 ---
        const itemSlots = this.qsa('.btn-square-item');
        itemSlots.forEach((btn) => {
            const handlePress = () => {
                btn.classList.add('pressed');
                hapticManager.light();
            };
            const handleRelease = () => btn.classList.remove('pressed');

            this.addListener(btn, 'touchstart', handlePress, { passive: true });
            this.addListener(btn, 'touchend', handleRelease);
            this.addListener(btn, 'touchcancel', handleRelease);
            this.addListener(btn, 'mousedown', handlePress);
            this.addListener(btn, 'mouseup', handleRelease);
            this.addListener(btn, 'mouseleave', handleRelease);
        });
    }

    updateShieldCount(count) {
        const countSpan = this.qs('#shield-count-label');
        const btnShield = this.qs('#btn-shield-toggle');

        if (countSpan) {
            const suffix = this.localization.get('item_count_suffix') || '';
            countSpan.textContent = `${count}${suffix}`;
            countSpan.style.display = 'block';
        }

        if (btnShield) {
            btnShield.classList.toggle('empty-shield', count === 0);
        }
    }

    setShieldActive(isActive) {
        this.isShieldActive = isActive;
        this.shieldTargetValue = isActive ? 1.0 : 0.0;

        const btnShield = this.qs('#btn-shield-toggle');
        if (btnShield) {
            btnShield.classList.toggle('active', isActive);
        }
    }

    render() {
        if (!this.localization) return;
        this.updateTitle(this.localization);
        this.updateButtonStatus(this.localization);
    }

    show() {
        if (this.element) {
            const el = this.element;
            el.classList.remove('hidden');
            el.style.display = '';
            el.style.transition = '';
            el.style.backgroundColor = '';
            el.classList.remove('fade-out-bg');

            // 퇴장 애니메이션 리셋
            const exits = this.qsa('.exit-up, .exit-down, .exit-left, .exit-right');
            exits.forEach((el) =>
                el.classList.remove('exit-up', 'exit-down', 'exit-left', 'exit-right')
            );

            this.render();
        }
        this.animState = 'idle';
        if (this.virtualCanvas) this.virtualCanvas.style.display = 'block';
    }

    playExitAnimations() {
        this.animState = 'exiting';
        this.exitStartTime = performance.now();

        // UP: 힌트, 상단 컨트롤, 연령 제한
        this.qsa('.hint-banner, .top-controls, .age-rating').forEach((el) =>
            el.classList.add('exit-up')
        );

        // LEFT: 타이틀, 시작 버튼
        const titleMain = this.qs('.flash-title-main');
        const btnStart = this.qs('#btn-start');
        if (titleMain) titleMain.classList.add('exit-left');
        if (btnStart) btnStart.classList.add('exit-left');

        // RIGHT: NEXT 타이틀, 리더보드
        const nextTitle = this.qs('.next-title');
        const btnLeaderboard = this.qs('#btn-leaderboard');
        if (nextTitle) nextTitle.classList.add('exit-right');
        if (btnLeaderboard) btnLeaderboard.classList.add('exit-right');

        // DOWN: 아이템 트레이, 하단 브랜드, 플레이어 플레이스홀더
        const itemTray = this.qs('.item-tray');
        const studioBrand = this.qs('.studio-brand-group');
        if (itemTray) itemTray.classList.add('exit-down');
        if (studioBrand) studioBrand.classList.add('exit-down');
    }

    hide() {
        if (this.virtualCanvas) this.virtualCanvas.style.display = 'none';

        const el = this.element;
        if (!el) return;

        const isAnimating = el.querySelector('.exit-up, .exit-left');

        if (isAnimating) {
            el.classList.add('fade-out-bg');
            delay(GameConfig.Animation.FADE_DURATION).then(() => {
                el.classList.add('hidden');
                el.style.display = 'none';
                el.classList.remove('fade-out-bg');
            });
        } else {
            el.classList.add('hidden');
            el.style.display = 'none';
        }
    }

    drawVirtualPlayer(scale = 2.0) {
        if (!this.virtualCtx || !this.virtualCanvas || !this.playerRenderer) return;

        const ctx = this.virtualCtx;
        const width = this.virtualCanvas.width;
        const height = this.virtualCanvas.height;
        const now = performance.now();
        const dt = (now - this.lastFrameTime) / 1000;
        this.lastFrameTime = now;

        let currentScale = this.animState === 'exiting' ? 2.0 : scale;

        const speed = 10.0;
        const diff = this.shieldTargetValue - this.shieldAnimValue;

        if (Math.abs(diff) > 0.001) {
            this.shieldAnimValue += diff * Math.min(1, dt * speed);
        } else {
            this.shieldAnimValue = this.shieldTargetValue;
        }

        ctx.clearRect(0, 0, width, height);
        this.playerRenderer.draw(
            ctx,
            width / 2,
            height / 2,
            false,
            1.0,
            currentScale,
            this.shieldAnimValue > 0.1
        );
    }

    updateTitle(localization) {
        const h1 = this.qs('h1');
        if (!h1 || !localization) return;

        const titleText = localization.get('main_title');

        h1.innerHTML = `
            <div class="flash-title-container">
                <div class="flash-title-main">${titleText}</div>
                <span class="next-title">NEXT</span>
            </div>
        `;
    }

    updateButtonStatus(localization) {
        const btnStart = this.qs('#btn-start');
        if (btnStart && localization) {
            btnStart.textContent = localization.get('btn_start') || 'Start Game';
        }
    }

    showTooltip(slotId, message, duration = 3000) {
        this.hideAllTooltips();

        const slot = this.qs(`#${slotId}`);
        if (!slot) return;

        const tooltip = slot.querySelector('.tooltip');
        if (tooltip) tooltip.innerHTML = message;

        slot.style.zIndex = '1000';
        slot.classList.add('show-tooltip');

        // 이전 타이머가 있다면 취소 (Promise delay는 취소가 어려우므로 setTimeout 사용)
        if (this._tooltipTimeouts[slotId]) {
            clearTimeout(this._tooltipTimeouts[slotId]);
        }

        this._tooltipTimeouts[slotId] = setTimeout(() => {
            slot.classList.remove('show-tooltip');
            slot.style.zIndex = '';
            delete this._tooltipTimeouts[slotId];
        }, duration);
    }

    hideAllTooltips() {
        this.qsa('.show-tooltip').forEach((slot) => {
            slot.classList.remove('show-tooltip');
            slot.style.zIndex = '';
            const slotId = slot.id;
            if (this._tooltipTimeouts[slotId]) {
                clearTimeout(this._tooltipTimeouts[slotId]);
                delete this._tooltipTimeouts[slotId];
            }
        });

        this.qsa('.tooltip').forEach((t) => t.parentElement?.classList.remove('show-tooltip'));
    }
}

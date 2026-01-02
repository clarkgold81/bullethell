import PlayerRenderer from '../entities/PlayerRenderer.js';
import { UIUtils } from '../utils/UIUtils.js';
import { GameConfig } from '../config/Constants.js';
import CONFIG from '../config/Config.js';
import { hapticManager } from '../services/HapticManager.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';

/**
 * 시작 화면 클래스
 * 게임 시작 전 메인 메뉴 화면을 관리합니다.
 */
export default class StartScreen {
    constructor(elementId, callbacks, localization) {
        this.element = document.getElementById(elementId);
        this.callbacks = callbacks; // { onStart, onGodMode, onShieldCharge, onLeaderboard }
        this.localization = localization;
        this._tooltipTimeouts = {};
        this.isShieldActive = false;

        // 실드 애니메이션 속성
        this.shieldAnimValue = 0.0;
        this.shieldTargetValue = 0.0;
        this.lastFrameTime = performance.now();

        this.virtualCanvas = (/** @type {any} */ (this.element.querySelector('#virtual-player-canvas')));
        this.virtualCtx = null;
        this.playerRenderer = null;

        if (this.virtualCanvas) {
            this.virtualCtx = (/** @type {any} */ (this.virtualCanvas)).getContext('2d');
            this.playerRenderer = new PlayerRenderer();
        }

        this.animState = 'idle'; // 'idle' | 'exiting'
        this.exitStartTime = 0;
        
        this._eventUnsubs = []; // 구독 해제 함수 보관

        this.bindEvents();
        this.initEventListeners();
    }

    /**
     * 이벤트 버스 리스너 초기화
     */
    initEventListeners() {
        // 실드 개수 변경 구독
        this._eventUnsubs.push(
            eventBus.on(EVENTS.ASSETS.SHIELD_COUNT_CHANGED, (data) => {
                this.updateShieldCount(data.count);
                this.setShieldActive(data.isSelected);
            })
        );

        // 실드 선택 상태만 별도로 변경될 때 구독
        this._eventUnsubs.push(
            eventBus.on(EVENTS.ASSETS.SHIELD_SELECTION_CHANGED, (isActive) => {
                this.setShieldActive(isActive);
            })
        );
        
        // 유저 이름 변경 시 타이틀 등 갱신이 필요할 경우 대비
        this._eventUnsubs.push(
            eventBus.on(EVENTS.USER.NAME_CHANGED, () => {
                if (this.localization) this.updateTitle(this.localization);
            })
        );
    }

    /**
     * 컴포넌트 파기 시 이벤트 해제
     */
    destroy() {
        this._eventUnsubs.forEach(unsub => unsub());
        this._eventUnsubs = [];
    }

    log(message) {
        const consoleEl = this.element.querySelector('#debug-console');
        if (consoleEl) {
            const line = document.createElement('div');
            line.textContent = `> ${message}`;
            consoleEl.appendChild(line);
            consoleEl.scrollTop = consoleEl.scrollHeight;
        }
    }

    bindEvents() {
        const btnStart = this.element.querySelector('#btn-start');
        const btnGodMode = this.element.querySelector('#btn-god-mode');
        const btnShieldToggle = this.element.querySelector('#btn-shield-toggle');
        const btnLeaderboard = this.element.querySelector('#btn-leaderboard');
        const shieldTooltip = this.element.querySelector('#shield-tooltip');
        const lockedSlot = (/** @type {any} */ (this.element.querySelector('#locked-item-slot')));

        if (btnStart) {
            UIUtils.bindFastClick((/** @type {any} */ (btnStart)), () => {
                // 버튼 사운드 재생
                if (this.callbacks.onClick) this.callbacks.onClick();

                this.playExitAnimations();
                setTimeout(() => {
                    if (this.callbacks.onStart) this.callbacks.onStart();
                }, GameConfig.Animation.EXIT_WAIT); // 퇴장 애니메이션 대기
            });
        }

        if (btnGodMode) {
            UIUtils.bindFastClick((/** @type {any} */ (btnGodMode)), () => {
                if (this.callbacks.onGodMode) this.callbacks.onGodMode();
            });
        }

        if (btnShieldToggle) {
            UIUtils.bindFastClick((/** @type {any} */ (btnShieldToggle)), (e) => {
                e.stopPropagation();
                // 버튼 사운드 재생
                if (this.callbacks.onClick) this.callbacks.onClick();

                // 툴팁 표시 시 버블링 중단
                const shieldCountLabel = this.element.querySelector('#shield-count-label');
                const countMatch = shieldCountLabel ? shieldCountLabel.textContent.match(/\d+/) : null;
                const count = countMatch ? parseInt(countMatch[0]) : 0;
                if (count === 0) {
                    this.showTooltip('shield-slot', this.localization.get('shield_empty_guide'));
                } else if (this.callbacks.onShieldToggle) {
                    this.hideAllTooltips();
                    this.callbacks.onShieldToggle();
                }
            });
        }

        // 실드 툴팁 클릭 이벤트 (직접 충전)
        if (shieldTooltip) {
            UIUtils.bindFastClick((/** @type {any} */ (shieldTooltip)), (e) => {
                e.stopPropagation();
                // 툴팁 클릭 시 광고 충전 로직 실행
                if (this.callbacks.onShieldCharge) this.callbacks.onShieldCharge();
                // 툴팁 숨기기
                this.hideAllTooltips();
            });
        }

        // 잠긴 아이템 이벤트
        if (lockedSlot) {
            UIUtils.bindFastClick((/** @type {any} */ (lockedSlot)), (e) => {
                e.stopPropagation();
                // 버튼 사운드 재생
                if (this.callbacks.onClick) this.callbacks.onClick();

                // 툴팁 표시 시 버블링 중단
                this.showTooltip('locked-item-slot', this.localization.get('item_coming_soon'));
            });
        }

        if (btnLeaderboard) {
            UIUtils.bindFastClick((/** @type {any} */ (btnLeaderboard)), () => {
                if (this.callbacks.onLeaderboard) this.callbacks.onLeaderboard();
            });
        }

        // --- 모바일 터치 최적화 (아이템 버튼 시각적 피드백) ---
        const itemSlots = this.element.querySelectorAll('.btn-square-item');
        itemSlots.forEach(btn => {
            const handlePress = () => {
                btn.classList.add('pressed');
                // 햅틱 피드백
                hapticManager.light();
            };

            const handleRelease = () => {
                btn.classList.remove('pressed');
            };

            // 터치 이벤트
            btn.addEventListener('touchstart', (e) => {
                handlePress();
            }, { passive: true });

            btn.addEventListener('touchend', handleRelease);
            btn.addEventListener('touchcancel', handleRelease);

            // 마우스 이벤트
            btn.addEventListener('mousedown', handlePress);
            btn.addEventListener('mouseup', handleRelease);
            btn.addEventListener('mouseleave', handleRelease);
        });
    }

    updateShieldCount(count) {
        const countSpan = this.element.querySelector('#shield-count-label');
        const btnShield = this.element.querySelector('#btn-shield-toggle');

        if (countSpan) {
            const suffix = this.localization.get('item_count_suffix') || '';
            countSpan.textContent = `${count}${suffix}`;
            (/** @type {any} */ (countSpan)).style.display = 'block'; // 0개여도 항상 노출
        }

        if (btnShield) {
            if (count === 0) {
                btnShield.classList.add('empty-shield');
            } else {
                btnShield.classList.remove('empty-shield');
            }
        }
    }

    setShieldActive(isActive) {
        this.isShieldActive = isActive;
        this.shieldTargetValue = isActive ? 1.0 : 0.0;

        const btnShield = this.element.querySelector('#btn-shield-toggle');
        if (btnShield) {
            if (isActive) {
                btnShield.classList.add('active');
            } else {
                btnShield.classList.remove('active');
            }
        }
    }

    show() {
        if (this.element) {
            const el = this.element;
            el.classList.remove('hidden');
            (/** @type {any} */ (el)).style.transition = '';
            (/** @type {any} */ (el)).style.backgroundColor = '';
            el.classList.remove('fade-out-bg');

            // 퇴장 애니메이션 리셋
            const exits = this.element.querySelectorAll('.exit-up, .exit-down, .exit-left, .exit-right');
            exits.forEach(el => el.classList.remove('exit-up', 'exit-down', 'exit-left', 'exit-right'));

            // 다국어 적용
            if (this.localization) this.updateTitle(this.localization);
        }
        // 플레이어 애니메이션 상태 리셋
        this.animState = 'idle';
        if (this.virtualCanvas) this.virtualCanvas.style.display = 'block';
    }

    playExitAnimations() {
        // 플레이어 애니메이션 시작
        this.animState = 'exiting';
        this.exitStartTime = performance.now();

        // UP: 힌트, 상단 컨트롤, 연령 제한
        const upElements = this.element.querySelectorAll('.hint-banner, .top-controls, .age-rating');
        upElements.forEach(el => el.classList.add('exit-up'));

        // LEFT: 타이틀, 시작 버튼
        const titleMain = this.element.querySelector('.flash-title-main');
        const btnStart = this.element.querySelector('#btn-start');
        if (titleMain) titleMain.classList.add('exit-left');
        if (btnStart) btnStart.classList.add('exit-left');

        // RIGHT: NEXT 타이틀, 리더보드
        const nextTitle = this.element.querySelector('.next-title');
        const btnLeaderboard = this.element.querySelector('#btn-leaderboard');
        if (nextTitle) nextTitle.classList.add('exit-right');
        if (btnLeaderboard) btnLeaderboard.classList.add('exit-right');

        // DOWN: 아이템 트레이, 하단 브랜드, 플레이어 플레이스홀더
        const itemTray = this.element.querySelector('.item-tray');
        const studioBrand = this.element.querySelector('.studio-brand-group');
        const playerPlaceholder = this.element.querySelector('.player-placeholder');

        if (itemTray) itemTray.classList.add('exit-down');
        if (studioBrand) studioBrand.classList.add('exit-down');
    }

    hide() {
        // 잔상 방지를 위해 즉시 숨김
        if (this.virtualCanvas) (/** @type {any} */ (this.virtualCanvas)).style.display = 'none';

        const el = this.element;
        const isAnimating = el.querySelector('.exit-up, .exit-left');

        if (isAnimating) {
            // 게임이 더 잘 보이도록 배경 페이드 아웃
            el.classList.add('fade-out-bg');

            setTimeout(() => {
                if (el) el.classList.add('hidden');
                el.classList.remove('fade-out-bg');
            }, GameConfig.Animation.FADE_DURATION);
        } else {
            if (el) el.classList.add('hidden');
        }
    }

    drawVirtualPlayer(scale = 2.0) {
        if (!this.virtualCtx || !this.virtualCanvas || !this.playerRenderer) return;

        const ctx = this.virtualCtx;
        const width = (/** @type {any} */ (this.virtualCanvas)).width;
        const height = (/** @type {any} */ (this.virtualCanvas)).height;
        const now = performance.now();
        const dt = (now - this.lastFrameTime) / 1000;
        this.lastFrameTime = now;

        // 상태에 따른 스케일 계산
        let currentScale = scale;

        if (this.animState === 'exiting') {
            currentScale = 2.0;
        }

        // 실드 애니메이션 로직
        const speed = 10.0;
        const diff = this.shieldTargetValue - this.shieldAnimValue;

        if (Math.abs(diff) > 0.001) {
            this.shieldAnimValue += diff * Math.min(1, dt * speed);
        } else {
            this.shieldAnimValue = this.shieldTargetValue;
        }

        ctx.clearRect(0, 0, width, height);

        // 플레이어 렌더링
        this.playerRenderer.draw(ctx, width / 2, height / 2, false, 1.0, currentScale, this.shieldAnimValue > 0.1);
    }

    updateTitle(localization) {
        const h1 = this.element.querySelector('h1');
        if (!h1 || !localization) return;

        const titleText = localization.get('main_title');

        let html = '<div class="flash-title-container">';
        html += `<div class="flash-title-main">${titleText}</div>`;
        html += '<span class="next-title">NEXT</span>';
        html += '</div>';

        h1.innerHTML = html;
    }

    updateButtonStatus(localization) {
        const btnStart = this.element.querySelector('#btn-start');
        if (!btnStart || !localization) return;

        const startText = localization.get('btn_start') || 'Start Game';
        btnStart.textContent = startText;
    }

    /**
     * 특정 슬롯에 툴팁을 표시합니다.
     * @param {string} slotId - 슬롯 엘리먼트 ID
     * @param {string} message - 표시할 메시지
     * @param {number} duration - 지속 시간 (ms)
     */
    showTooltip(slotId, message, duration = 3000) {
        this.hideAllTooltips();

        const slot = this.element.querySelector(`#${slotId}`);
        if (!slot) return;

        const tooltip = slot.querySelector('.tooltip');
        if (tooltip) tooltip.innerHTML = message;

        (/** @type {any} */ (slot)).style.zIndex = '1000';
        slot.classList.add('show-tooltip');

        if (this._tooltipTimeouts[slotId]) {
            clearTimeout(this._tooltipTimeouts[slotId]);
        }

        this._tooltipTimeouts[slotId] = setTimeout(() => {
            slot.classList.remove('show-tooltip');
            (/** @type {any} */ (slot)).style.zIndex = '';
            delete this._tooltipTimeouts[slotId];
        }, duration);
    }

    /**
     * 현재 표시 중인 모든 툴팁을 즉시 제거합니다.
     */
    hideAllTooltips() {
        const slotsWithTooltip = this.element.querySelectorAll('.show-tooltip');

        slotsWithTooltip.forEach(el => {
            const slot = el;
            slot.classList.remove('show-tooltip');
            (/** @type {any} */ (slot)).style.zIndex = '';
            const slotId = (/** @type {any} */ (slot)).id;
            if (this._tooltipTimeouts[slotId]) {
                clearTimeout(this._tooltipTimeouts[slotId]);
                delete this._tooltipTimeouts[slotId];
            }
        });

        const visibleTooltips = this.element.querySelectorAll('.tooltip');
        visibleTooltips.forEach(t => t.parentElement?.classList.remove('show-tooltip'));
    }
}

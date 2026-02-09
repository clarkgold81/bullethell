import BaseComponent from './BaseComponent.js';
import { gsap } from 'gsap';
import AnalyticsService from '../services/AnalyticsService.js';

import { UIUtils } from './utils/UIUtils.js';
import { AnalyticsEvents } from '../config/Constants.js';
import CONFIG from '../config/Config.js';
import { hapticService } from '../services/HapticService.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';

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

        // 쿨타임 상태
        this._isShieldCooldown = false;
        this._cooldownTicker = null;
        this._shieldCount = 0;

        // 제거됨: virtualCanvas, virtualCtx, playerRenderer - Pixi.js 마이그레이션

        this.animState = 'idle'; // 'idle' | 'exiting'
        this.exitStartTime = 0;

        // 아이템 관련 GSAP 애니메이션 저장소
        this._itemAnimations = {};

        // 초기 마운트 실행 (항상 상주하는 메인 화면이므로)
        this.mount();

        // [Dev] 테스트용 메달 노출 메서드 전역 등록
        if (import.meta.env.DEV || CONFIG.isDev) {
            /** @type {any} */ (window).showDebugMedals = (gold = 3, silver = 7, bronze = 12) => {
                this.setMedals({ gold, silver, bronze });
                console.log('%c[Debug] Medals Updated:', 'color: #ffd700; font-weight: bold;', {
                    gold,
                    silver,
                    bronze
                });
            };
        }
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
            this.updateShieldCount(data);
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

        // 프로필 로드 또는 갱신 시 메달 정보 업데이트
        this.subscribeEvent(EVENTS.USER.PROFILE_UPDATED, (profile) => {
            this.setMedals(profile.medals);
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
                if (this.animState === 'exiting') return;

                AnalyticsService.logEvent(AnalyticsEvents.START_BUTTON_CLICK); // [Analytics] Start Button Click
                if (this.callbacks.onClick) this.callbacks.onClick();

                // 애니메이션 Promise를 반환하여 bindFastClick이 완료를 기다리게 함
                return this.playExitAnimations().then(() => {
                    if (this.callbacks.onStart) this.callbacks.onStart();
                });
            });
        }

        if (btnGodMode) {
            this.bindFastClick(btnGodMode, () => {
                if (this.animState === 'exiting') return;
                if (this.callbacks.onGodMode) this.callbacks.onGodMode();
            });
        }

        if (btnShieldToggle) {
            this.bindFastClick(btnShieldToggle, (e) => {
                if (this.animState === 'exiting') return;
                e.stopPropagation();
                if (this.callbacks.onClick) this.callbacks.onClick();

                // [Fix] 쿨타임 중이고 실드가 0개일 때만 안내 툴팁 표시
                if (this._isShieldCooldown && this._shieldCount === 0) {
                    this.showTooltip(
                        'shield-slot',
                        this.localization.get('shield_charge_limit_guide')
                    );
                    return; // 0개이면 토글 불가
                }

                if (this._shieldCount === 0 && !this._isShieldCooldown) {
                    this.showTooltip('shield-slot', this.localization.get('shield_empty_guide'));
                } else if (this.callbacks.onShieldToggle) {
                    this.hideAllTooltips('shield-slot');
                    this.callbacks.onShieldToggle();

                    // Let's assume the callback handles state, so we log the intent.)
                    const willTurnOn = !btnShieldToggle.classList.contains('active');
                    AnalyticsService.logEvent(AnalyticsEvents.SHIELD_TOGGLE, {
                        state: willTurnOn ? 'on' : 'off'
                    });
                }
            });
        }

        if (shieldTooltip) {
            this.bindFastClick(shieldTooltip, (e) => {
                e.stopPropagation();
                AnalyticsService.logEvent(AnalyticsEvents.SHIELD_CHARGE_CLICK); // [Analytics] Shield Charge/Tooltip Click
                if (this.callbacks.onShieldCharge) this.callbacks.onShieldCharge();
                this.hideAllTooltips();
            });
        }

        if (lockedSlot) {
            this.bindFastClick(lockedSlot, (e) => {
                if (this.animState === 'exiting') return;
                e.stopPropagation();
                if (this.callbacks.onClick) this.callbacks.onClick();
                this.showTooltip('locked-item-slot', this.localization.get('item_coming_soon'));
            });
        }

        if (btnLeaderboard) {
            this.bindFastClick(btnLeaderboard, () => {
                if (this.animState === 'exiting') return;
                AnalyticsService.logEvent(AnalyticsEvents.RANK_BUTTON_CLICK); // [Analytics] Rank/Leaderboard Button Click
                if (this.callbacks.onLeaderboard) this.callbacks.onLeaderboard();
            });
        }

        // --- 모바일 터치 최적화 (CSS 관리) ---
        const itemSlots = this.qsa('.btn-square-item');
        itemSlots.forEach((btn) => {
            const handlePress = () => {
                btn.classList.add('pressed');
                hapticService.light();
            };

            const handleRelease = () => {
                btn.classList.remove('pressed');
            };

            this.addListener(btn, 'touchstart', handlePress, { passive: true });
            this.addListener(btn, 'touchend', handleRelease);
            this.addListener(btn, 'touchcancel', handleRelease);
            this.addListener(btn, 'mousedown', handlePress);
            this.addListener(btn, 'mouseup', handleRelease);
            this.addListener(btn, 'mouseleave', handleRelease);
        });
    }

    updateShieldCount(data) {
        // data가 숫자일 수도 있고 객체({count, isCooldown})일 수도 있음
        const count = typeof data === 'object' ? data.count : data;
        const isCooldown = typeof data === 'object' ? !!data.isCooldown : false;
        this._isShieldCooldown = isCooldown;
        this._shieldCount = count;

        const countSpan = this.qs('#shield-count-label');
        const btnShield = this.qs('#btn-shield-toggle');

        if (countSpan) {
            // [Fix] 실드가 1개 이상 있다면 쿨타임 여부와 관계없이 개수를 우선 표시
            if (isCooldown && count === 0) {
                // 쿨타임 중이고 실드가 0개일 때만 시간 표시
                countSpan.textContent = data.cooldownRemaining || '00:00:00';
                countSpan.style.fontSize = '1.2em'; // 가독성을 위해 더욱 확대
                countSpan.style.background = 'rgba(0, 0, 0, 0.7)'; // 글자가 잘 보이도록 배경을 더 어둡게
                this._startCooldownTicker();
            } else {
                const suffix = this.localization.get('item_count_suffix') || '';
                countSpan.textContent = `${count}${suffix}`;
                countSpan.style.fontSize = ''; // 원복
                countSpan.style.background = ''; // 원복
                this._stopCooldownTicker();
            }
            countSpan.style.display = 'block';
        }

        if (btnShield) {
            const wasEmpty = btnShield.classList.contains('empty-shield');
            const isEmpty = count === 0 && !isCooldown; // 쿨타임 중이면 비어있는 연출 안 함 (시간이 보이므로)

            btnShield.classList.toggle('empty-shield', isEmpty);

            // Empty Shield Animation (Pink Glow & Wiggle)
            if (isEmpty) {
                this._startEmptyShieldAnimation(btnShield);
            } else {
                this._stopEmptyShieldAnimation(btnShield);
            }
        }
    }

    /**
     * 쿨타임 실시간 갱신 티커
     */
    _startCooldownTicker() {
        if (this._cooldownTicker) return;

        this._cooldownTicker = setInterval(() => {
            if (!this._isShieldCooldown || !this.qs('#btn-shield-toggle')) {
                this._stopCooldownTicker();
                return;
            }

            // ShieldManager에서 최신 시간을 가져와야 함.
            // 여기서는 간단히 이벤트를 다시 요청하거나 Manager 접근이 필요.
            // StartScreen.js 전반적으로 callbacks를 통해 Manager와 통신함.
            if (this.callbacks.onGetCooldownText) {
                const timeText = this.callbacks.onGetCooldownText();
                const countSpan = this.qs('#shield-count-label');
                if (countSpan) countSpan.textContent = timeText;
            }
        }, 1000);
    }

    _stopCooldownTicker() {
        if (this._cooldownTicker) {
            clearInterval(this._cooldownTicker);
            this._cooldownTicker = null;
        }
    }

    setShieldActive(isActive) {
        this.isShieldActive = isActive;
        this.shieldTargetValue = isActive ? 1.0 : 0.0;

        const btnShield = this.qs('#btn-shield-toggle');
        if (btnShield) {
            const wasActive = btnShield.classList.contains('active');
            btnShield.classList.toggle('active', isActive);

            // Active Glow Animation (Pulse)
            if (isActive) {
                this._startActiveGlowAnimation(btnShield);
            } else {
                this._stopActiveGlowAnimation(btnShield);
            }
        }
    }

    /**
     * 메달 개수 반영
     * @param {Object} medals { gold, silver, bronze }
     */
    setMedals(medals) {
        if (!medals) return;
        const goldEl = this.qs('#medal-count-gold');
        const silverEl = this.qs('#medal-count-silver');
        const bronzeEl = this.qs('#medal-count-bronze');

        if (goldEl) goldEl.textContent = medals.gold || 0;
        if (silverEl) silverEl.textContent = medals.silver || 0;
        if (bronzeEl) bronzeEl.textContent = medals.bronze || 0;

        // 메달이 항상 보이도록 설정 (사용자 요청: 리더보드 버튼 내부)
        const tray = this.qs('.medal-tray-inline');
        if (tray) {
            tray.style.display = 'flex';
        }
    }

    /**
     * [Debug] 메달 UI 테스트를 위한 강제 노출 메서드
     * @param {number} gold
     * @param {number} silver
     * @param {number} bronze
     */
    showDebugMedals(gold = 1, silver = 1, bronze = 1) {
        this.setMedals({ gold, silver, bronze });
    }

    render() {
        if (!this.localization) return;
        this.updateTitle(this.localization);
        this.updateButtonStatus(this.localization);
    }

    show(animate = true, onComplete = null) {
        if (this.element) {
            const el = this.element;
            el.classList.remove('hidden');
            el.style.display = '';
            el.style.transition = '';
            el.style.backgroundColor = '';
            el.classList.remove('fade-out-bg');

            // GSAP Entry Animation
            const slideElements = this.qsa(
                '.start-main-content, .studio-brand-group, .top-controls, .hint-banner'
            );

            // Kill existing tweens to prevent conflict
            gsap.killTweensOf(slideElements);

            if (animate) {
                gsap.fromTo(
                    slideElements,
                    { x: '-100%', opacity: 0 },
                    {
                        x: '0%',
                        opacity: 1,
                        duration: 0.8,
                        ease: 'power3.out',
                        stagger: 0.1,
                        clearProps: 'transform,opacity',
                        onComplete: () => {
                            if (onComplete) onComplete();
                        }
                    }
                );
            } else {
                gsap.set(slideElements, { x: '0%', opacity: 1, clearProps: 'transform,opacity' });
                if (onComplete) onComplete();
            }

            // Floating Icon Animation (Loop)
            const mainIcon = this.qs('.player-placeholder');
            if (mainIcon) {
                gsap.killTweensOf(mainIcon); // Reset
                gsap.to(mainIcon, {
                    y: -15, // Increase amplitude slightly
                    duration: 1.5,
                    yoyo: true,
                    repeat: -1,
                    ease: 'sine.inOut'
                });
            }

            // [Refactor] UI 상태 통합 동기화 호출
            this.updateShieldCount({
                count: this._shieldCount,
                isCooldown: this._isShieldCooldown
            });
            this.setShieldActive(this.isShieldActive);
        }
        this.animState = 'idle';
    }

    playExitAnimations() {
        return new Promise((resolve) => {
            this.animState = 'exiting';
            this.exitStartTime = performance.now();

            // 1. UP: 힌트, 상단 컨트롤, 연령 제한
            const upElements = this.qsa('.hint-banner, .top-controls, .age-rating');
            if (upElements.length) {
                gsap.to(upElements, {
                    y: '-100vh',
                    opacity: 0,
                    duration: 0.5,
                    ease: 'back.in(0.7)'
                });
            }

            // 2. LEFT: 타이틀, 시작 버튼
            const titleMain = this.qs('.flash-title-main');
            const btnStart = this.qs('#btn-start');

            const leftElements = [titleMain, btnStart].filter((el) => el);
            if (leftElements.length) {
                gsap.to(leftElements, {
                    x: '-100vw',
                    opacity: 0,
                    duration: 0.5,
                    ease: 'back.in(0.7)',
                    onComplete: resolve
                });
            } else {
                resolve();
            }

            // 3. RIGHT: NEXT 타이틀, 리더보드
            const nextTitle = this.qs('.next-title');
            const btnLeaderboard = this.qs('#btn-leaderboard');
            const rightElements = [nextTitle, btnLeaderboard].filter((el) => el);
            if (rightElements.length) {
                gsap.to(rightElements, {
                    x: '100vw',
                    opacity: 0,
                    duration: 0.5,
                    ease: 'back.in(0.7)'
                });
            }

            // 4. DOWN: 아이템 트레이, 하단 브랜드, 플레이어 플레이스홀더
            const itemTray = this.qs('.item-tray');
            const studioBrand = this.qs('.studio-brand-group');
            const downElements = [itemTray, studioBrand].filter((el) => el);
            if (downElements.length) {
                gsap.to(downElements, {
                    y: '100vh',
                    opacity: 0,
                    duration: 0.5,
                    ease: 'back.in(0.7)'
                });
            }
        });
    }

    hide() {
        // if (this.virtualCanvas) this.virtualCanvas.style.display = 'none'; // 제거됨

        const el = this.element;
        if (!el) return;

        // StartScreen이 완전히 숨겨질 때 모든 애니메이션 중단
        gsap.killTweensOf(this.qsa('*'));
        this._stopCooldownTicker();

        // 페이드 아웃 배경 처리 (기존 로직 유지하되 GSAP로 제어 가능)
        // 여기서는 간단히 클래스 기반 페이드아웃이나 즉시 숨김을 처리합니다.
        // playExitAnimations가 이미 실행되었을 것이므로, 여기서는 최종 정리만 합니다.

        el.classList.add('hidden');
        el.style.display = 'none';

        // 애니메이션에 의해 변경된 인라인 스타일 초기화 (재진입 시 문제 방지)
        // show()에서 어차피 초기화하지만, 확실히 하기 위해
        gsap.set(this.qsa('*'), { clearProps: 'all' });
    }

    updateShieldAnimation(dt) {
        const speed = 10.0;
        const diff = this.shieldTargetValue - this.shieldAnimValue;

        if (Math.abs(diff) > 0.001) {
            this.shieldAnimValue += diff * Math.min(1, dt * speed);
        } else {
            this.shieldAnimValue = this.shieldTargetValue;
        }
    }

    getShieldAnimLevel() {
        return this.shieldAnimValue;
    }

    // drawVirtualPlayer 제거됨 (Pixi.js로 대체)

    updateTitle(localization) {
        const h1 = this.qs('h1');
        if (!h1 || !localization) return;

        const titleText = localization.get('main_title');

        const isEn = localization.lang === 'en';
        const lines = titleText.split('\n');

        if (isEn && lines.length >= 2) {
            h1.innerHTML = `
                <div class="flash-title-container">
                    <div class="flash-title-main">${lines[0]}</div>
                    <span class="next-title en-sub">${lines[1]}</span>
                </div>
            `;
        } else {
            h1.innerHTML = `
                <div class="flash-title-container">
                    <div class="flash-title-main">${titleText}</div>
                    <span class="next-title">NEXT</span>
                </div>
            `;
        }
    }

    updateButtonStatus(localization) {
        const btnStart = this.qs('#btn-start');
        if (btnStart && localization) {
            btnStart.textContent = localization.get('btn_start') || 'Start Game';
        }

        const btnLeaderboardLabel = this.qs('#btn-leaderboard [data-i18n="btn_leaderboard"]');
        if (btnLeaderboardLabel && localization) {
            btnLeaderboardLabel.innerHTML = localization.get('btn_leaderboard');
        }
    }

    showTooltip(slotId, message, duration = 3000) {
        const slot = this.qs(`#${slotId}`);
        if (!slot) return;

        const tooltip = slot.querySelector('.tooltip');
        if (!tooltip) return;

        // 다른 툴팁 숨기기 (현재 것 제외)
        this.hideAllTooltips(slotId);

        // 현재 툴팁의 모든 애니메이션(특히 hide 중인 것) 중단
        gsap.killTweensOf(tooltip);
        const animKey = `tooltip-${slotId}`;
        if (this._itemAnimations[animKey]) {
            this._itemAnimations[animKey].kill();
            delete this._itemAnimations[animKey];
        }

        tooltip.innerHTML = message;
        slot.style.zIndex = '1000';
        slot.classList.add('show-tooltip');

        // Entry Animation (Opacity only)
        gsap.fromTo(
            tooltip,
            { opacity: 0 },
            {
                opacity: 1,
                duration: 0.2,
                ease: 'power2.out'
            }
        );

        // Auto Hide
        if (this._tooltipTimeouts[slotId]) {
            this._tooltipTimeouts[slotId].kill();
        }

        this._tooltipTimeouts[slotId] = gsap.delayedCall(duration / 1000, () => {
            this.hideTooltip(slotId);
        });
    }

    hideTooltip(slotId, immediate = false) {
        const slot = this.qs(`#${slotId}`);
        if (!slot) return;

        const tooltip = slot.querySelector('.tooltip');
        if (!tooltip) return;

        const cleanup = () => {
            slot.classList.remove('show-tooltip');
            slot.style.zIndex = '';
            gsap.set(tooltip, { clearProps: 'all' });
        };

        const animKey = `tooltip-${slotId}`;
        if (this._itemAnimations[animKey]) {
            this._itemAnimations[animKey].kill();
            delete this._itemAnimations[animKey];
        }

        if (this._tooltipTimeouts[slotId]) {
            this._tooltipTimeouts[slotId].kill();
            delete this._tooltipTimeouts[slotId];
        }

        if (immediate) {
            gsap.killTweensOf(tooltip);
            cleanup();
        } else {
            // Exit Animation
            gsap.to(tooltip, {
                opacity: 0,
                scale: 0.95,
                y: 20,
                duration: 0.3,
                ease: 'power2.in',
                onComplete: cleanup
            });
        }
    }

    hideAllTooltips(excludeId = null) {
        this.qsa('.show-tooltip').forEach((slot) => {
            if (slot.id !== excludeId) {
                this.hideTooltip(slot.id);
            }
        });
    }

    /**
     * 빈 실드 버튼 애니메이션 시작 (Glow & Wiggle)
     */
    _startEmptyShieldAnimation(btn) {
        this._stopEmptyShieldAnimation(btn);

        // 1. 규칙적인 1초 주기의 네온 블링크 (색상 환원)
        const glowTl = gsap.fromTo(
            btn,
            {
                boxShadow: '0 0 0px rgba(255, 40, 100, 0)',
                borderColor: 'rgba(var(--color-primary-rgb), 0.3)'
            },
            {
                boxShadow: '0 0 15px rgba(255, 40, 100, 0.8), 0 0 30px rgba(255, 40, 100, 0.4)',
                borderColor: 'rgba(255, 80, 130, 1)',
                duration: 1,
                repeat: -1,
                yoyo: true,
                ease: 'steps(1)'
            }
        );

        // 2. 방패 흔들림 애니메이션 복구
        const icon = btn.querySelector('.icon-shield');
        const wiggleTl = icon
            ? gsap.to(icon, {
                  rotation: 20,
                  duration: 0.4,
                  repeat: -1,
                  yoyo: true,
                  ease: 'power1.inOut',
                  startAt: { rotation: -20 }
              })
            : null;

        this._itemAnimations['empty-shield-glow'] = glowTl;
        this._itemAnimations['empty-shield-wiggle'] = wiggleTl;
    }

    _stopEmptyShieldAnimation(btn) {
        if (this._itemAnimations['empty-shield-glow']) {
            this._itemAnimations['empty-shield-glow'].kill();
            delete this._itemAnimations['empty-shield-glow'];
        }
        if (this._itemAnimations['empty-shield-wiggle']) {
            this._itemAnimations['empty-shield-wiggle'].kill();
            delete this._itemAnimations['empty-shield-wiggle'];
        }
        gsap.set(btn, { clearProps: 'boxShadow,borderColor,background' });
        const icon = btn.querySelector('.icon-shield');
        if (icon) gsap.set(icon, { clearProps: 'rotation' });
    }

    /**
     * 활성 상태 글로우 애니메이션 시작
     */
    _startActiveGlowAnimation(btn) {
        // 사용자 요청으로 글로우 효과는 제거하고 클래스(아이템 배경색 강조)만 유지합니다.
        this._stopActiveGlowAnimation(btn);
    }

    _stopActiveGlowAnimation(btn) {
        if (this._itemAnimations['active-glow']) {
            this._itemAnimations['active-glow'].kill();
            delete this._itemAnimations['active-glow'];
        }
    }
}

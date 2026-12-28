import BaseComponent from './BaseComponent.js';
import { gsap } from 'gsap';
import AnalyticsService from '../services/AnalyticsService.js';

import { AnalyticsEvents } from '../config/Constants.js';
import { EVENTS } from '../config/Events.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import authService from '../services/AuthService.js';
import PixiStartScreen from './pixi/PixiStartScreen.js';
import { platformService } from '../services/PlatformService.js';
import {
    dailyMissionService,
    getKstResetCountdown,
    getKstDateKey
} from '../services/DailyMissionService.js';
import { getShipParts } from '../entities/CoreShape.js';

/**
 * 시작 화면 클래스
 * 게임 시작 전 메인 메뉴 화면을 관리합니다.
 */
export default class StartScreen extends BaseComponent {
    constructor(elementId, callbacks, localization, game = null) {
        super(elementId);
        this.callbacks = callbacks; // { onStart, onGodMode, onLeaderboard }
        this.localization = localization;
        this.game = game;
        this.pixiScreen = null;
        this._tooltipTimeouts = {};
        this._energyAdPending = false;
        this._energyFeedbackTimeout = null;
        /** 어제 일간 랭킹 보상 자동 수령: 진행 중 여부, 확인을 마친 '유저:날짜' */
        this._rankRewardPending = false;
        /** @type {string | null} */
        this._rankRewardCheckedKey = null;
        this._rankUpdateRequest = 0;

        // 제거됨: virtualCanvas, virtualCtx, playerRenderer - Pixi.js 마이그레이션

        this.animState = 'idle'; // 'idle' | 'exiting'
        this.exitStartTime = 0;
        this._energyRefreshInterval = null;

        // 아이템 관련 GSAP 애니메이션 저장소
        this._itemAnimations = {};

        this._coinBoostInterval = null;
        this._missionModalBound = false;
        this._shopModalBound = false;
        this._shopMessage = '';
        this._dailyResetInterval = null;
        this._dailyResetDateKey = getKstDateKey();

        // 초기 마운트 실행 (항상 상주하는 메인 화면이므로)
        this.mount();

        if (this.game?.pixiReady && this.game?.pixiUILayer) {
            this._initPixiScreen();
        }
    }

    _initPixiScreen() {
        // 하단 배너·상단 여백이 바뀌면(배너 로드 완료 등) 홈 레이아웃과 플레이어 위치를 다시 맞춘다
        platformService.onInsetsChange(() => {
            if (!this.pixiScreen) return;
            this.game.recalcStartScreenPosition?.();
            this.game.updateStartScreenPlayerPosition?.();
        });
        this.pixiScreen = new PixiStartScreen(this.game.pixiUILayer, {
            onStartClick: () => this._handleStartClick(),
            onShieldClick: () => this._handleShieldClick(),
            onShieldVisualState: (state) => {
                this.game?.player?.renderer?.setStartShieldState?.(state);
            },
            onLeaderboardClick: () => {
                if (this.animState === 'exiting') return;
                AnalyticsService.logEvent(AnalyticsEvents.RANK_BUTTON_CLICK);
                this.callbacks.onLeaderboard?.();
            },
            onMissionClick: () => {
                if (this.animState === 'exiting') return;
                this.callbacks.onClick?.();
                this.openMissionModal();
            },
            onShopClick: () => {
                if (this.animState === 'exiting') return;
                this.callbacks.onClick?.();
                this.openShopModal();
            },
            onSettings: () => {
                if (this.animState === 'exiting') return;
                this.callbacks.onClick?.();
                AnalyticsService.logEvent(AnalyticsEvents.SETTINGS_BUTTON_CLICK);
                // Pixi 탭 처리에서 유령 클릭을 잠시 차단하므로 숨겨진 DOM 버튼을
                // programmatic click()으로 거치면 설정 팝업 이벤트까지 차단될 수 있다.
                // 팝업을 직접 열어 설정 버튼이 항상 반응하도록 한다.
                this.game?.uiManager?.popupManager?.settingsPopup?.show();
            },
            onEnergyClick: async () => {
                if (this.animState === 'exiting') return;
                this.callbacks.onClick?.();
                if (this.callbacks.canStart?.()) return;
                if (this.callbacks.onEnergyAdAndStart) {
                    await this.callbacks.onEnergyAdAndStart();
                }
            }
        });
        if (this.localization) {
            this.pixiScreen.setHintText(this.localization.get('hint_initial') || '');
        }
        this.game?.hintManager?.setRenderer((text) => this.pixiScreen?.setHintText(text));
        if (this.element) {
            this.element.style.display = 'none';
        }
    }

    async _handleStartClick() {
        if (this.animState === 'exiting') return;
        if (this.callbacks.onClick) this.callbacks.onClick();

        if (this.callbacks.canStart && !this.callbacks.canStart()) {
            this.showEnergyRequiredFeedback();
            if (this.callbacks.onEnergyAdAndStart) {
                await this.callbacks.onEnergyAdAndStart();
            }
            return;
        }

        AnalyticsService.logEvent(AnalyticsEvents.START_BUTTON_CLICK);
        return this.playExitAnimations().then(() => {
            if (this.callbacks.onStart) this.callbacks.onStart();
        });
    }

    async _handleShieldClick() {
        if (this.animState === 'exiting' || this._shieldPending) return;
        this._shieldPending = true;
        try {
            await this.callbacks.onShieldAd?.();
        } finally {
            this._shieldPending = false;
            this.updateShieldStatus();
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

        // 유저 이름 변경 시 타이틀 등 갱신이 필요할 경우 대비
        this.subscribeEvent(EVENTS.GAME.RANK_SNAPSHOT_UPDATED, () => this.updateMyRank());
        this.subscribeEvent(EVENTS.USER.PROFILE_UPDATED, () => this.updateMyRank());
        this.subscribeEvent(EVENTS.USER.NAME_CHANGED, () => {
            if (this.localization) this.updateTitle(this.localization);
        });
    }

    bindEvents() {
        const btnStart = this.qs('#btn-start');
        const btnShield = /** @type {HTMLButtonElement | null} */ (this.qs('#btn-shield-booster'));
        const btnGodMode = this.qs('#btn-god-mode');
        const btnLeaderboard = this.qs('#btn-leaderboard');
        const lockedSlot = this.qs('#locked-item-slot');

        if (btnStart) {
            this.bindFastClick(btnStart, async () => {
                if (this.animState === 'exiting') return;
                if (this.callbacks.onClick) this.callbacks.onClick();

                // 에너지 부족 시: 광고 보고 충전 후 게임 시작 흐름
                if (this.callbacks.canStart && !this.callbacks.canStart()) {
                    this.showEnergyRequiredFeedback();
                    if (this.callbacks.onEnergyAdAndStart) {
                        await this.callbacks.onEnergyAdAndStart();
                    }
                    return;
                }

                AnalyticsService.logEvent(AnalyticsEvents.START_BUTTON_CLICK); // [Analytics] Start Button Click

                // 애니메이션 Promise를 반환하여 bindFastClick이 완료를 기다리게 함
                return this.playExitAnimations().then(() => {
                    if (this.callbacks.onStart) this.callbacks.onStart();
                });
            });
        }

        if (btnShield) {
            this.bindFastClick(btnShield, async () => {
                if (this.animState === 'exiting' || btnShield.disabled) return;
                btnShield.disabled = true;
                try {
                    await this.callbacks.onShieldAd?.();
                } finally {
                    btnShield.disabled = false;
                    this.updateShieldStatus();
                }
            });
        }

        if (btnGodMode) {
            this.bindFastClick(btnGodMode, () => {
                if (this.animState === 'exiting') return;
                if (this.callbacks.onGodMode) this.callbacks.onGodMode();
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

        // 토너먼트 진입 버튼은 미션 패널 내부에 렌더링되며 updateDailyMissionsPanel에서 바인딩한다

        // --- 모바일 터치 최적화 (CSS 관리) ---
        const itemSlots = this.qsa('.btn-square-item');
        itemSlots.forEach((btn) => {
            const handlePress = () => {
                btn.classList.add('pressed');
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


    render() {
        if (!this.localization) return;
        this.updateTitle(this.localization);
        this.updateButtonStatus(this.localization);
    }

    show(animate = true, onComplete = null) {
        this.updateEnergyStatus();
        this.updateShieldStatus();
        this.updateDailyMissionsPanel();
        this.updateMyRank();
        this.claimDailyRankReward();
        this.updateDailyResetCountdown();
        if (this._dailyResetInterval === null) {
            this._dailyResetInterval = window.setInterval(
                () => this.updateDailyResetCountdown(),
                1000
            );
        }
        if (this._energyRefreshInterval === null) {
            this._energyRefreshInterval = window.setInterval(
                () => this.updateEnergyStatus(),
                1000
            );
        }

        if (this.pixiScreen) {
            if (this.element) this.element.style.display = 'none';
            this.pixiScreen.show(animate, onComplete);
            this.animState = 'idle';
            return;
        }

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
                // Short fade/rise entrance — no offscreen slides (motion comfort)
                gsap.fromTo(
                    slideElements,
                    { y: 12, opacity: 0 },
                    {
                        y: 0,
                        opacity: 1,
                        duration: 0.35,
                        ease: 'power2.out',
                        stagger: 0.05,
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

            // Floating Icon Animation (Loop) — skipped under reduced motion
            const mainIcon = this.qs('.player-placeholder');
            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (mainIcon && !reduceMotion) {
                gsap.killTweensOf(mainIcon); // Reset
                gsap.to(mainIcon, {
                    y: -15, // Increase amplitude slightly
                    duration: 1.5,
                    yoyo: true,
                    repeat: -1,
                    ease: 'sine.inOut'
                });
            }


        }
        this.animState = 'idle';
    }

    playExitAnimations() {
        if (this.pixiScreen) {
            this.animState = 'exiting';
            this.exitStartTime = performance.now();
            return this.pixiScreen.playExitAnimations();
        }
        return new Promise((resolve) => {
            this.animState = 'exiting';
            this.exitStartTime = performance.now();

            // Short unified fade/rise out — no offscreen fly-outs (motion comfort)
            const exitElements = this.qsa(
                '.hint-banner, .top-controls, .age-rating, .flash-title-main, .next-title, .energy-panel, .player-placeholder, #btn-start, #btn-shield-booster, #btn-leaderboard, .item-tray, .studio-brand-group, .daily-mission-panel, .status-bar-container'
            );
            if (exitElements.length) {
                gsap.to(exitElements, {
                    y: -12,
                    opacity: 0,
                    duration: 0.3,
                    ease: 'power2.in',
                    onComplete: resolve
                });
            } else {
                resolve();
            }
        });
    }

    hide() {
        if (this.pixiScreen) {
            this.pixiScreen.hide();
        }
        const el = this.element;
        if (this._energyRefreshInterval !== null) {
            window.clearInterval(this._energyRefreshInterval);
            this._energyRefreshInterval = null;
        }
        if (this._dailyResetInterval !== null) {
            window.clearInterval(this._dailyResetInterval);
            this._dailyResetInterval = null;
        }
        if (!el) return;
        if (this._energyFeedbackTimeout !== null) {
            window.clearTimeout(this._energyFeedbackTimeout);
            this._energyFeedbackTimeout = null;
        }

        // StartScreen이 완전히 숨겨질 때 모든 애니메이션 중단
        gsap.killTweensOf(this.qsa('*'));

        // 페이드 아웃 배경 처리 (기존 로직 유지하되 GSAP로 제어 가능)
        // 여기서는 간단히 클래스 기반 페이드아웃이나 즉시 숨김을 처리합니다.
        // playExitAnimations가 이미 실행되었을 것이므로, 여기서는 최종 정리만 합니다.

        el.classList.add('hidden');
        el.style.display = 'none';

        // 애니메이션에 의해 변경된 인라인 스타일 초기화 (재진입 시 문제 방지)
        // show()에서 어차피 초기화하지만, 확실히 하기 위해
        gsap.set(this.qsa('*'), { clearProps: 'all' });
    }


    // drawVirtualPlayer 제거됨 (Pixi.js로 대체)

    /**
     * 홈 화면에 들어올 때 어제 일간 랭킹 보상을 자동으로 받는다.
     * 서버가 하루 한 번만 지급하므로 여러 번 불러도 중복 지급은 없다.
     * 결과가 확정되면(받음·이미 받음·기록 없음) 그날은 다시 묻지 않는다.
     */
    async claimDailyRankReward() {
        const userId = authService.getUserId();
        if (!userId || this._rankRewardPending) return;
        // 서버와 동일한 09:00 KST 기준 날짜 키를 사용한다.
        const checkKey = `${userId}:${getKstDateKey()}`;
        if (this._rankRewardCheckedKey === checkKey) return;

        this._rankRewardPending = true;
        try {
            const status = await supabaseManager.getDailyRankRewardStatus(userId);
            if (!status?.canClaim || !status.coins) {
                this._rankRewardCheckedKey = checkKey;
                return;
            }

            const reward = Number(status.coins);
            const message = (this.localization?.get('daily_rank_reward_popup_message') ||
                '어제 일간 랭킹 보상으로 +{reward}코인을 받을 수 있습니다.').replace(
                '{reward}',
                String(reward)
            );
            const title = this.localization?.get('daily_rank_reward_title') || '랭킹 보상';
            const popup = this.game?.uiManager?.popupManager?.systemPopup;
            if (!popup) return;

            await popup.showAlert(message, title);

            let displayReward = 0;
            const res = await supabaseManager.claimDailyRankReward(userId);
            if (res?.claimed && res.coins > 0) {
                displayReward = dailyMissionService.grantCoins(res.coins);
            }
            if (res?.claimed || res?.reason) this._rankRewardCheckedKey = checkKey;

            if (displayReward > 0) {
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
                this.pixiScreen?.showCoinRewardAnimation(displayReward);
            }
        } finally {
            this._rankRewardPending = false;
        }
    }

    async updateMyRank() {
        const wrap = this.qs('#home-my-rank');
        const userId = authService.getUserId();
        const requestId = ++this._rankUpdateRequest;
        const dailyEntry = userId
            ? await supabaseManager.getUserEntry(userId, 'daily')
            : null;
        if (requestId !== this._rankUpdateRequest) return;
        const rank = dailyEntry?.rank || null;
        if (rank === null || !this.localization) {
            wrap?.classList.add('hidden');
            this.pixiScreen?.updateMyRank('');
            return;
        }
        const rankText = this.localization
            .get('my_rank_value')
            .replace('{rank}', rank.toLocaleString());
        if (this.pixiScreen) {
            this.pixiScreen.updateMyRank(rankText);
        }
        if (wrap) {
            wrap.textContent = rankText;
            wrap.classList.remove('hidden');
        }
    }

    updateTitle(localization) {
        if (!localization) return;
        const titleText = localization.get('main_title');
        const lines = titleText.split('\n');
        if (this.pixiScreen) {
            this.pixiScreen.setTitle(lines[0] || '', lines[1] || '');
            this.pixiScreen.setHintText(localization.get('hint_initial') || '');
        }
        const h1 = this.qs('h1');
        if (!h1) return;

        const isEn = localization.lang === 'en';

        if (lines.length >= 2) {
            h1.innerHTML = `
                <div class="flash-title-container">
                    <div class="flash-title-main">${lines[0]}</div>
                    <span class="next-title${isEn ? ' en-sub' : ''}">${lines[1]}</span>
                </div>
            `;
        } else {
            h1.innerHTML = `
                <div class="flash-title-container">
                    <div class="flash-title-main">${titleText}</div>
                </div>
            `;
        }
    }

    updateButtonStatus(localization) {
        if (this.pixiScreen && localization) {
            this.pixiScreen.setButtonLabels(
                localization.get('btn_start'),
                localization.get('btn_leaderboard'),
                localization.get('btn_shop')
            );
        }
        const btnStart = this.qs('#btn-start');
        if (btnStart && localization) {
            btnStart.textContent = localization.get('btn_start') || 'Start Game';
        }

        const btnLeaderboardLabel = this.qs('#btn-leaderboard [data-i18n="btn_leaderboard"]');
        if (btnLeaderboardLabel && localization) {
            btnLeaderboardLabel.innerHTML = localization.get('btn_leaderboard');
        }
        this.updateEnergyStatus();
        this.updateShieldStatus();
        this.updateDailyMissionsPanel();
    }

    updateShieldStatus() {
        const btnShield = this.qs('#btn-shield-booster');
        if (!this.localization) return;

        const isEquipped = this.callbacks.isShieldEquipped ? this.callbacks.isShieldEquipped() : false;
        const dailyFreeShield = this.callbacks.getDailyFreeShieldStatus
            ? this.callbacks.getDailyFreeShieldStatus()
            : { available: true };
        const coins = this.callbacks.getCoinBalance ? this.callbacks.getCoinBalance() : 0;
            const pixiTagText = '';
        const pixiAffordable = isEquipped || dailyFreeShield.available;
        if (this.pixiScreen) {
            this.pixiScreen.updateShield({
                isEquipped,
                tagText: pixiTagText,
                affordable: pixiAffordable,
                coinText: `${coins}C`,
                label: this.localization.get('shield_recharge_title') || '',
                promptText: this.localization.get('shield_prompt') || '',
                equippedPromptText: this.localization.get('shield_equipped_hint') || '',
                usedPromptText: this.localization.get('shield_used_hint') || ''
            });
        }

        if (!btnShield) return;
        const tagSpan = btnShield.querySelector('.shield-badge-tag');

        if (isEquipped) {
            btnShield.classList.add('is-equipped');
            btnShield.setAttribute('aria-label', this.localization.get('shield_equipped') || '실드 장착됨');
            if (tagSpan) {
                tagSpan.textContent = 'ON';
            }
        } else {
            btnShield.classList.remove('is-equipped');
            btnShield.setAttribute('aria-label', dailyFreeShield.available ? '오늘 무료 실드 장착' : '오늘 무료 실드 사용 완료');
            if (tagSpan) {
                const coins = this.callbacks.getCoinBalance ? this.callbacks.getCoinBalance() : 0;
                tagSpan.textContent = '';
                btnShield.classList.toggle('is-coin-affordable', dailyFreeShield.available);
            }
        }
    }

    _formatDurationHms(totalSeconds) {
        const sec = Math.max(0, Math.floor(totalSeconds));
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        const pad = (n) => String(n).padStart(2, '0');
        return `${pad(h)}:${pad(m)}:${pad(s)}`;
    }

    _ensureMissionModalEvents() {
        if (this._missionModalBound) return;
        const modal = document.getElementById('daily-mission-modal');
        const btnClose = document.getElementById('btn-mission-close');
        if (!modal) return;

        this._missionModalBound = true;
        if (btnClose) {
            this.bindFastClick(btnClose, (e) => {
                e.stopPropagation();
                if (this.callbacks.onClick) this.callbacks.onClick();
                this.closeMissionModal();
            });
        }
        // 바깥(배경)을 눌렀다 뗐을 때만 닫는다. 'click'만 보면, 미션 버튼을 뗄 때 열린 직후
        // 모바일 브라우저가 보내는 click이 새로 뜬 배경에 떨어져 창이 바로 닫혀 버린다.
        let isDownOutside = false;
        modal.addEventListener('pointerdown', (e) => {
            isDownOutside = e.target === modal;
        });
        modal.addEventListener('pointerup', (e) => {
            if (isDownOutside && e.target === modal) {
                this.closeMissionModal();
            }
            isDownOutside = false;
        });
    }

    openMissionModal() {
        this._ensureMissionModalEvents();
        const modal = document.getElementById('daily-mission-modal');
        if (!modal) return;
        this._renderMissionModalBody();
        modal.style.display = 'flex';
        modal.classList.remove('hidden');
        this._startCoinBoostTimer();
    }

    closeMissionModal() {
        const modal = document.getElementById('daily-mission-modal');
        if (!modal) return;
        modal.classList.add('hidden');
        modal.style.display = 'none';
        this._stopCoinBoostTimer();
    }

    _startCoinBoostTimer() {
        this._stopCoinBoostTimer();
        this._coinBoostInterval = setInterval(() => {
            const modal = document.getElementById('daily-mission-modal');
            if (!modal || modal.classList.contains('hidden')) {
                this._stopCoinBoostTimer();
                return;
            }
            const boostBtn = modal.querySelector('[data-coin-boost]');
            const boost = this.callbacks.getCoinBoostStatus ? this.callbacks.getCoinBoostStatus() : null;
            if (!boostBtn || !boost || !this.localization) return;
            const getText = (key, fallback) => this.localization.get(key) || fallback;
            if (boost.active) {
                boostBtn.setAttribute('disabled', 'true');
                boostBtn.textContent = getText('coin_boost_active', '코인 2배 적용 중 ({time})').replace(
                    '{time}',
                    this._formatDurationHms(boost.remainingSeconds)
                );
            } else {
                boostBtn.removeAttribute('disabled');
                boostBtn.textContent = getText('btn_coin_boost', '광고 24시간 코인 2배');
            }
        }, 1000);
    }

    _stopCoinBoostTimer() {
        if (this._coinBoostInterval) {
            clearInterval(this._coinBoostInterval);
            this._coinBoostInterval = null;
        }
    }

    updateDailyMissionsPanel() {
        const panel = this.qs('#daily-mission-panel');
        if ((!panel && !this.pixiScreen) || !this.callbacks.getDailyMissions || !this.localization) return;

        const missions = this.callbacks.getDailyMissions() || [];
        const coins = this.callbacks.getCoinBalance ? this.callbacks.getCoinBalance() : 0;
        const boost = this.callbacks.getCoinBoostStatus ? this.callbacks.getCoinBoostStatus() : null;
        const getText = (key, fallback) => this.localization.get(key) || fallback;

        const completedCount = missions.filter((m) => m.completed).length;
        const hasClaimable = missions.some((m) => m.completed && !m.claimed);

        if (this.pixiScreen) {
            this.pixiScreen.updateMissionSummary({
                title: getText('daily_missions_title', '오늘의 미션'),
                completedCount,
                totalCount: missions.length,
                hasClaimable,
                boostActive: !!boost?.active,
                coinsText: getText('coin_balance', '{coins}코인').replace('{coins}', String(coins))
            });
        }

        if (!panel) return;
        panel.innerHTML = `
            <button type="button" class="dm-summary-trigger${hasClaimable ? ' has-claimable' : ''}" data-open-mission-modal>
                <span class="dm-summary-left">
                    <span class="dm-summary-dot" aria-hidden="true"></span>
                    <span class="dm-summary-title">${getText('daily_missions_title', '오늘의 미션')}</span>
                    <span class="dm-summary-count">${completedCount}/${missions.length}</span>
                </span>
                <span class="dm-summary-right">
                    ${boost?.active ? '<span class="dm-boost-pill">2X</span>' : ''}
                    <span class="dm-coins">${getText('coin_balance', '{coins}코인').replace('{coins}', String(coins))}</span>
                    <span class="dm-summary-arrow" aria-hidden="true">›</span>
                </span>
            </button>
        `;

        const trigger = panel.querySelector('[data-open-mission-modal]');
        if (trigger) {
            this.bindFastClick(/** @type {HTMLElement} */ (trigger), (e) => {
                e.stopPropagation();
                if (this.animState === 'exiting') return;
                if (this.callbacks.onClick) this.callbacks.onClick();
                this.openMissionModal();
            });
        }

        const modal = document.getElementById('daily-mission-modal');
        if (modal && !modal.classList.contains('hidden')) {
            this._renderMissionModalBody();
        }
    }

    _ensureShopModalEvents() {
        if (this._shopModalBound) return;
        const modal = document.getElementById('shop-modal');
        const btnClose = document.getElementById('btn-shop-close');
        if (!modal) return;

        this._shopModalBound = true;
        if (btnClose) {
            this.bindFastClick(btnClose, (e) => {
                e.stopPropagation();
                if (this.callbacks.onClick) this.callbacks.onClick();
                this.closeShopModal();
            });
        }
        let isDownOutside = false;
        modal.addEventListener('pointerdown', (e) => {
            isDownOutside = e.target === modal;
        });
        modal.addEventListener('pointerup', (e) => {
            if (isDownOutside && e.target === modal) {
                this.closeShopModal();
            }
            isDownOutside = false;
        });
    }

    openShopModal() {
        this._ensureShopModalEvents();
        const modal = document.getElementById('shop-modal');
        if (!modal) return;
        this._shopMessage = '';
        this._renderShopModalBody();
        modal.style.display = 'flex';
        modal.classList.remove('hidden');
    }

    closeShopModal() {
        const modal = document.getElementById('shop-modal');
        if (!modal) return;
        modal.classList.add('hidden');
        modal.style.display = 'none';
    }

    _renderShopModalBody() {
        const body = document.getElementById('shop-modal-body');
        if (!body || !this.callbacks.getCoreSkins || !this.localization) return;

        const skins = this.callbacks.getCoreSkins() || [];
        const coins = this.callbacks.getCoinBalance ? this.callbacks.getCoinBalance() : 0;
        const getText = (key, fallback) => this.localization.get(key) || fallback;
        const isEn = this.localization.lang === 'en';

        const cards = skins
            .map((skin) => {
                const parts = getShipParts(skin.shape, 15);
                const toSvgPoints = (flat) =>
                    flat
                        .reduce((acc, value, index) => {
                            const pair = Math.floor(index / 2);
                            if (index % 2 === 0) acc.push(`${(32 + value).toFixed(1)},`);
                            else acc[pair] += (32 + value).toFixed(1);
                            return acc;
                        }, [])
                        .join(' ');
                const sparkleSpots = [
                    [12, 21],
                    [52, 16.5],
                    [54, 42.5],
                    [10, 40],
                    [50, 52],
                    [16, 8]
                ];
                const sparkleCount = [0, 2, 4, 6][skin.tier] ?? 3;
                const sparkles = sparkleSpots
                    .slice(0, sparkleCount)
                    .map(
                        ([sx, sy], index) =>
                            `<polygon points="${sx},${sy - 3} ${sx + 1.2},${sy} ${sx},${sy + 3} ${sx - 1.2},${sy}" fill="${index % 2 === 0 ? '#ffffff' : skin.accent}" opacity="0.9" />`
                    )
                    .join('');
                const glowOpacity = [0, 0.15, 0.25, 0.4][skin.tier] ?? 0.2;
                const wingPolygons = [...parts.canards, ...parts.wings, ...parts.tails]
                    .map(
                        (part) =>
                            `<polygon points="${toSvgPoints(part)}" fill="${skin.accent}" stroke="#ffffff" stroke-opacity="0.6" />`
                    )
                    .join('');
                const stripeLines = parts.stripes
                    .map(
                        (stripe) =>
                            `<line x1="${(32 + stripe[0]).toFixed(1)}" y1="${(32 + stripe[1]).toFixed(1)}" x2="${(32 + stripe[2]).toFixed(1)}" y2="${(32 + stripe[3]).toFixed(1)}" stroke="#ffffff" stroke-opacity="0.55" stroke-width="1.5" />`
                    )
                    .join('');
                const name = isEn ? skin.nameEn : skin.nameKo;
                // 기본 스킨(삼각)은 판매하지 않지만, 다른 스킨을 장착한 뒤 다시 장착할 수는 있다.
                const action =
                    skin.displayOnly && skin.equipped
                        ? `<span class="shop-skin-btn is-default">${getText('shop_default', '기본 스킨')}</span>`
                        : skin.equipped
                    ? `<button type="button" class="shop-skin-btn is-equipped" disabled>${getText('shop_equipped', '장착 중')}</button>`
                    : skin.owned
                      ? `<button type="button" class="shop-skin-btn" data-equip-skin="${skin.id}">${getText('shop_equip', '장착하기')}</button>`
                      : `<button type="button" class="shop-skin-btn is-buy${skin.affordable ? '' : ' is-unaffordable'}" data-buy-skin="${skin.id}">${getText('shop_buy', '{price}코인 구매').replace('{price}', String(skin.price))}</button>`;
                return `<div class="shop-skin-card${skin.equipped ? ' is-equipped' : ''}">
                    <svg class="shop-skin-preview" viewBox="0 0 64 64" aria-hidden="true">
                        <defs>
                            <linearGradient id="ship-grad-${skin.id}" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0" stop-color="#ffffff" />
                                <stop offset="0.45" stop-color="${skin.color}" />
                                <stop offset="1" stop-color="${skin.accent}" />
                            </linearGradient>
                        </defs>
                        <circle cx="32" cy="32" r="22" fill="${skin.accent}" opacity="${glowOpacity}" />
                        <polygon points="29.6,45.8 34.4,45.8 32,56" fill="${skin.accent}" opacity="0.55" />
                        <polygon points="30.5,45.8 33.5,45.8 32,52" fill="${skin.color}" opacity="0.85" />
                        <polygon points="31.2,45.8 32.8,45.8 32,49.5" fill="#ffffff" opacity="0.95" />
                        ${wingPolygons}
                        ${stripeLines}
                        <polygon points="${toSvgPoints(parts.fuselage)}" fill="url(#ship-grad-${skin.id})" stroke="#ffffff" stroke-width="1.5" />
                        <line x1="32" y1="31.2" x2="32" y2="44" stroke="${skin.accent}" stroke-opacity="0.7" />
                        ${sparkles}
                    </svg>
                    <span class="shop-skin-name">${name}</span>
                    ${action}
                </div>`;
            })
            .join('');

        body.innerHTML = `
            <div class="dm-header">
                <span class="dm-title">${getText('shop_core_title', '코어 도형')}</span>
                <span class="dm-coins">${getText('coin_balance', '{coins}코인').replace('{coins}', String(coins))}</span>
            </div>
            ${this._shopMessage ? `<p class="shop-message">${this._shopMessage}</p>` : ''}
            <div class="shop-skin-grid">${cards}</div>
        `;

        body.querySelectorAll('[data-buy-skin]').forEach((button) => {
            button.addEventListener('click', () => {
                const result = this.callbacks.onBuyCoreSkin?.(
                    button.getAttribute('data-buy-skin')
                );
                this._shopMessage = result?.ok
                    ? getText('shop_purchased', '구매하고 장착했어요')
                    : getText('shop_insufficient', '코인이 부족해요');
                this._renderShopModalBody();
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
            });
        });
        body.querySelectorAll('[data-equip-skin]').forEach((button) => {
            button.addEventListener('click', () => {
                this.callbacks.onEquipCoreSkin?.(button.getAttribute('data-equip-skin'));
                this._shopMessage = '';
                this._renderShopModalBody();
            });
        });
    }

    updateDailyResetCountdown() {
        const countdown = getKstResetCountdown();
        const text = `${String(countdown.hours).padStart(2, '0')}:${String(countdown.minutes).padStart(2, '0')}:${String(countdown.seconds).padStart(2, '0')}`;
        const label = this.localization?.get('daily_reset_in') || '리셋까지';
        this.pixiScreen?.updateResetCountdown(`${label} ${text}`);

        const dateKey = getKstDateKey();
        if (dateKey !== this._dailyResetDateKey) {
            this._dailyResetDateKey = dateKey;
            dailyMissionService.isDailyFreeShieldAvailable();
            this.updateShieldStatus();
            this.updateDailyMissionsPanel();
            // 화면을 켜둔 상태에서 리셋을 맞아도 어제 랭킹 보상을 즉시 확인한다.
            this.claimDailyRankReward();
        }
    }

    _renderMissionModalBody() {
        const body = document.getElementById('daily-mission-modal-body');
        if (!body || !this.callbacks.getDailyMissions || !this.localization) return;

        const missions = this.callbacks.getDailyMissions() || [];
        const coins = this.callbacks.getCoinBalance ? this.callbacks.getCoinBalance() : 0;
        const boost = this.callbacks.getCoinBoostStatus ? this.callbacks.getCoinBoostStatus() : null;
        const getText = (key, fallback) => this.localization.get(key) || fallback;
        const coinMult = boost?.active ? 2 : 1;

        const rows = missions
            .map((mission) => {
                const label = getText(`mission_${mission.metric}`, mission.metric).replace(
                    '{target}',
                    String(mission.target)
                );
                const displayReward = mission.reward * coinMult;
                const showRewardTag = !mission.completed || mission.claimed;
                const rewardTag = showRewardTag
                    ? `<span class="dm-reward-tag">+${displayReward}C</span>`
                    : '';
                const state = mission.claimed
                    ? `<span class="dm-state">${getText('mission_done', '완료!')}</span>`
                    : mission.completed
                      ? `<button type="button" class="dm-claim-btn" data-claim-mission="${mission.id}">${getText('mission_claim', '보상받기')} +${displayReward}</button>`
                      : `<span class="dm-progress">${mission.progress}/${mission.target}</span>`;
                return `<div class="dm-row${mission.completed ? ' is-complete' : ''}"><span class="dm-label-group"><span class="dm-label">${label}</span>${rewardTag}</span>${state}</div>`;
            })
            .join('');

        const boostButton = boost
            ? `<button type="button" class="dm-bonus-btn dm-boost-btn${boost.active ? ' is-active' : ''}" data-coin-boost ${boost.active ? 'disabled' : ''}>${
                  boost.active
                      ? getText('coin_boost_active', '코인 2배 적용 중 ({time})').replace(
                            '{time}',
                            this._formatDurationHms(boost.remainingSeconds)
                        )
                      : getText('btn_coin_boost', '광고 24시간 코인 2배')
              }</button>`
            : '';

        body.innerHTML = `
            <div class="dm-header">
                <span class="dm-title">${getText('daily_missions_title', '오늘의 미션')}</span>
                <span class="dm-header-right">
                    ${boost?.active ? '<span class="dm-boost-pill">2X</span>' : ''}
                    <span class="dm-coins">${getText('coin_balance', '{coins}코인').replace('{coins}', String(coins))}</span>
                </span>
            </div>
            <div class="dm-list">${rows}</div>
            <div class="dm-actions">
                ${boostButton}
            </div>
        `;

        body.querySelectorAll('[data-claim-mission]').forEach((button) => {
            button.addEventListener('click', () => {
                this.callbacks.onClaimMission?.(button.getAttribute('data-claim-mission'));
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
            });
        });

        const boostBtn = /** @type {HTMLButtonElement | null} */ (body.querySelector('[data-coin-boost]'));
        if (boostBtn) {
            boostBtn.addEventListener('click', async () => {
                boostBtn.disabled = true;
                await this.callbacks.onCoinBoostAd?.();
                this.updateDailyMissionsPanel();
            });
        }
    }

    updateEnergyStatus() {
        const statusElement = /** @type {HTMLButtonElement | null} */ (this.qs('#energy-status'));
        const rechargeElement = this.qs('#energy-recharge');
        const feedbackElement = this.qs('#energy-feedback');
        const energyPanel = this.qs('#energy-panel');
        const getStatus = this.callbacks.getEnergyStatus;
        if (!getStatus || !this.localization) {
            return;
        }

        const status = getStatus();
        let rechargeText = '';
        if (status.energy < status.maxEnergy) {
            const minutes = Math.floor(status.secondsUntilRecharge / 60)
                .toString()
                .padStart(2, '0');
            const seconds = (status.secondsUntilRecharge % 60).toString().padStart(2, '0');
            rechargeText = this.localization
                .get('energy_recharge')
                .replace('{time}', `${minutes}:${seconds}`);
        }
        if (this.pixiScreen) {
            this.pixiScreen.updateEnergy({
                energy: status.energy,
                maxEnergy: status.maxEnergy,
                rechargeText
            });
            if (status.energy > 0) {
                this.pixiScreen.showFeedback('');
            }
        }
        if (!statusElement || !rechargeElement) return;
        statusElement.setAttribute('aria-label', this.localization
            .get('energy_accessibility')
            .replace('{energy}', status.energy)
            .replace('{max}', status.maxEnergy));
        statusElement.querySelectorAll('.energy-unit').forEach((unit, index) => {
            unit.classList.toggle('is-empty', index >= status.energy);
        });

        if (status.energy === status.maxEnergy) {
            rechargeElement.querySelector('span').textContent = '';
        } else {
            const minutes = Math.floor(status.secondsUntilRecharge / 60)
                .toString()
                .padStart(2, '0');
            const seconds = (status.secondsUntilRecharge % 60).toString().padStart(2, '0');
            rechargeElement.querySelector('span').textContent = this.localization
                .get('energy_recharge')
                .replace('{time}', `${minutes}:${seconds}`);
        }
        // 만충 시에도 행 높이를 유지 (visibility) — 아래 패널 레이아웃 점프 방지
        rechargeElement.classList.toggle('is-spaced', status.energy === status.maxEnergy);

        if (status.energy > 0) {
            feedbackElement?.classList.remove('is-visible');
            feedbackElement?.setAttribute('aria-hidden', 'true');
            energyPanel?.classList.remove('is-depleted');
            if (this._energyFeedbackTimeout !== null) {
                window.clearTimeout(this._energyFeedbackTimeout);
                this._energyFeedbackTimeout = null;
            }
        }
    }

    showEnergyRequiredFeedback() {
        this.updateEnergyStatus();
        if (this.pixiScreen) {
            this.pixiScreen.showFeedback(this.localization.get('energy_empty_message'));
            if (this._energyFeedbackTimeout !== null) {
                window.clearTimeout(this._energyFeedbackTimeout);
            }
            this._energyFeedbackTimeout = window.setTimeout(() => {
                this.pixiScreen?.showFeedback('');
                this._energyFeedbackTimeout = null;
            }, 4000);
            return;
        }
        const feedbackElement = this.qs('#energy-feedback');
        const energyPanel = this.qs('#energy-panel');
        const energyStatus = this.qs('#energy-status');
        const startButton = this.qs('#btn-start');
        if (!feedbackElement || !energyPanel) return;

        feedbackElement.textContent = this.localization.get('energy_empty_message');
        feedbackElement.classList.add('is-visible');
        feedbackElement.setAttribute('aria-hidden', 'false');
        energyPanel.classList.add('is-depleted');

        gsap.fromTo(
            energyPanel,
            { x: -7 },
            { x: 0, duration: 0.08, repeat: 5, yoyo: true, clearProps: 'x' }
        );
        if (energyStatus) {
            gsap.fromTo(
                energyStatus,
                { scale: 1 },
                { scale: 1.1, duration: 0.2, repeat: 3, yoyo: true, clearProps: 'scale' }
            );
        }
        if (startButton) {
            gsap.fromTo(
                startButton,
                { x: -4 },
                { x: 0, duration: 0.06, repeat: 5, yoyo: true, clearProps: 'x' }
            );
        }

        if (this._energyFeedbackTimeout !== null) {
            window.clearTimeout(this._energyFeedbackTimeout);
        }
        this._energyFeedbackTimeout = window.setTimeout(() => {
            feedbackElement.classList.remove('is-visible');
            feedbackElement.setAttribute('aria-hidden', 'true');
            energyPanel.classList.remove('is-depleted');
            this._energyFeedbackTimeout = null;
        }, 4000);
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

}

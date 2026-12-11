import BaseComponent from './BaseComponent.js';
import { gsap } from 'gsap';
import AnalyticsService from '../services/AnalyticsService.js';
import UIHelper from './utils/UIHelper.js';

import { UIUtils } from './utils/UIUtils.js';
import { AnalyticsEvents } from '../config/Constants.js';
import { hapticService } from '../services/HapticService.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import authService from '../services/AuthService.js';

/**
 * 시작 화면 클래스
 * 게임 시작 전 메인 메뉴 화면을 관리합니다.
 */
export default class StartScreen extends BaseComponent {
    constructor(elementId, callbacks, localization) {
        super(elementId);
        this.callbacks = callbacks; // { onStart, onGodMode, onLeaderboard }
        this.localization = localization;
        this._tooltipTimeouts = {};
        this._energyAdPending = false;
        this._energyFeedbackTimeout = null;

        // 제거됨: virtualCanvas, virtualCtx, playerRenderer - Pixi.js 마이그레이션

        this.animState = 'idle'; // 'idle' | 'exiting'
        this.exitStartTime = 0;
        this._energyRefreshInterval = null;

        // 아이템 관련 GSAP 애니메이션 저장소
        this._itemAnimations = {};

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
                if (this.callbacks.isShieldEquipped && this.callbacks.isShieldEquipped()) {
                    UIHelper.showToast(this.localization.get('shield_already_equipped'));
                    return;
                }
                btnShield.disabled = true;
                try {
                    const rewarded = await this.callbacks.onShieldAd?.();
                    if (rewarded) {
                        UIHelper.showToast(this.localization.get('shield_equipped_toast'));
                    }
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


    render() {
        if (!this.localization) return;
        this.updateTitle(this.localization);
        this.updateButtonStatus(this.localization);
    }

    show(animate = true, onComplete = null) {
        // 초대 링크로 들어온 경우 첫 로비 표시 시 보상 지급 (1회성)
        if (this.localization && this.callbacks.claimReferralReward) {
            const referralReward = this.callbacks.claimReferralReward();
            if (referralReward) {
                UIHelper.showToast(
                    (this.localization.get('invite_reward_toast') || '초대 보상 +{coins}코인 획득!').replace(
                        '{coins}',
                        String(referralReward.coins)
                    )
                );
            }
        }
        this.updateEnergyStatus();
        this.updateShieldStatus();
        this.updateDailyMissionsPanel();
        this.updateTournamentStatus();
        this.updateMyRank();
        if (this._energyRefreshInterval === null) {
            this._energyRefreshInterval = window.setInterval(
                () => this.updateEnergyStatus(),
                1000
            );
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

            // 2. LEFT: 타이틀, 에너지 패널, 시작 버튼
            const titleMain = this.qs('.flash-title-main');
            const energyPanel = this.qs('.energy-panel');
            const btnStart = this.qs('#btn-start');

            const leftElements = [titleMain, energyPanel, btnStart].filter((el) => el);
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

            // 3. RIGHT: NEXT 타이틀, 실드 부스터, 리더보드
            const nextTitle = this.qs('.next-title');
            const btnShield = this.qs('#btn-shield-booster');
            const btnLeaderboard = this.qs('#btn-leaderboard');
            const rightElements = [nextTitle, btnShield, btnLeaderboard].filter((el) => el);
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
        if (this._energyRefreshInterval !== null) {
            window.clearInterval(this._energyRefreshInterval);
            this._energyRefreshInterval = null;
        }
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

    updateMyRank() {
        const wrap = this.qs('#home-my-rank');
        if (!wrap) return;
        const rank = supabaseManager.getUserRankFromSnapshot(authService.getUserId());
        if (rank === null || !this.localization) {
            wrap.classList.add('hidden');
            return;
        }
        wrap.textContent = this.localization
            .get('my_rank_value')
            .replace('{rank}', rank.toLocaleString());
        wrap.classList.remove('hidden');
    }

    updateTitle(localization) {
        const h1 = this.qs('h1');
        if (!h1 || !localization) return;

        const titleText = localization.get('main_title');

        const isEn = localization.lang === 'en';
        const lines = titleText.split('\n');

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
        this.updateTournamentStatus();
    }

    updateTournamentStatus() {
        const bestEl = this.qs('[data-tournament-best]');
        if (!bestEl || !this.callbacks.getTournamentStatus || !this.localization) return;
        const status = this.callbacks.getTournamentStatus();
        if (!status) return;
        bestEl.textContent = this._tournamentButtonLabel(status);
    }

    _tournamentButtonLabel(status) {
        const themeLabel = this.localization.get(status.theme.nameKey) || status.theme.id;
        const bestText = (this.localization.get('tournament_best') || '이번 주 최고 {score}점').replace(
            '{score}',
            String(status.bestScore ?? 0)
        );
        return `${this.localization.get('btn_tournament') || '주간 토너먼트'} · ${themeLabel} · ${bestText}`;
    }

    updateShieldStatus() {
        const btnShield = this.qs('#btn-shield-booster');
        if (!btnShield || !this.localization) return;

        const isEquipped = this.callbacks.isShieldEquipped ? this.callbacks.isShieldEquipped() : false;
        const tagSpan = btnShield.querySelector('.shield-badge-tag');

        if (isEquipped) {
            btnShield.classList.add('is-equipped');
            btnShield.setAttribute('aria-label', this.localization.get('shield_equipped') || '실드 장착됨');
            if (tagSpan) {
                tagSpan.textContent = 'ON';
            }
        } else {
            btnShield.classList.remove('is-equipped');
            btnShield.setAttribute('aria-label', this.localization.get('btn_shield_equip') || '실드 장착 (광고)');
            if (tagSpan) {
                // 충전권 보유 > 코인 구매 가능 > 광고 순으로 표시
                const chargeStatus = this.callbacks.getShieldChargeStatus
                    ? this.callbacks.getShieldChargeStatus()
                    : null;
                const coins = this.callbacks.getCoinBalance ? this.callbacks.getCoinBalance() : 0;
                const shieldCoinCost = this.callbacks.getShieldCoinCost
                    ? this.callbacks.getShieldCoinCost()
                    : 100;
                if (chargeStatus && chargeStatus.charges > 0) {
                    tagSpan.textContent = `x${chargeStatus.charges}`;
                    btnShield.classList.add('is-coin-affordable');
                } else {
                    tagSpan.textContent = coins >= shieldCoinCost ? `${shieldCoinCost}C` : 'AD';
                    btnShield.classList.toggle('is-coin-affordable', coins >= shieldCoinCost);
                }
            }
        }
    }

    updateDailyMissionsPanel() {
        const panel = this.qs('#daily-mission-panel');
        if (!panel || !this.callbacks.getDailyMissions || !this.localization) return;

        const missions = this.callbacks.getDailyMissions() || [];
        const coins = this.callbacks.getCoinBalance ? this.callbacks.getCoinBalance() : 0;
        const bonus = this.callbacks.getBonusAdStatus ? this.callbacks.getBonusAdStatus() : null;
        const getText = (key, fallback) => this.localization.get(key) || fallback;

        const rows = missions
            .map((mission) => {
                const label = getText(`mission_${mission.metric}`, mission.metric).replace(
                    '{target}',
                    String(mission.target)
                );
                const state = mission.claimed
                    ? `<span class="dm-state">${getText('mission_done', '완료!')}</span>`
                    : mission.completed
                      ? `<span class="dm-claim-group"><button type="button" class="dm-claim-btn" data-claim-mission="${mission.id}">${getText('mission_claim', '보상받기')} +${mission.reward}</button><button type="button" class="dm-double-btn" data-double-mission="${mission.id}">${getText('btn_mission_double', '2배 (광고)')}</button></span>`
                      : `<span class="dm-progress">${mission.progress}/${mission.target}</span>`;
                return `<div class="dm-row${mission.completed ? ' is-complete' : ''}"><span class="dm-label">${label}</span>${state}</div>`;
            })
            .join('');

        const bonusButton = bonus
            ? `<button type="button" class="dm-bonus-btn" data-bonus-coins ${bonus.claimsRemaining <= 0 ? 'disabled' : ''}>${getText('btn_bonus_coins', '광고 코인').replace('{reward}', String(bonus.reward)).replace('{remaining}', String(bonus.claimsRemaining)).replace('{max}', String(bonus.maxClaims))}</button>`
            : '';

        const chargeStatus = this.callbacks.getShieldChargeStatus ? this.callbacks.getShieldChargeStatus() : null;
        const shieldChargeButton = chargeStatus
            ? `<button type="button" class="dm-bonus-btn dm-shield-charge-btn" data-shield-charge ${chargeStatus.isFull ? 'disabled' : ''}>${getText('btn_shield_charge', '광고 실드 충전권').replace('{charges}', String(chargeStatus.charges)).replace('{max}', String(chargeStatus.maxCharges))}</button>`
            : '';

        const tournamentButton = this.callbacks.getTournamentStatus
            ? `<button type="button" class="dm-bonus-btn dm-tournament-btn" data-tournament-start><span data-tournament-best>${this._tournamentButtonLabel(this.callbacks.getTournamentStatus())}</span></button>`
            : '';

        const season = this.callbacks.getSeasonStatus ? this.callbacks.getSeasonStatus() : null;
        const seasonRow = season
            ? `<div class="dm-season">
                <span class="dm-season-label">🌟 ${getText('season_title', '시즌 패스')} S${season.seasonNumber} · Lv${season.level}/${season.maxLevel}</span>
                <span class="dm-season-bar"><span class="dm-season-fill" style="width:${Math.round(season.progressPct)}%"></span></span>
                ${
                    season.claimableLevel !== null
                        ? `<button type="button" class="dm-season-claim-btn" data-claim-season>${getText('season_claim', '보상받기')} Lv${season.claimableLevel}</button>`
                        : `<span class="dm-season-xp">${season.xp}${season.nextLevelXp !== null ? `/${season.nextLevelXp}` : ''} XP</span>`
                }
            </div>`
            : '';

        const inviteButton = this.callbacks.getInviteUrl
            ? `<button type="button" class="dm-bonus-btn dm-invite-btn" data-invite>${getText('btn_invite', '초대 +{reward}코인').replace('{reward}', String(this.callbacks.getReferralRewardCoins ? this.callbacks.getReferralRewardCoins() : 100))}</button>`
            : '';
        const bonusRow =
            bonusButton || inviteButton ? `<div class="dm-bonus-row">${bonusButton}${inviteButton}</div>` : '';

        panel.innerHTML = `
            <div class="dm-header">
                <span class="dm-title">${getText('daily_missions_title', '오늘의 미션')}</span>
                <span class="dm-coins">${getText('coin_balance', '{coins}코인').replace('{coins}', String(coins))}</span>
            </div>
            ${seasonRow}
            ${rows}
            ${bonusRow}
            ${shieldChargeButton}
            ${tournamentButton}
        `;

        panel.querySelectorAll('[data-claim-mission]').forEach((button) => {
            button.addEventListener('click', () => {
                const amount = this.callbacks.onClaimMission?.(button.getAttribute('data-claim-mission'));
                if (amount > 0) {
                    UIHelper.showToast(
                        getText('mission_claim_toast', '+{reward}코인 획득!').replace(
                            '{reward}',
                            String(amount)
                        )
                    );
                }
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
            });
        });

        const bonusBtn = /** @type {HTMLButtonElement | null} */ (panel.querySelector('[data-bonus-coins]'));
        if (bonusBtn) {
            bonusBtn.addEventListener('click', async () => {
                bonusBtn.disabled = true;
                const amount = await this.callbacks.onBonusCoinsAd?.();
                if (amount > 0) {
                    UIHelper.showToast(
                        getText('mission_claim_toast', '+{reward}코인 획득!').replace(
                            '{reward}',
                            String(amount)
                        )
                    );
                }
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
            });
        }

        panel.querySelectorAll('[data-double-mission]').forEach((button) => {
            button.addEventListener('click', async () => {
                const amount = await this.callbacks.onDoubleClaimMission?.(
                    button.getAttribute('data-double-mission')
                );
                if (amount > 0) {
                    UIHelper.showToast(
                        getText('mission_claim_toast', '+{reward}코인 획득!').replace(
                            '{reward}',
                            String(amount)
                        )
                    );
                }
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
            });
        });

        const tournamentBtn = /** @type {HTMLButtonElement | null} */ (
            panel.querySelector('[data-tournament-start]')
        );
        if (tournamentBtn) {
            tournamentBtn.addEventListener('click', async () => {
                if (this.animState === 'exiting') return;
                if (this.callbacks.onClick) this.callbacks.onClick();

                if (this.callbacks.canStart && !this.callbacks.canStart()) {
                    this.showEnergyRequiredFeedback();
                    if (this.callbacks.onEnergyAdAndStart) {
                        await this.callbacks.onEnergyAdAndStart();
                    }
                    return;
                }

                if (this.callbacks.isShieldEquipped && this.callbacks.isShieldEquipped()) {
                    UIHelper.showToast(this.localization.get('tournament_shield_notice'));
                }

                await this.playExitAnimations();
                if (this.callbacks.onTournamentStart) this.callbacks.onTournamentStart();
            });
        }

        const seasonClaimBtn = /** @type {HTMLButtonElement | null} */ (panel.querySelector('[data-claim-season]'));
        if (seasonClaimBtn) {
            seasonClaimBtn.addEventListener('click', () => {
                const reward = this.callbacks.onClaimSeasonReward?.();
                if (reward) {
                    UIHelper.showToast(
                        reward.coins > 0
                            ? getText('mission_claim_toast', '+{reward}코인 획득!').replace('{reward}', String(reward.coins))
                            : getText('shield_charge_toast', '실드 충전권 +1 획득!')
                    );
                }
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
            });
        }

        const inviteBtn = /** @type {HTMLButtonElement | null} */ (panel.querySelector('[data-invite]'));
        if (inviteBtn) {
            inviteBtn.addEventListener('click', async () => {
                const url = this.callbacks.getInviteUrl?.() ?? '';
                try {
                    await navigator.clipboard.writeText(url);
                    UIHelper.showToast(getText('invite_copied', '초대 링크가 복사됐습니다!'));
                } catch (e) {
                    UIHelper.showToast(url);
                }
            });
        }

        const shieldChargeBtn = /** @type {HTMLButtonElement | null} */ (
            panel.querySelector('[data-shield-charge]')
        );
        if (shieldChargeBtn) {
            shieldChargeBtn.addEventListener('click', async () => {
                shieldChargeBtn.disabled = true;
                const granted = await this.callbacks.onShieldChargeAd?.();
                UIHelper.showToast(
                    granted
                        ? getText('shield_charge_toast', '실드 충전권 +1 획득!')
                        : getText('shield_charge_full_toast', '실드 충전권이 가득 찼습니다.')
                );
                this.updateDailyMissionsPanel();
                this.updateShieldStatus();
            });
        }
    }

    updateEnergyStatus() {
        const statusElement = /** @type {HTMLButtonElement | null} */ (this.qs('#energy-status'));
        const rechargeElement = this.qs('#energy-recharge');
        const feedbackElement = this.qs('#energy-feedback');
        const energyPanel = this.qs('#energy-panel');
        const getStatus = this.callbacks.getEnergyStatus;
        if (!statusElement || !rechargeElement || !getStatus || !this.localization) {
            return;
        }

        const status = getStatus();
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
        rechargeElement.classList.toggle('hidden', status.energy === status.maxEnergy);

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

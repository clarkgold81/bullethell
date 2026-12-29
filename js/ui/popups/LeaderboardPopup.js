import BasePopup from './BasePopup.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { AnalyticsEvents } from '../../config/Constants.js';
import { localization } from '../../config/Localization.js';
import authService from '../../services/AuthService.js';
import { KineticScroll } from '../utils/KineticScroll.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { gsap } from 'gsap';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { persistenceService } from '../../services/PersistenceService.js';
import { countryFlag } from '../../utils/CountryUtil.js';
import { dailyMissionService } from '../../services/DailyMissionService.js';
import { CORE_SKINS, skinService } from '../../services/SkinService.js';
import { buildShipSvg, getShipParts } from '../../entities/CoreShape.js';

/**
 * 리더보드 팝업 클래스
 * 사용자의 순위와 상위 랭커들의 정보를 표시합니다.
 */
export default class LeaderboardPopup extends BasePopup {
    constructor(popupManager) {
        super('leaderboard-modal', popupManager);
        this.listContainer = this.qs('#log-list-container');
        this.myRankContainer = this.qs('#my-rank-container');
        this.btnClose = this.qs('#btn-leaderboard-close');
        this.btnTabDaily = this.qs('#lb-tab-daily');
        this.btnTabAll = this.qs('#lb-tab-all');
        this.rewardBanner = this.qs('#daily-rank-reward-banner');
        this.lbMode = 'daily'; // 'daily' | 'all'
        this.cacheByMode = { daily: null, all: null };
        this.lastFetchByMode = { daily: 0, all: 0 };

        this.logger.log('Constructed. Elements found:', {
            element: !!this.element,
            closeBtn: !!this.btnClose
        });

        this.game = null;
        this.onLoaded = null;

        this.cachedData = null;
        this.lastFetchTime = 0;

        this.FETCH_COOLDOWN = 5 * 60 * 1000;

        this.kineticScroll = null;
        if (this.listContainer) {
            this.kineticScroll = new KineticScroll(this.listContainer, {
                velocityMultiplier: 2.0,
                friction: 0.96
            });
        }

        this._animations = []; // GSAP 애니메이션 관리용

        this.mount();
    }

    onMount() {
        super.onMount();
        this.logger.log('onMount called');
        this.initEventListeners();
        if (this.kineticScroll) {
            this.kineticScroll.refresh();
        }
    }

    initEventListeners() {
        this.addUnsubscribe(
            eventBus.on(EVENTS.USER.NAME_CHANGED, (data) => {
                this.invalidateCache();
                this.updateCurrentUserName(data.name);
            })
        );
    }

    bindEvents() {
        super.bindEvents();

        if (this.btnClose) {
            this.addListener(this.btnClose, 'click', () => {
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.LEADERBOARD_CLOSE); // [Analytics] Close Leaderboard
                this.hide();
            });
        }

        this._bindTabs();
        this._updateTabs();
    }

    _bindTabs() {
        const bind = (btn, mode) => {
            if (!btn || btn.dataset.lbBound) return;
            btn.dataset.lbBound = 'true';
            this.addListener(btn, 'click', () => {
                this.playClickSound();
                this.setLbMode(mode);
            });
        };
        bind(this.btnTabDaily, 'daily');
        bind(this.btnTabAll, 'all');
    }

    setLbMode(mode) {
        if (mode === this.lbMode) {
            this._updateTabs();
            return;
        }
        this.lbMode = mode;
        this._lastRenderedMyEntryData = null;
        this._updateTabs();
        this.fetchLeaderboard(this.game);
    }

    _updateTabs() {
        const isDaily = this.lbMode === 'daily';
        this.btnTabDaily?.classList.toggle('active', isDaily);
        this.btnTabAll?.classList.toggle('active', !isDaily);
        if (this.btnTabDaily) {
            this.btnTabDaily.textContent = localization
                ? localization.get('lb_tab_daily') || '일간'
                : '일간';
        }
        if (this.btnTabAll) {
            this.btnTabAll.textContent = localization
                ? localization.get('lb_tab_global') || '전체'
                : '전체';
        }
    }

    async _refreshDailyRankRewardBanner() {
        if (!this.rewardBanner) return;
        const userId = authService.getUserId();
        if (!userId) {
            this.rewardBanner.classList.add('hidden');
            this.rewardBanner.innerHTML = '';
            return;
        }
        const status = await supabaseManager.getDailyRankRewardStatus(userId);
        if (!status?.canClaim || !status?.coins) {
            this.rewardBanner.classList.add('hidden');
            this.rewardBanner.innerHTML = '';
            return;
        }
        const mult = dailyMissionService.isCoinBoostActive() ? 2 : 1;
        const displayCoins = status.coins * mult;
        const label = (localization?.get('daily_rank_reward_banner') || '어제 일간 랭킹 {rank}위 보상').replace(
            '{rank}',
            String(status.rank)
        );
        const btnText = (localization?.get('daily_rank_reward_claim') || '+{reward}코인 받기').replace(
            '{reward}',
            String(displayCoins)
        );
        this.rewardBanner.innerHTML = `
            <span class="daily-rank-reward-text">${label}</span>
            <button type="button" class="daily-rank-reward-btn">${btnText}</button>
        `;
        this.rewardBanner.classList.remove('hidden');

        const btn = /** @type {HTMLButtonElement | null} */ (
            this.rewardBanner.querySelector('.daily-rank-reward-btn')
        );
        if (btn) {
            btn.addEventListener('click', async () => {
                btn.disabled = true;
                this.playClickSound();
                const res = await supabaseManager.claimDailyRankReward(userId);
                if (res?.claimed && res.coins > 0) {
                    dailyMissionService.grantCoins(res.coins);
                    this.game?.screens?.start?.updateDailyMissionsPanel();
                    this.game?.screens?.start?.updateShieldStatus();
                }
                this.rewardBanner?.classList.add('hidden');
                if (this.rewardBanner) this.rewardBanner.innerHTML = '';
            });
        }
    }

    async fetchLeaderboard(game, forceRefresh = false) {
        if (!this.listContainer) return;
        this.game = game;
        // 직전 게임의 점수 제출이 끝나기 전에 열면 이전 순위가 보이므로 대기
        if (game?.scoreSyncPromise) await game.scoreSyncPromise;
        this.logAnalyticsEvent(AnalyticsEvents.LEADERBOARD_OPEN);
        supabaseManager.preloadRankSnapshot(forceRefresh).catch((error) => {
            console.warn('순위 스냅샷을 불러오지 못했습니다:', error);
        });

        this._refreshDailyRankRewardBanner().catch(() => {});

        const mode = this.lbMode;
        const now = Date.now();
        const cached = this.cacheByMode[mode];
        const canUseCache =
            !forceRefresh && cached && now - this.lastFetchByMode[mode] < this.FETCH_COOLDOWN;

        if (canUseCache) {
            // 하위 호환: 이름 변경 갱신 등이 참조하는 cachedData 유지
            this.cachedData = cached;
            this.render(cached.topEntries, cached.myEntry);
            if (this.onLoaded) this.onLoaded(true);
            return;
        }

        this.listContainer.innerHTML = `<div class="loading-text">${
            localization ? localization.get('loading_data') || 'Loading...' : 'Loading...'
        }</div>`;
        if (this.myRankContainer) this.myRankContainer.innerHTML = '';

        try {
            const userId = authService.getUserId();
            const topEntries = await supabaseManager.getLeaderboard(20, mode, userId);
            const myEntryInTop = topEntries.find((entry) => entry.isMe);

            const myName =
                persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME) ||
                supabaseManager.profile?.player_name ||
                'Player';

            let myEntry = myEntryInTop;
            if (!myEntry && userId) {
                const userEntry = await supabaseManager.getUserEntry(userId, mode);
                if (userEntry) {
                    myEntry = { ...userEntry, isMe: true };
                } else {
                    myEntry = /** @type {any} */ ({
                        id: userId,
                        rank: 0,
                        name: myName,
                        score: 0,
                        date: '-',
                        isMe: true,
                        country: supabaseManager.getCurrentCountryCode()
                    });
                }
            }

            if (myEntry && (!myEntry.name || myEntry.name === userId)) {
                myEntry.name = myName;
            }

            const data = { topEntries, myEntry };
            this.cacheByMode[mode] = data;
            this.lastFetchByMode[mode] = now;
            this.cachedData = data;
            this.lastFetchTime = now;

            // 조회 도중 탭을 바꿨으면 그 탭의 fetch가 렌더링을 담당한다
            if (mode !== this.lbMode) return;

            this.render(topEntries, myEntry);
            if (this.onLoaded) this.onLoaded(true);
        } catch (error) {
            console.error('리더보드 로딩 실패:', error);
            if (this.listContainer) {
                const errorMsg = localization
                    ? localization.get('error_load_failed') || 'Failed to load'
                    : 'Failed to load';
                this.listContainer.innerHTML = `<div class="error-text">${errorMsg}</div>`;
            }
            if (this.onLoaded) this.onLoaded(false);
        }
    }

    invalidateCache() {
        this.lastFetchTime = 0;
        this.cachedData = null;
        this.cacheByMode = { daily: null, all: null };
        this.lastFetchByMode = { daily: 0, all: 0 };
    }

    async show(game) {
        // [안전장치] 초기화 시점에 DOM이 없었다면 지금 다시 시도
        if (!this.element) {
            this.element = document.getElementById('leaderboard-modal');
            if (this.element) {
                this.logger.log('Element found eagerly in show(). Re-initializing references.');
                this.btnClose = this.qs('#btn-leaderboard-close');
                this.btnTabDaily = this.qs('#lb-tab-daily');
                this.btnTabAll = this.qs('#lb-tab-all');
                this.rewardBanner = this.qs('#daily-rank-reward-banner');
                this._bindTabs();
            } else {
                this.logger.error('Still cannot find #leaderboard-modal');
            }
        }

        console.log('[LeaderboardPopup] show called');
        this.game = game;
        // 내 장착 스킨을 서버 프로필과 맞춰 둔다 (다른 유저 화면의 비행기 표시용).
        supabaseManager.updateEquippedSkin(
            authService.getUserId(),
            skinService.getEquippedSkin().id
        );

        super.show();

        this.fetchLeaderboard(game);
    }

    hide() {
        this._animations.forEach((anim) => anim.kill());
        this._animations = [];

        super.hide();
    }

    render(entries, myEntry) {
        if (!this.listContainer || !entries || !Array.isArray(entries)) return;
        this._updateTabs();
        this.listContainer.innerHTML = '';

        if (entries.length === 0 && this.lbMode === 'country') {
            const empty = document.createElement('div');
            empty.className = 'log-empty-msg';
            empty.textContent = localization
                ? localization.get('lb_empty_country') || '랭커가 없습니다.'
                : '랭커가 없습니다.';
            this.listContainer.appendChild(empty);
        }

        entries.forEach((entry) => {
            const el = this.createItem(entry, false);
            this.listContainer.appendChild(el);
        });

        // 리스트 영역 애니메이션 적용
        this._startItemAnimations(this.listContainer);

        if (this.myRankContainer) {
            // 데이터가 있는 상황에서 이전 데이터와 동일한지 확인
            const currentDataStr = myEntry ? JSON.stringify(myEntry) : null;
            if (
                this._lastRenderedMyEntryData === currentDataStr &&
                this.myRankContainer.children.length > 0
            ) {
                // 데이터가 동일하면 DOM 업데이트는 하지 않지만, 애니메이션은 다시 걸어줍니다.
                // (팝업을 닫았다 다시 열면 hide()에서 애니메이션이 kill 되었기 때문)
                this._startItemAnimations(this.myRankContainer);
            } else {
                this.myRankContainer.innerHTML = '';
                if (myEntry) {
                    const myEl = this.createItem(myEntry, true);
                    this.myRankContainer.appendChild(myEl);
                    // 새로 그렸으므로 애니메이션 적용
                    this._startItemAnimations(this.myRankContainer);
                }
                this._lastRenderedMyEntryData = currentDataStr;
            }
        }

        if (this.kineticScroll) {
            this.kineticScroll.refresh();
        }

        // 전체 재시작 대신 범위별 호출로 변경됨
        // this._startItemAnimations();
    }

    _startItemAnimations(scope = this.element) {
        if (!scope) return;

        // 1. '.log-item.is-me' 하이라이트 애니메이션
        const isMeItems = scope.querySelectorAll('.log-item.is-me');
        isMeItems.forEach((item) => {
            gsap.killTweensOf(item); // 기존 애니메이션 중단 (중복 방지)
            const anim = gsap.fromTo(
                item,
                {
                    borderColor: 'rgba(0, 242, 255, 0.4)',
                    boxShadow: '0 0 5px rgba(0, 242, 255, 0.2)'
                },
                {
                    borderColor: 'rgba(0, 242, 255, 1)',
                    backgroundColor: 'rgba(0, 242, 255, 0.2)',
                    boxShadow:
                        '0 0 20px rgba(0, 242, 255, 0.6), inset 0 0 10px rgba(0, 242, 255, 0.3)',
                    duration: 0.75, // infinite alternate이므로 총 주기는 1.5초
                    repeat: -1,
                    yoyo: true,
                    ease: 'power1.inOut'
                }
            );
            this._animations.push(anim);
        });

    }

    getDailyRankCoinReward(rank) {
        if (!Number.isInteger(rank) || rank < 1 || rank > 10) return 0;
        let base = 20;
        if (rank === 1) base = 200;
        else if (rank === 2) base = 100;
        else if (rank === 3) base = 50;
        return dailyMissionService.isCoinBoostActive() ? base * 2 : base;
    }

    createItem(item, isMyRankContainer) {
        const el = document.createElement('div');
        el.className = 'log-item';
        if (item.isMe) el.classList.add('is-me');
        if (isMyRankContainer) el.classList.add('pinned');

        let rankClass = 'rank-normal';
        if (item.rank === 1) {
            rankClass = 'rank-gold';
            el.classList.add('gold-bg');
        } else if (item.rank === 2) {
            rankClass = 'rank-silver';
            el.classList.add('silver-bg');
        } else if (item.rank === 3) {
            rankClass = 'rank-bronze';
            el.classList.add('bronze-bg');
        }

        const rankDisplay = item.rank > 0 ? item.rank : '-';
        const rankHtml = `<span class="rank ${rankClass}">${rankDisplay}</span>`;
        let mainText = item.name;

        if (item.isMe) {
            const cachedName =
                persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME) ||
                supabaseManager.profile?.player_name;
            const currentUserId = authService.getUserId();
            if (!mainText || mainText === item.id || (currentUserId && mainText === currentUserId)) {
                mainText = cachedName || 'Player';
            }
        }
        if (!mainText || mainText === item.id) {
            mainText = 'Player';
        }

        let editBtnHtml = '';
        if (item.isMe && isMyRankContainer) {
            const editLabel = localization ? localization.get('btn_edit') : '수정';
            editBtnHtml = `<button class="btn-edit-name">${editLabel}</button>`;
        }

        const displayScore = item.score;
        const unitText = localization ? localization.get('points_suffix') : ' pt';

        const skin =
            CORE_SKINS.find((entry) => entry.id === (item.isMe ? skinService.getEquippedSkin().id : item.skin)) ||
            CORE_SKINS[0];
        const planeHtml = buildShipSvg(skin, 'log-plane', `lb-${item.rank}-${item.id}`);

        const dailyReward = this.lbMode === 'daily' ? this.getDailyRankCoinReward(item.rank) : 0;
        const rewardHtml =
            dailyReward > 0
                ? `<span class="lb-coin-reward">+${dailyReward}<span class="lb-coin-icon" aria-hidden="true"></span></span>`
                : '';

        el.innerHTML = `
            <div class="log-info">
                ${rankHtml}
                ${planeHtml}
                <span class="log-date">${mainText}</span>
                ${editBtnHtml}
            </div>
            <div class="log-score">
                ${rewardHtml}
                <span class="log-score-val">${displayScore}</span>
                <span class="log-unit">${unitText}</span>
            </div>
        `;

        el.addEventListener('click', () => {
            this.playClickSound();
            this.openUserProfile(item, mainText);
        });

        if (item.isMe && isMyRankContainer) {
            const editBtn = el.querySelector('.btn-edit-name');
            if (editBtn) {
                this.addListener(/** @type {any} */ (editBtn), 'click', async (e) => {
                    e.stopPropagation();
                    const nameEl = el.querySelector('.log-date');
                    const currentNameFromDom = nameEl ? nameEl.textContent : mainText;

                    this.playClickSound();

                    const newName =
                        await this.popupManager.handleNameChangeFlow(currentNameFromDom);
                    if (newName) {
                        this.updateCurrentUserName(newName);
                    }
                });
            }
        }

        return el;
    }

    _escapeHtml(text) {
        return String(text ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    _countryName(code) {
        if (!code) return '';
        try {
            const lang = localization?.lang === 'en' ? 'en' : 'ko';
            return new Intl.DisplayNames([lang], { type: 'region' }).of(code) || code;
        } catch (error) {
            return code;
        }
    }

    /** 유저를 누르면 뜨는 프로필 팝업: 가운데 장착 비행기, 이름·나라·점수·등수 */
    async openUserProfile(item, displayName) {
        const getText = (key, fallback) => localization?.get(key) || fallback;
        const isEn = localization?.lang === 'en';
        let overlay = document.getElementById('user-profile-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'user-profile-overlay';
            overlay.className = 'user-profile-overlay hidden';
            document.body.appendChild(overlay);
        }
        const renderProfile = (detail) => {
            const skin =
                CORE_SKINS.find((entry) => entry.id === detail.skin) || CORE_SKINS[0];
            const flag = detail.country ? countryFlag(detail.country) : '';
            const countryText = [flag, this._countryName(detail.country)]
                .filter(Boolean)
                .join(' ');
            const rankText = (rank) =>
                rank > 0 ? `${rank}${getText('profile_rank_suffix', '위')}` : '-';
            overlay.innerHTML = `
                <div class="user-profile-card" role="dialog" aria-modal="true">
                    <button type="button" class="user-profile-close" aria-label="close">×</button>
                    <div class="user-profile-name">${this._escapeHtml(detail.name)}</div>
                    ${countryText ? `<div class="user-profile-country">${this._escapeHtml(countryText)}</div>` : ''}
                    <div class="user-profile-plane"><canvas class="user-profile-plane-canvas" width="440" height="440"></canvas></div>
                    <div class="user-profile-skin">${isEn ? skin.nameEn : skin.nameKo}</div>
                    <div class="user-profile-stats">
                        <div class="user-profile-stat">
                            <span class="user-profile-stat-label">${getText('profile_today_best', '오늘 최고 점수')}</span>
                            <span class="user-profile-stat-value">${detail.todayBest}</span>
                        </div>
                        <div class="user-profile-stat">
                            <span class="user-profile-stat-label">${getText('profile_today_rank', '오늘 등수')}</span>
                            <span class="user-profile-stat-value">${rankText(detail.todayRank)}</span>
                        </div>
                        <div class="user-profile-stat">
                            <span class="user-profile-stat-label">${getText('profile_all_best', '전체 최고 점수')}</span>
                            <span class="user-profile-stat-value">${detail.allBest}</span>
                        </div>
                        <div class="user-profile-stat">
                            <span class="user-profile-stat-label">${getText('profile_all_rank', '전체 등수')}</span>
                            <span class="user-profile-stat-value">${rankText(detail.allRank)}</span>
                        </div>
                    </div>
                </div>`;
            overlay.classList.remove('hidden');
            this._startProfilePlaneAnimation(
                overlay.querySelector('.user-profile-plane-canvas'),
                skin,
                overlay
            );
            overlay.querySelector('.user-profile-close')?.addEventListener('click', () => {
                overlay.classList.add('hidden');
            });
            overlay.onclick = (event) => {
                if (event.target === overlay) overlay.classList.add('hidden');
            };
        };
        // 먼저 아는 정보로 띄우고, 상세 조회가 끝나면 갱신한다.
        renderProfile({
            name: displayName || item.name || 'Player',
            country: item.country,
            skin: item.isMe ? skinService.getEquippedSkin().id : item.skin,
            todayBest: this.lbMode === 'daily' ? item.score : 0,
            todayRank: this.lbMode === 'daily' ? item.rank : 0,
            allBest: this.lbMode === 'all' ? item.score : 0,
            allRank: this.lbMode === 'all' ? item.rank : 0
        });
        const detail = await supabaseManager.getUserProfileDetail(item.id);
        if (detail && !overlay.classList.contains('hidden')) {
            if (item.isMe) {
                detail.name = displayName || detail.name;
                detail.skin = skinService.getEquippedSkin().id;
            }
            renderProfile(detail);
        }
    }

    /**
     * 프로필 비행기 애니메이션: 3초마다 방향을 바꾸고,
     * 꼬리에서 배기 입자가 생성 시점 속도로 흘러가다 사라진다.
     */
    _startProfilePlaneAnimation(canvas, skin, overlay) {
        if (this._profileAnimFrame) cancelAnimationFrame(this._profileAnimFrame);
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const W = canvas.width;
        const H = canvas.height;
        const cx = W / 2;
        const cy = H / 2;
        const radius = 104;
        const parts = getShipParts(skin.shape, radius);
        let rotation = 0;
        let targetRotation = 0;
        let lastTurnAt = performance.now();
        let particles = [];

        const trace = (points) => {
            ctx.beginPath();
            for (let i = 0; i < points.length; i += 2) {
                if (i === 0) ctx.moveTo(points[i], points[i + 1]);
                else ctx.lineTo(points[i], points[i + 1]);
            }
            ctx.closePath();
        };

        const frame = (now) => {
            if (overlay.classList.contains('hidden') || !canvas.isConnected) {
                this._profileAnimFrame = null;
                return;
            }
            // 3초마다 새 방향으로
            if (now - lastTurnAt >= 3000) {
                lastTurnAt = now;
                targetRotation = Math.random() * Math.PI * 2;
            }
            let diff = targetRotation - rotation;
            diff = Math.atan2(Math.sin(diff), Math.cos(diff));
            rotation += diff * 0.045;

            const cos = Math.cos(rotation);
            const sin = Math.sin(rotation);
            // 꼬리 노즐에서 입자 생성 (월드 좌표·속도 고정)
            const emit = ([2, 3, 4, 5][skin.tier] ?? 3);
            for (let i = 0; i < emit; i++) {
                const localX = (Math.random() - 0.5) * radius * 0.22;
                const localY = radius * 0.92 + Math.random() * 6;
                const localVx = (Math.random() - 0.5) * 1.4;
                const localVy = 3.2 + Math.random() * 2.4;
                particles.push({
                    x: cx + localX * cos - localY * sin,
                    y: cy + localX * sin + localY * cos,
                    vx: localVx * cos - localVy * sin,
                    vy: localVx * sin + localVy * cos,
                    life: 1,
                    decay: 0.016 + Math.random() * 0.02,
                    r: 4 + Math.random() * 5
                });
            }
            if (particles.length > 220) particles.splice(0, particles.length - 220);

            ctx.clearRect(0, 0, W, H);
            // 배경 원
            ctx.beginPath();
            ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2);
            ctx.fillStyle = skin.accent;
            ctx.globalAlpha = 0.16;
            ctx.fill();
            ctx.globalAlpha = 1;

            // 배기 입자 (비행기보다 먼저)
            particles = particles.filter((p) => {
                p.x += p.vx;
                p.y += p.vy;
                p.vx *= 0.97;
                p.vy *= 0.97;
                p.life -= p.decay;
                if (p.life <= 0) return false;
                ctx.globalAlpha = 0.8 * p.life;
                ctx.fillStyle = p.life > 0.75 ? '#ffffff' : p.life > 0.4 ? skin.color : skin.accent;
                ctx.beginPath();
                ctx.arc(p.x, p.y, Math.max(0.8, p.r * p.life), 0, Math.PI * 2);
                ctx.fill();
                return true;
            });
            ctx.globalAlpha = 1;

            // 비행기 본체
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(rotation);
            const flicker = 0.75 + Math.sin(now / 1000 * 32) * 0.25;
            const flameLength = radius * 0.55 * flicker;
            const baseY = radius * 0.92;
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = skin.accent;
            trace([-radius * 0.16, baseY, radius * 0.16, baseY, 0, baseY + flameLength]);
            ctx.fill();
            ctx.globalAlpha = 0.9;
            ctx.fillStyle = skin.color;
            trace([-radius * 0.09, baseY, radius * 0.09, baseY, 0, baseY + flameLength * 0.62]);
            ctx.fill();
            ctx.globalAlpha = 1;
            for (const part of [...parts.canards, ...parts.wings, ...parts.tails]) {
                trace(part);
                ctx.fillStyle = skin.accent;
                ctx.fill();
                ctx.strokeStyle = 'rgba(255,255,255,0.6)';
                ctx.lineWidth = 2;
                ctx.stroke();
            }
            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
            ctx.lineWidth = 3;
            for (const stripe of parts.stripes) {
                ctx.beginPath();
                ctx.moveTo(stripe[0], stripe[1]);
                ctx.lineTo(stripe[2], stripe[3]);
                ctx.stroke();
            }
            const gradient = ctx.createLinearGradient(0, -radius, 0, radius);
            gradient.addColorStop(0, '#ffffff');
            gradient.addColorStop(0.45, skin.color);
            gradient.addColorStop(1, skin.accent);
            trace(parts.fuselage);
            ctx.fillStyle = gradient;
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, -radius * 0.05);
            ctx.lineTo(0, radius * 0.8);
            ctx.strokeStyle = skin.accent;
            ctx.globalAlpha = 0.7;
            ctx.stroke();
            ctx.restore();

            this._profileAnimFrame = requestAnimationFrame(frame);
        };
        this._profileAnimFrame = requestAnimationFrame(frame);
    }

    updateCurrentUserName(newName) {
        const userId = authService.getUserId();
        if (!userId) return;

        const cachesToUpdate = [this.cachedData].filter(Boolean);
        cachesToUpdate.forEach(cache => {
            const targetId = String(userId || '').toLowerCase();
            if (cache.myEntry) cache.myEntry.name = newName;
            cache.topEntries.forEach((entry) => {
                const entryId = String(entry.id || '').toLowerCase();
                if (entryId === targetId || entry.isMe) {
                    entry.name = newName;
                }
            });
        });

        if (this.myRankContainer) {
            const myNameEl = this.myRankContainer.querySelector('.log-date');
            if (myNameEl) {
                myNameEl.textContent = newName;
            }
        }

        if (this.listContainer) {
            const myItems = this.listContainer.querySelectorAll('.log-item.is-me .log-date');
            myItems.forEach((el) => {
                el.textContent = newName;
            });
        }
    }
}

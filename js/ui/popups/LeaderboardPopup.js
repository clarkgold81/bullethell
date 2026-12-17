import BasePopup from './BasePopup.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { AnalyticsEvents } from '../../config/Constants.js';
import { localization } from '../../config/Localization.js';
import { soundService } from '../../services/SoundService.js';
import authService from '../../services/AuthService.js';
import { KineticScroll } from '../utils/KineticScroll.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { gsap } from 'gsap';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { persistenceService } from '../../services/PersistenceService.js';
import { countryFlag } from '../../utils/CountryUtil.js';
import { dailyMissionService } from '../../services/DailyMissionService.js';
import UIHelper from '../utils/UIHelper.js';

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
                    const granted = dailyMissionService.grantCoins(res.coins);
                    UIHelper.showToast(
                        (
                            localization?.get('daily_rank_reward_claimed') ||
                            '어제 일간 랭킹 보상 수령 완료 (+{reward}코인)'
                        ).replace('{reward}', String(granted))
                    );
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
        let base = 100;
        if (rank === 1) base = 300;
        else if (rank === 2) base = 200;
        else if (rank === 3) base = 150;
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

        const flag = item.country ? countryFlag(item.country) : '';
        const flagHtml = flag ? `<span class="log-flag">${flag}</span>` : '';

        const dailyReward = this.lbMode === 'daily' ? this.getDailyRankCoinReward(item.rank) : 0;
        const rewardHtml =
            dailyReward > 0 ? `<span class="lb-coin-reward">+${dailyReward}C</span>` : '';

        el.innerHTML = `
            <div class="log-info">
                ${rankHtml}
                ${flagHtml}
                <span class="log-date">${mainText}</span>
                ${editBtnHtml}
            </div>
            <div class="log-score">
                ${rewardHtml}
                <span class="log-score-val">${displayScore}</span>
                <span class="log-unit">${unitText}</span>
            </div>
        `;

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

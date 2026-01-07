import BaseComponent from '../BaseComponent.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { tossManager } from '../../integrations/toss/TossManager.js';
import CONFIG from '../../config/Config.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { localization } from '../../config/Localization.js';
import { soundManager } from '../../services/SoundManager.js';
import authManager from '../../services/AuthManager.js';
import { KineticScroll } from '../../utils/KineticScroll.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { gsap } from 'gsap';

/**
 * 리더보드 팝업 클래스
 * 사용자의 순위와 상위 랭커들의 정보를 표시합니다.
 */
export default class LeaderboardPopup extends BaseComponent {
    constructor(popupManager) {
        super('leaderboard-modal');
        this.popupManager = popupManager;
        this.listContainer = this.qs('#log-list-container');
        this.myRankContainer = this.qs('#my-rank-container');
        this.btnClose = this.qs('#btn-leaderboard-close');
        this.btnTabDaily = this.qs('#tab-daily');
        this.btnTabAll = this.qs('#tab-all');
        this.timerEl = this.qs('#leaderboard-timer'); // 타이머 엘리먼트

        console.log('[LeaderboardPopup] Constructed. Elements found:', {
            timerEl: !!this.timerEl,
            element: !!this.element,
            closeBtn: !!this.btnClose
        });

        this.game = null;
        this.currentTab = 'daily';
        this.onLoaded = null;
        this.timerInterval = null; // 타이머 인터벌 ID

        this.cachedDailyData = null;
        this.cachedWeeklyData = null;
        this.cachedAllData = null;

        this.lastDailyFetchTime = 0;
        this.lastWeeklyFetchTime = 0;
        this.lastAllFetchTime = 0;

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
        console.log('[LeaderboardPopup] onMount called');
        this.bindEvents();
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
        if (this.btnTabDaily) {
            this.addListener(this.btnTabDaily, 'click', () => this.switchTab('daily'));
        }
        if (this.btnTabAll) {
            this.addListener(this.btnTabAll, 'click', () => this.switchTab('all'));
        }

        if (this.btnClose) {
            this.addListener(this.btnClose, 'click', () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.LEADERBOARD_CLOSE); // [Analytics] Close Leaderboard
                this.hide();
            });
        }
    }

    async switchTab(tab) {
        if (this.currentTab === tab) return;
        if (soundManager) soundManager.playSFX(SoundKeys.CLICK);

        AnalyticsManager.logEvent(AnalyticsEvents.LEADERBOARD_TAB_SWITCH, { tab }); // [Analytics] Tab Switch
        this.currentTab = tab;

        if (this.btnTabDaily) this.btnTabDaily.classList.toggle('active', tab === 'daily');
        if (this.btnTabAll) this.btnTabAll.classList.toggle('active', tab === 'all');

        // 타이머는 탭 구분 없이 항상 유지

        await this.fetchLeaderboard(this.game);
    }

    startTimer() {
        console.log('[LeaderboardPopup] startTimer called. timerEl:', this.timerEl);
        this.stopTimer(); // 기존 타이머 제거
        if (!this.timerEl) {
            console.warn('[LeaderboardPopup] timerEl not found!');
            return;
        }

        this.timerEl.style.display = 'inline';
        const update = () => {
            const now = new Date();
            const tomorrow = new Date(now);
            tomorrow.setHours(24, 0, 0, 0); // 다음 자정
            const diff = tomorrow.getTime() - now.getTime();

            if (diff <= 0) {
                // 자정이 넘어가면 리프레시 필요
                this.timerEl.textContent = '00:00:00';
                this.stopTimer();
                return;
            }

            const h = Math.floor(diff / 3600000);
            const m = Math.floor((diff % 3600000) / 60000);
            const s = Math.floor((diff % 60000) / 1000);

            const hh = String(h).padStart(2, '0');
            const mm = String(m).padStart(2, '0');
            const ss = String(s).padStart(2, '0');

            this.timerEl.textContent = `(${hh}:${mm}:${ss})`;
        };

        update(); // 즉시 실행
        this.timerInterval = setInterval(update, 1000);
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
        // 탭 전환 시에도 타이머가 보여야 하므로 display: none 제거
        // if (this.timerEl) {
        //     this.timerEl.style.display = 'none';
        // }
    }

    async fetchLeaderboard(game, forceRefresh = false) {
        if (!this.listContainer) return;
        this.game = game;
        AnalyticsManager.logEvent(AnalyticsEvents.LEADERBOARD_OPEN);

        const now = Date.now();
        const mode = this.currentTab;

        let cachedData = null;
        let lastFetch = 0;

        if (mode === 'daily') {
            cachedData = this.cachedDailyData;
            lastFetch = this.lastDailyFetchTime;
        } else {
            cachedData = this.cachedAllData;
            lastFetch = this.lastAllFetchTime;
        }

        const canUseCache = !forceRefresh && cachedData && now - lastFetch < this.FETCH_COOLDOWN;

        if (canUseCache && cachedData) {
            this.render(cachedData.topEntries, cachedData.myEntry);
            if (this.onLoaded) this.onLoaded(true);
            return;
        }

        this.listContainer.innerHTML = `<div class="loading-text">${
            localization ? localization.get('loading_data') || 'Loading...' : 'Loading...'
        }</div>`;
        if (this.myRankContainer) this.myRankContainer.innerHTML = '';

        try {
            const userId = authManager.getUserId();
            const topEntries = await supabaseManager.getLeaderboard(20, mode, userId);
            const myEntryInTop = topEntries.find((entry) => entry.isMe);

            let myEntry = myEntryInTop;
            if (!myEntry && userId) {
                const userEntry = await supabaseManager.getUserEntry(userId, mode);
                if (userEntry) {
                    myEntry = { ...userEntry, isMe: true };
                } else {
                    const localBest = localStorage.getItem(STORAGE_KEYS.BEST_SCORE);
                    const localName =
                        localStorage.getItem(STORAGE_KEYS.USER_NAME) || userId || 'Unknown';

                    myEntry = {
                        id: userId,
                        rank: 0,
                        name: localName,
                        score: localBest ? parseInt(localBest) : 0,
                        date: '-',
                        isMe: true
                    };
                }
            }

            if (mode === 'daily') {
                this.cachedDailyData = { topEntries, myEntry };
                this.lastDailyFetchTime = now;
            } else {
                this.cachedAllData = { topEntries, myEntry };
                this.lastAllFetchTime = now;
            }

            this.render(topEntries, myEntry);
            if (this.onLoaded) this.onLoaded(true);
        } catch (error) {
            console.error(`리더보드(${mode}) 로딩 실패:`, error);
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
        this.lastDailyFetchTime = 0;
        this.lastAllFetchTime = 0;
        this.cachedDailyData = null;
        this.cachedAllData = null;
    }

    getWeeklyIdForLocal() {
        const now = new Date();
        const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
        return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }

    async show(game) {
        // [안전장치] 초기화 시점에 DOM이 없었다면 지금 다시 시도
        if (!this.element) {
            this.element = document.getElementById('leaderboard-modal');
            if (this.element) {
                console.log(
                    '[LeaderboardPopup] Element found eagerly in show(). Re-initializing references.'
                );
                this.timerEl = this.qs('#leaderboard-timer');
                this.btnClose = this.qs('#btn-leaderboard-close');
                this.btnTabDaily = this.qs('#tab-daily');
                this.btnTabAll = this.qs('#tab-all');
                // 필요한 경우 bindEvents는 super.show() -> mount() 내부에서 호출됨
            } else {
                console.error('[LeaderboardPopup] Still cannot find #leaderboard-modal');
            }
        }

        console.log('[LeaderboardPopup] show called');
        this.game = game;
        this.currentTab = 'daily';
        if (this.btnTabDaily) this.btnTabDaily.classList.add('active');
        if (this.btnTabAll) this.btnTabAll.classList.remove('active');

        super.show();

        console.log('[LeaderboardPopup] super.show() called. this.element:', this.element);

        if (this.element) {
            this.popupManager.showPopup(this.element);
        }

        // 항상 타이머 시작 (어떤 탭이든 타이머는 데일리 탭 버튼에 계속 떠있음)
        this.startTimer();

        this.fetchLeaderboard(game);
    }

    hide() {
        this.stopTimer(); // 타이머 정지
        this._animations.forEach((anim) => anim.kill());
        this._animations = [];

        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element);
        }
    }

    render(entries, myEntry) {
        if (!this.listContainer || !entries || !Array.isArray(entries)) return;
        this.listContainer.innerHTML = '';

        entries.forEach((entry) => {
            const el = this.createItem(entry, false);
            this.listContainer.appendChild(el);
        });

        if (this.myRankContainer) {
            this.myRankContainer.innerHTML = '';
            if (myEntry) {
                const myEl = this.createItem(myEntry, true);
                this.myRankContainer.appendChild(myEl);
            }
        }

        if (this.kineticScroll) {
            this.kineticScroll.refresh();
        }

        this._startItemAnimations();
    }

    _startItemAnimations() {
        // 기존 애니메이션 정리
        this._animations.forEach((anim) => anim.kill());
        this._animations = [];

        // 1. '.is-me' 하이라이트 애니메이션
        const isMeItems = this.qsa('.log-item.is-me');
        isMeItems.forEach((item) => {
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

        // 2. 보상 실드 아이콘 펄스 애니메이션
        const shieldIcons = this.qsa('.reward-shield-icon');
        shieldIcons.forEach((icon) => {
            const anim = gsap.fromTo(
                icon,
                {
                    scale: 1,
                    filter: 'drop-shadow(0 0 5px rgba(0, 242, 255, 0.6))'
                },
                {
                    scale: 1.15,
                    filter: 'drop-shadow(0 0 12px rgba(0, 242, 255, 1))',
                    duration: 0.75, // infinite alternate이므로 총 주기는 1.5초
                    repeat: -1,
                    yoyo: true,
                    ease: 'sine.inOut'
                }
            );
            this._animations.push(anim);
        });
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
        const mainText = item.name;

        let rewardHtml = '';
        if (this.currentTab === 'daily' && item.rank >= 1 && item.rank <= 3 && !isMyRankContainer) {
            const shieldCount = 4 - item.rank;
            let shields = '';
            for (let i = 0; i < shieldCount; i++) {
                shields += `<img src="assets/ui/shield.png" class="reward-shield-icon" alt="shield">`;
            }
            rewardHtml = `<div class="reward-shields-container">${shields}</div>`;
        }

        let editBtnHtml = '';
        if (item.isMe && isMyRankContainer) {
            const editLabel = localization ? localization.get('btn_edit') : '수정';
            editBtnHtml = `<button class="btn-edit-name">${editLabel}</button>`;
        }

        el.innerHTML = `
            <div class="log-info">
                ${rankHtml}
                ${rewardHtml}
                <span class="log-date">${mainText}</span>
                ${editBtnHtml}
            </div>
            <div class="log-score">
                <span class="log-score-val">${item.score}</span>
                <span class="log-unit">${
                    localization ? localization.get('points_suffix') : ' pt'
                }</span>
            </div>
        `;

        if (item.isMe && isMyRankContainer) {
            const editBtn = el.querySelector('.btn-edit-name');
            if (editBtn) {
                this.addListener(/** @type {any} */ (editBtn), 'click', async (e) => {
                    e.stopPropagation();
                    const nameEl = el.querySelector('.log-date');
                    const currentNameFromDom = nameEl ? nameEl.textContent : mainText;

                    if (soundManager) soundManager.playSFX(SoundKeys.CLICK);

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
        const userId = authManager.getUserId();
        if (!userId) return;

        [this.cachedDailyData, this.cachedWeeklyData, this.cachedAllData].forEach((cache) => {
            if (cache) {
                if (cache.myEntry) cache.myEntry.name = newName;
                cache.topEntries.forEach((entry) => {
                    if (entry.id === userId || entry.isMe) {
                        entry.name = newName;
                    }
                });
            }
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

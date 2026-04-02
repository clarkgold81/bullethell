import BasePopup from './BasePopup.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import CONFIG from '../../config/Config.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { localization } from '../../config/Localization.js';
import { soundService } from '../../services/SoundService.js';
import authService from '../../services/AuthService.js';
import { KineticScroll } from '../utils/KineticScroll.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { gsap } from 'gsap';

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
        this.btnTabMedals = this.qs('#tab-medals');
        this.btnTabDaily = this.qs('#tab-daily');
        this.timerEl = this.qs('#leaderboard-timer');

        this.logger.log('Constructed. Elements found:', {
            timerEl: !!this.timerEl,
            element: !!this.element,
            closeBtn: !!this.btnClose
        });

        this.game = null;
        this.currentTab = 'daily';
        this.onLoaded = null;
        this.timerInterval = null;

        this.cachedMedalsData = null;
        this.cachedDailyData = null;
        this.lastMedalsFetchTime = 0;
        this.lastDailyFetchTime = 0;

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

        if (this.btnTabDaily) {
            this.addListener(this.btnTabDaily, 'click', () => {
                return this.switchTab('daily');
            });
        }

        if (this.btnTabMedals) {
            this.addListener(this.btnTabMedals, 'click', () => {
                return this.switchTab('medals');
            });
        }

        if (this.btnClose) {
            this.addListener(this.btnClose, 'click', () => {
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.LEADERBOARD_CLOSE); // [Analytics] Close Leaderboard
                this.hide();
            });
        }
    }

    async switchTab(tab) {
        if (this.currentTab === tab) return;
        this.playClickSound();

        this.logAnalyticsEvent(AnalyticsEvents.LEADERBOARD_TAB_SWITCH, { tab }); // [Analytics] Tab Switch
        this.currentTab = tab;

        if (this.btnTabDaily) this.btnTabDaily.classList.toggle('active', tab === 'daily');
        if (this.btnTabMedals) this.btnTabMedals.classList.toggle('active', tab === 'medals');

        // 타이머는 탭 구분 없이 항상 유지

        await this.fetchLeaderboard(this.game);
    }

    startTimer() {
        if (!this.timerEl) return;

        this.stopTimer(); // 기존 타이머 제거
        this.timerEl.style.display = 'inline';
        const update = () => {
            const now = new Date();
            const kstOffsetMs = 9 * 60 * 60 * 1000;
            const currentKst = new Date(now.getTime() + kstOffsetMs);
            
            const y = currentKst.getUTCFullYear();
            const m = currentKst.getUTCMonth();
            const d = currentKst.getUTCDate();
            
            const tomorrow0000Kst = Date.UTC(y, m, d + 1, 0, 0, 0);
            const tomorrowMidnightEpoch = tomorrow0000Kst - kstOffsetMs;
            
            const diff = tomorrowMidnightEpoch - now.getTime();

            if (diff <= 0) {
                // 자정이 넘어가면 리프레시 필요
                this.timerEl.textContent = ' (00:00:00)';
                setTimeout(() => this.fetchLeaderboard(this.game, true), 1000);
                this.stopTimer();
                return;
            }

            const h = Math.floor(diff / 3600000);
            const m_rem = Math.floor((diff % 3600000) / 60000);
            const s = Math.floor((diff % 60000) / 1000);

            const hh = String(h).padStart(2, '0');
            const mm = String(m_rem).padStart(2, '0');
            const ss = String(s).padStart(2, '0');

            this.timerEl.textContent = ` (${hh}:${mm}:${ss})`;
        };

        update(); // 즉시 실행
        this.timerInterval = setInterval(update, 1000);
    }

    stopTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }
    }

    async fetchLeaderboard(game, forceRefresh = false) {
        if (!this.listContainer) return;
        this.game = game;
        this.logAnalyticsEvent(AnalyticsEvents.LEADERBOARD_OPEN);

        const now = Date.now();
        const mode = this.currentTab;

        let cachedData = null;
        let lastFetch = 0;

        if (mode === 'medals') {
            cachedData = this.cachedMedalsData;
            lastFetch = this.lastMedalsFetchTime;
        } else if (mode === 'daily') {
            cachedData = this.cachedDailyData;
            lastFetch = this.lastDailyFetchTime;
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
            const userId = authService.getUserId();
            const topEntries = await supabaseManager.getLeaderboard(20, mode, userId);
            const myEntryInTop = topEntries.find((entry) => entry.isMe);

            let myEntry = myEntryInTop;
            if (!myEntry && userId) {
                const userEntry = await supabaseManager.getUserEntry(userId, mode);
                if (userEntry) {
                    myEntry = { ...userEntry, isMe: true };
                } else {
                    // 서버에 데이터가 없으면 기본값 사용 (localStorage 캐시 제거)
                    myEntry = {
                        id: userId,
                        rank: 0,
                        name: userId,
                        score: 0,
                        date: '-',
                        isMe: true,
                        medals: { gold: 0, silver: 0, bronze: 0 }
                    };
                }
            }

            if (mode === 'medals') {
                this.cachedMedalsData = { topEntries, myEntry };
                this.lastMedalsFetchTime = now;
            } else if (mode === 'daily') {
                this.cachedDailyData = { topEntries, myEntry };
                this.lastDailyFetchTime = now;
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
        this.lastMedalsFetchTime = 0;
        this.cachedMedalsData = null;
        this.lastDailyFetchTime = 0;
        this.cachedDailyData = null;
    }

    async show(game) {
        // [안전장치] 초기화 시점에 DOM이 없었다면 지금 다시 시도
        if (!this.element) {
            this.element = document.getElementById('leaderboard-modal');
            if (this.element) {
                this.logger.log('Element found eagerly in show(). Re-initializing references.');
                this.timerEl = this.qs('#leaderboard-timer');
                this.btnClose = this.qs('#btn-leaderboard-close');
                this.btnTabDaily = this.qs('#tab-daily');
                this.btnTabMedals = this.qs('#tab-medals');
                // 필요한 경우 bindEvents는 super.show() -> mount() 내부에서 호출됨
            } else {
                this.logger.error('Still cannot find #leaderboard-modal');
            }
        }

        console.log('[LeaderboardPopup] show called');
        this.game = game;
        this.currentTab = 'daily';
        
        if (this.btnTabDaily) this.btnTabDaily.classList.add('active');
        if (this.btnTabMedals) this.btnTabMedals.classList.remove('active');

        if (this.timerEl) this.timerEl.style.display = 'inline';

        super.show();

        console.log('[LeaderboardPopup] super.show() called. this.element:', this.element);

        // 항상 타이머 시작 (어떤 탭이든 타이머는 데일리 탭 버튼에 계속 떠있음)
        this.startTimer();

        this.fetchLeaderboard(game);
    }

    hide() {
        this.stopTimer(); // 타이머 정지
        this._animations.forEach((anim) => anim.kill());
        this._animations = [];

        super.hide();
    }

    render(entries, myEntry) {
        if (!this.listContainer || !entries || !Array.isArray(entries)) return;
        this.listContainer.innerHTML = '';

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

        // 2. 보상 실드 아이콘 펄스 애니메이션
        const shieldIcons = scope.querySelectorAll('.reward-shield-icon');
        shieldIcons.forEach((icon) => {
            gsap.killTweensOf(icon);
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

        // Medals HTML for leaderboard item
        let medalsHtml = '';
        if (item.medals && (item.medals.gold || item.medals.silver || item.medals.bronze)) {
            medalsHtml = '<div class="name-medals">';
            if (item.medals.gold > 0)
                medalsHtml += `<span class="name-medal-unit">🥇<span class="name-medal-count">${item.medals.gold}</span></span>`;
            if (item.medals.silver > 0)
                medalsHtml += `<span class="name-medal-unit">🥈<span class="name-medal-count">${item.medals.silver}</span></span>`;
            if (item.medals.bronze > 0)
                medalsHtml += `<span class="name-medal-unit">🥉<span class="name-medal-count">${item.medals.bronze}</span></span>`;
            medalsHtml += '</div>';
        }

        let rewardHtml = '';
        if (item.rank >= 1 && item.rank <= 3 && !isMyRankContainer) {
            // [Refactor] 전역 랭킹에서는 보상 실드 아이콘 표시 제외 또는 별도 로직 적용
            // 일단은 시각적 복잡도를 줄이기 위해 제거하거나 주석 처리
            /*
            const shieldCount = 4 - item.rank;
            let shields = '';
            for (let i = 0; i < shieldCount; i++) {
                shields += `<img src="assets/ui/shield.png" class="reward-shield-icon" alt="shield">`;
            }
            rewardHtml = `<div class="reward-shields-container">${shields}</div>`;
            */
        }

        let editBtnHtml = '';
        if (item.isMe && isMyRankContainer) {
            const editLabel = localization ? localization.get('btn_edit') : '수정';
            editBtnHtml = `<button class="btn-edit-name">${editLabel}</button>`;
        }

        let displayScore = item.score;
        let unitText = localization ? localization.get('points_suffix') : ' pt';

        if (this.currentTab === 'medals' && item.medals) {
            const g = item.medals.gold || 0;
            const s = item.medals.silver || 0;
            const b = item.medals.bronze || 0;
            displayScore = g * 3 + s * 2 + b * 1;
            unitText = localization ? localization.get('medal_score_suffix') : ' medals';
        }

        el.innerHTML = `
            <div class="log-info">
                ${rankHtml}
                ${rewardHtml}
                <span class="log-date">${mainText}</span>
                ${medalsHtml}
                ${editBtnHtml}
            </div>
            <div class="log-score">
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

        const cachesToUpdate = [this.cachedDailyData, this.cachedMedalsData].filter(Boolean);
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

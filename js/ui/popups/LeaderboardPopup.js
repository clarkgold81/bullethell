import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { tossManager } from '../../integrations/toss/TossManager.js';
import CONFIG from '../../config/Config.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { localization } from '../../config/Localization.js';
import { soundManager } from '../../services/SoundManager.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';
import authManager from '../../services/AuthManager.js';
import { KineticScroll } from '../../utils/KineticScroll.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';

/**
 * 리더보드 팝업 클래스
 * 사용자의 순위와 상위 랭커들의 정보를 표시합니다.
 */
export default class LeaderboardPopup {
    constructor(popupManager) {
        this.popupManager = popupManager;
        this.modal = document.getElementById('leaderboard-modal');
        this.listContainer = document.getElementById('log-list-container');
        this.myRankContainer = document.getElementById('my-rank-container');
        this.btnClose = document.getElementById('btn-leaderboard-close');
        this.btnTabDaily = document.getElementById('tab-daily');
        this.btnTabAll = document.getElementById('tab-all');

        this.game = null;
        this.currentTab = 'daily';
        
        // 테스트용 로드 완료 콜백
        this.onLoaded = null;

        // 캐싱 관련 (각 모드별 데이터 캐싱)
        this.cachedDailyData = null;
        this.cachedWeeklyData = null;
        this.cachedAllData = null;

        this.lastDailyFetchTime = 0;
        this.lastWeeklyFetchTime = 0;
        this.lastAllFetchTime = 0;

        this.FETCH_COOLDOWN = 5 * 60 * 1000; // 5분 쿨다운

        // KineticScroll 초기화 (부드러운 스크롤)
        if (this.listContainer) {
            this.kineticScroll = new KineticScroll(this.listContainer, {
                velocityMultiplier: 2.0,
                friction: 0.96
            });
        }
        
        this._eventUnsubs = []; // 구독 해제 함수 보관

        this.bindTabEvents();
        this.initEventListeners();
    }

    /**
     * 이벤트 버스 리스너 초기화
     */
    initEventListeners() {
        // 이름 변경 시 캐시 무효화 및 UI 갱신
        this._eventUnsubs.push(
            eventBus.on(EVENTS.USER.NAME_CHANGED, (data) => {
                this.invalidateCache();
                // 만약 현재 열려있다면 즉시 내 이름 부분 업데이트 시도
                this.updateCurrentUserName(data.name);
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

    bindTabEvents() {
        if (this.btnTabDaily) this.btnTabDaily.onclick = () => this.switchTab('daily');
        if (this.btnTabAll) this.btnTabAll.onclick = () => this.switchTab('all');
    }

    async switchTab(tab) {
        if (this.currentTab === tab) return;
        if (soundManager) soundManager.playSFX('click');

        this.currentTab = tab;

        // UI 탭 상태 업데이트
        if (this.btnTabDaily) this.btnTabDaily.classList.toggle('active', tab === 'daily');
        if (this.btnTabAll) this.btnTabAll.classList.toggle('active', tab === 'all');

        await this.fetchLeaderboard(this.game);
    }

    /**
     * 리더보드 데이터 가져오기 (Top 20 + 내 랭킹)
     * @param {any} game
     * @param {boolean} forceRefresh 강제 갱신 여부
     */
    async fetchLeaderboard(game, forceRefresh = false) {
        if (!this.listContainer) return;
        this.game = game;
        AnalyticsManager.logLeaderboardOpen();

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

        const canUseCache = !forceRefresh && cachedData && (now - lastFetch < this.FETCH_COOLDOWN);

        // 캐시 사용 가능 시 즉시 렌더링
        if (canUseCache && cachedData) {
            this.render(cachedData.topEntries, cachedData.myEntry);
            if (this.onLoaded) this.onLoaded(true);
            return;
        }

        console.log(`리더보드(${mode}): 데이터 새로고침 시작`);

        // 로딩 텍스트 표시
        this.listContainer.innerHTML = `<div class="loading-text">${localization ? localization.get('loading_data') || 'Loading...' : 'Loading...'}</div>`;
        if (this.myRankContainer) this.myRankContainer.innerHTML = '';

        try {
            const userId = authManager.getUserId();

            // 1. 상위 20명 항목 가져오기
            const topEntries = await supabaseManager.getLeaderboard(20, mode, userId);

            // 내 항목 식별
            const myEntryInTop = topEntries.find(entry => entry.isMe);

            // 2. 내 랭크가 상위권에 없으면 개별 조회
            let myEntry = myEntryInTop;
            if (!myEntry && userId) {
                const userEntry = await supabaseManager.getUserEntry(userId, mode);
                if (userEntry) {
                    myEntry = {
                        ...userEntry,
                        isMe: true
                    };
                } else {
                    // 기록이 없는 경우 로컬 베스트 또는 기본값 설정
                    const localBest = localStorage.getItem(STORAGE_KEYS.BEST_SCORE);
                    const localName = localStorage.getItem(STORAGE_KEYS.USER_NAME) || userId || 'Unknown';

                    if (localBest) {
                        myEntry = {
                            id: userId,
                            rank: 0,
                            name: localName,
                            score: parseInt(localBest),
                            date: '-',
                            isMe: true
                        };
                    } else {
                        myEntry = {
                            id: userId,
                            rank: 0,
                            name: localName,
                            score: 0,
                            date: '-',
                            isMe: true
                        };
                    }
                }
            }

            // 캐시 업데이트
            if (mode === 'daily') {
                this.cachedDailyData = { topEntries, myEntry };
                this.lastDailyFetchTime = now;
            } else {
                this.cachedAllData = { topEntries, myEntry };
                this.lastAllFetchTime = now;
            }

            // 3. 렌더링 실행
            this.render(topEntries, myEntry);
            
            if (this.onLoaded) this.onLoaded(true);

        } catch (error) {
            console.error(`리더보드(${mode}) 로딩 실패:`, error);
            if (this.listContainer) {
                const errorMsg = localization ? localization.get('error_load_failed') || 'Failed to load' : 'Failed to load';
                this.listContainer.innerHTML = `<div class="error-text">${errorMsg}</div>`;
            }
            if (this.onLoaded) this.onLoaded(false);
        }
    }

    /**
     * 캐시 무효화 (이름 변경 등 데이터 변경 시 호출)
     */
    invalidateCache() {
        this.lastDailyFetchTime = 0;
        this.lastAllFetchTime = 0;
        this.cachedDailyData = null;
        this.cachedAllData = null;
    }

    // submitScore는 이제 GameFlowManager에서 직접 처리하므로 제거됨

    /**
     * 로컬 비교용 위클리 ID (서버 로직과 동일)
     */
    getWeeklyIdForLocal() {
        const now = new Date();
        const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
        const dayNum = d.getUTCDay() || 7;
        d.setUTCDate(d.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
        return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    }

    /**
     * 리더보드 팝업 표시
     */
    async show(game) {
        this.game = game;

        // 기본 탭 설정
        this.currentTab = 'daily';
        if (this.btnTabDaily) this.btnTabDaily.classList.add('active');
        if (this.btnTabAll) this.btnTabAll.classList.remove('active');

        // 팝업 창 즉시 노출
        if (this.modal) {
            this.popupManager.showPopup(this.modal);
        }

        // 데이터 비동기 로드
        this.fetchLeaderboard(game);

        if (this.btnClose) {
            this.btnClose.onclick = () => {
                if (soundManager) soundManager.playSFX('click');
                this.hide();
            };
        }
    }

    hide() {
        if (this.popupManager && this.modal) {
            this.popupManager.hidePopup(this.modal);
        }
    }

    /**
     * 리더보드 데이터 렌더링
     */
    render(entries, myEntry) {
        if (!this.listContainer) return;

        this.listContainer.innerHTML = '';

        // 상위 리스트 생성
        entries.forEach(entry => {
            const el = this.createItem(entry, false);
            this.listContainer.appendChild(el);
        });

        // 내 순위 요약창 생성
        if (this.myRankContainer) {
            this.myRankContainer.innerHTML = '';
            if (myEntry) {
                const myEl = this.createItem(myEntry, true);
                this.myRankContainer.appendChild(myEl);
            }
        }
    }

    /**
     * 리더보드 아이템 DOM 생성
     */
    createItem(item, isMyRankContainer) {
        const el = document.createElement('div');
        el.className = 'log-item';
        if (item.isMe) el.classList.add('is-me');
        if (isMyRankContainer) el.classList.add('pinned');

        // 순위에 따른 비주얼 설정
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

        // 일간 랭킹 상위권 보상 아이콘 표시
        let rewardHtml = '';
        if (this.currentTab === 'daily' && item.rank >= 1 && item.rank <= 3 && !isMyRankContainer) {
            const shieldCount = 4 - item.rank;
            let shields = '';
            for (let i = 0; i < shieldCount; i++) {
                shields += `<img src="assets/ui/shield.png" class="reward-shield-icon" alt="shield">`;
            }
            rewardHtml = `<div class="reward-shields-container">${shields}</div>`;
        }

        // 이름 수정 버튼 (내 랭킹 요약창에만 표시)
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
                <span class="log-unit">${localization ? localization.get('points_suffix') : ' pt'}</span>
            </div>
        `;

        // 이름 수정 이벤트 바인딩
        if (item.isMe && isMyRankContainer) {
            const editBtn = el.querySelector('.btn-edit-name');
            if (editBtn) {
                editBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const nameEl = el.querySelector('.log-date');
                    const currentNameFromDom = nameEl ? nameEl.textContent : mainText;

                    if (soundManager) soundManager.playSFX('click');

                    const newName = await this.popupManager.handleNameChangeFlow(currentNameFromDom);

                    if (newName) {
                        this.updateCurrentUserName(newName);
                    }
                });
            }
        }

        return el;
    }

    /**
     * 사용자의 이름을 DOM과 캐시에서 즉시 업데이트하여 전체 새로고침 없이 반영
     */
    updateCurrentUserName(newName) {
        const userId = authManager.getUserId();
        if (!userId) return;

        // 각 탭 캐시 업데이트
        [this.cachedDailyData, this.cachedWeeklyData, this.cachedAllData].forEach(cache => {
            if (cache) {
                if (cache.myEntry) cache.myEntry.name = newName;
                cache.topEntries.forEach(entry => {
                    if (entry.id === userId || entry.isMe) {
                        entry.name = newName;
                    }
                });
            }
        });

        // 내 순위 요약창 업데이트
        if (this.myRankContainer) {
            const myNameEl = this.myRankContainer.querySelector('.log-date');
            if (myNameEl) {
                myNameEl.textContent = newName;
            }
        }

        // 메인 리스트 내 본인 항목 업데이트
        if (this.listContainer) {
            const myItems = this.listContainer.querySelectorAll('.log-item.is-me .log-date');
            myItems.forEach(el => {
                el.textContent = newName;
            });
        }
    }
}

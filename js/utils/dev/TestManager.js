import Game from '../../core/Game.js';
import { GameScenarioTest } from './GameScenarioTest.js';
import { SupabaseApiTest } from './SupabaseApiTest.js';
import { PopupScenarioTest } from './PopupScenarioTest.js';
import CONFIG from '../../config/Config.js';
import authManager from '../../services/AuthManager.js';

/**
 * TestManager
 * 개발 모드용 E2E 테스트 매니저입니다.
 * 기능을 역할별로 분리하여 관리합니다 (GameScenario, SupabaseApi, PopupScenario).
 */
export default class TestManager {
    /** @param {Game} game */
    constructor(game) {
        this.game = game;

        // 서브 테스트 모듈 초기화
        this.gameScenario = new GameScenarioTest(this.game);
        this.supabaseApi = new SupabaseApiTest(this);
        this.popupScenario = new PopupScenarioTest(this);

        this.bindGlobalCommands();
        this.createReportContainer();
        // Create dev debug button to open popups (only in dev)
        try {
            if (CONFIG && CONFIG.isDev) this.createDebugButton();
        } catch (e) {
            console.warn('[TestManager] createDebugButton failed:', e);
        }
    }

    /** 테스트 리포트 UI 생성 */
    createReportContainer() {
        if (document.getElementById('test-report')) return;
        const div = document.createElement('div');
        div.id = 'test-report';
        Object.assign(div.style, {
            position: 'fixed',
            bottom: '1rem',
            left: '1rem',
            width: '320px',
            maxHeight: '300px',
            overflowY: 'auto',
            backgroundColor: 'rgba(15, 15, 35, 0.9)',
            color: '#e0e0e0',
            zIndex: '100000',
            fontFamily: "'Cascadia Code', 'Consolas', monospace",
            fontSize: '11px',
            padding: '12px',
            pointerEvents: 'none',
            display: 'none',
            borderRadius: '12px',
            border: '1px solid rgba(100, 150, 255, 0.3)',
            boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
            backdropFilter: 'blur(8px)'
        });
        document.body.appendChild(div);
    }

    /** 리포트 메시지 출력 */
    report(msg, color = 'white') {
        const el = document.getElementById('test-report');
        if (el) {
            el.style.display = 'block';
            const line = document.createElement('div');
            line.style.marginBottom = '4px';
            line.style.borderLeft = `3px solid ${color}`;
            line.style.paddingLeft = '8px';
            line.innerHTML = `<span style="color: ${color}">${msg}</span>`;
            el.appendChild(line);
            el.scrollTop = el.scrollHeight;
        }
        console.log(`%c[TestManager] ${msg}`, `color: ${color}`);
    }

    /** 전역 커맨드 바인딩 */
    bindGlobalCommands() {
        /** @type {any} */ (window).testE2E = {
            // 팝업 관련
            runRankReward: (rank, count) => this.popupScenario.runRankRewardScenario(rank, count),
            runDailyReward: (day, daysAgo) =>
                this.popupScenario.runDailyRewardScenario(day, daysAgo),
            runGameOver: (s, r, a, d) => this.popupScenario.runGameOverScenario(s, r, a, d),
            runLeaderboard: () => this.popupScenario.runLeaderboardScenario(),
            runSystem: () => this.popupScenario.runSystemPopupScenario(),
            runSettings: () => this.popupScenario.runSettingsScenario(),

            // 서버 관련
            runDB: () => this.supabaseApi.runFullTest(),
            runSupabaseFull: () => this.supabaseApi.runFullTest(),
            runNewUser: () => this.runNewUserTest(),

            // 시나리오 관련
            runFullScenario: () => this.gameScenario.run(),

            // 전체 실행
            runAll: () => this.runAllTests()
        };
    }

    /** 모든 테스트 실행 (TDD 워크플로우) */
    async runAllTests() {
        this.report('🚀 전체 통합 테스트 시작...', '#64b5f6');
        try {
            // 1. 서버 API 검증
            const apiSuccess = await this.supabaseApi.runFullTest();
            if (!apiSuccess) throw new Error('Supabase API Verification Failed');

            // 2. 주요 팝업 시나리오 검증
            await this.popupScenario.runSystemPopupScenario();
            await this.popupScenario.runSettingsScenario();
            await this.popupScenario.runLeaderboardScenario();

            // 3. 전체 게임 흐름 검증
            await this.gameScenario.run();

            this.report('✅ 모든 통합 테스트가 성공적으로 완료되었습니다.', '#66bb6a');
        } catch (e) {
            this.report(`❌ 테스트 중단됨: ${e.message}`, '#ef5350');
        }
    }

    /**
     * 신규 유저 시뮬레이션
     * 로컬 스토리지 초기화 및 계정 삭제 후 리로드
     */
    async runNewUserTest() {
        this.report('🧹 신규 유저 테스트 시작: 데이터 초기화...', '#ff7043');
        try {
            // 1. 로컬 스토리지 클리어
            localStorage.clear();

            // 2. 계정 삭제 (이 과정에서 리로드됨)
            await authManager.deleteAccount();
        } catch (e) {
            this.report(`❌ 초기화 실패: ${e.message}`, '#ef5350');
            console.error(e);
        }
    }

    wait(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    // Debug UI: floating button with dropdown to open popups
    createDebugButton() {
        if (document.getElementById('debug-popups-btn')) return;

        const style = document.createElement('style');
        style.id = 'debug-popups-style';
        style.textContent = `
            #debug-popups-btn { position: fixed; right: 12px; bottom: 12px; z-index: 99999; }
            #debug-popups-btn .dbg-btn { background:#1f2937; color:#fff; border-radius:8px; padding:8px 10px; cursor:pointer; box-shadow:0 6px 18px rgba(0,0,0,0.45); font-size:13px; }
            #debug-popups-list { position: absolute; right:0; bottom:44px; min-width:180px; background:#0b1220; color:#e6eef8; border-radius:8px; padding:8px; box-shadow:0 10px 30px rgba(0,0,0,0.6); display:none; flex-direction:column; gap:6px; }
            #debug-popups-list .dbg-item { padding:6px 8px; border-radius:6px; cursor:pointer; font-size:13px; }
            #debug-popups-list .dbg-item:hover { background:rgba(255,255,255,0.04); }
        `;
        document.head.appendChild(style);

        const container = document.createElement('div');
        container.id = 'debug-popups-btn';

        const btn = document.createElement('div');
        btn.className = 'dbg-btn';
        btn.textContent = '팝업(Open)';

        const list = document.createElement('div');
        list.id = 'debug-popups-list';
        list.style.display = 'none';

        const items = [
            { key: 'settings', label: 'Settings' },
            { key: 'leaderboard', label: 'Leaderboard' },
            { key: 'daily', label: 'DailyReward' },
            { key: 'rank', label: 'RankReward' },
            { key: 'consent', label: 'Consent' },
            { key: 'system', label: 'System Alert' },
            { key: 'webview', label: 'WebView (Privacy)' },
            { key: 'gameover', label: 'GameOver' },
            { key: 'newuser', label: '★ New User Test' }
        ];

        items.forEach((it) => {
            const el = document.createElement('div');
            el.className = 'dbg-item';
            el.textContent = it.label;
            el.onclick = async (e) => {
                e.stopPropagation();
                list.style.display = 'none';
                try {
                    await this.openPopupByKey(it.key);
                } catch (err) {
                    console.error('[TestManager] Debug open failed:', err);
                    try {
                        const pm = this.game?.uiManager?.popupManager;
                        if (pm && pm.systemPopup) pm.systemPopup.showAlert('팝업 열기 실패');
                        else window.alert('팝업 열기 실패');
                    } catch (e2) {
                        window.alert('팝업 열기 실패');
                    }
                }
            };
            list.appendChild(el);
        });

        btn.onclick = (e) => {
            e.stopPropagation();
            list.style.display = list.style.display === 'none' ? 'flex' : 'none';
        };

        container.appendChild(btn);
        container.appendChild(list);
        document.body.appendChild(container);

        document.addEventListener('click', () => {
            list.style.display = 'none';
        });
    }

    async openPopupByKey(key) {
        const pm = this.game?.uiManager?.popupManager;
        if (!pm) {
            window.alert('PopupManager가 아직 준비되지 않았습니다.');
            return;
        }

        switch (key) {
            case 'settings':
                if (pm.settingsPopup) {
                    if (pm.settingsPopup.loadUserInfo) await pm.settingsPopup.loadUserInfo();
                    pm.settingsPopup.show();
                } else {
                    pm.systemPopup && pm.systemPopup.showAlert('Settings 팝업을 찾을 수 없습니다.');
                }
                break;
            case 'leaderboard':
                if (pm.leaderboardPopup) pm.leaderboardPopup.show(this.game);
                else
                    pm.systemPopup &&
                        pm.systemPopup.showAlert('Leaderboard 팝업을 찾을 수 없습니다.');
                break;
            case 'daily':
                if (pm.dailyRewardPopup && pm.dailyRewardPopup.show)
                    await pm.dailyRewardPopup.show(true, true);
                else
                    pm.systemPopup &&
                        pm.systemPopup.showAlert('DailyReward 팝업이 아직 초기화되지 않았습니다.');
                break;
            case 'rank':
                if (pm.rankRewardPopup && pm.rankRewardPopup.show) pm.rankRewardPopup.show(1, 3);
                else {
                    try {
                        const mod = await import('../../ui/popups/RankRewardPopup.js');
                        const RankRewardPopupClass = mod.default;
                        pm.rankRewardPopup = new RankRewardPopupClass(pm);
                        pm.rankRewardPopup.show(1, 3);
                    } catch (e) {
                        pm.systemPopup &&
                            pm.systemPopup.showAlert('RankReward 팝업을 생성할 수 없습니다.');
                    }
                }
                break;
            case 'consent':
                if (pm.consentPopup && pm.consentPopup.show) pm.consentPopup.show(() => {});
                else pm.systemPopup && pm.systemPopup.showAlert('Consent 팝업을 찾을 수 없습니다.');
                break;
            case 'system':
                pm.systemPopup && pm.systemPopup.showAlert('System 팝업 테스트 메시지', '테스트');
                break;
            case 'webview':
                if (pm.webViewPopup && pm.webViewPopup.show)
                    pm.webViewPopup.show('privacy_en.html', 'Privacy Policy');
                break;
            case 'gameover':
                const goPopup = this.game?.screens?.gameover;
                if (goPopup) {
                    goPopup.show({
                        points: 12500,
                        time: 120.5,
                        hasRevived: false
                    });
                    // Show Badge for testing
                    setTimeout(() => {
                        goPopup.showNewRecordBadge(true, 5, 2);
                    }, 200); // 딜레이 단축하여 팝업 연출과 자연스럽게 연결
                } else {
                    pm.systemPopup && pm.systemPopup.showAlert('GameOver 팝업을 찾을 수 없습니다.');
                }
                break;
            case 'newuser':
                const confirm = window.confirm(
                    '정말 실행하시겠습니까?\n모든 데이터가 초기화되고 계정이 삭제됩니다.'
                );
                if (confirm) {
                    this.runNewUserTest();
                }
                break;
            default:
                break;
        }
    }
}

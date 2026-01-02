import Game from '../../core/Game.js';
import { GameScenarioTest } from './GameScenarioTest.js';
import { SupabaseApiTest } from './SupabaseApiTest.js';
import { PopupScenarioTest } from './PopupScenarioTest.js';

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
            runDailyReward: () => this.popupScenario.runDailyRewardScenario(),
            runGameOver: (s, r, a, d) => this.popupScenario.runGameOverScenario(s, r, a, d),
            runLeaderboard: () => this.popupScenario.runLeaderboardScenario(),
            runSystem: () => this.popupScenario.runSystemPopupScenario(),
            runSettings: () => this.popupScenario.runSettingsScenario(),
            
            // 서버 관련
            runDB: () => this.supabaseApi.runFullTest(),
            runSupabaseFull: () => this.supabaseApi.runFullTest(),
            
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

    wait(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
}

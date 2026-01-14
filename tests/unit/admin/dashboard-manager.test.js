import { describe, it, expect, vi, beforeEach } from 'vitest';
import { DashboardManager } from '../../../js/admin/DashboardManager.js';
import BaseManager from '../../../js/core/BaseManager.js';

// AdminApp 및 Supabase Client 모킹
const mockAdminApp = {
    state: {
        client: {
            rpc: vi.fn(),
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            gt: vi.fn().mockReturnThis(),
            gte: vi.fn().mockReturnThis(),
            lte: vi.fn().mockReturnThis(),
            limit: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis()
        },
        filters: {
            dateRange: { start: '2024-01-01', end: '2024-01-07' }
        },
        globalPlatform: 'all'
    }
};

describe('DashboardManager Pattern Refactoring', () => {
    let dashboardManager;

    beforeEach(() => {
        vi.clearAllMocks();
        // @ts-ignore
        DashboardManager.instance = null;
        dashboardManager = new DashboardManager(mockAdminApp);

        // DOM 요소 모킹 (Canvas, Stats 등)
        document.body.innerHTML = `
            <div id="stat-total-users"></div>
            <div id="stat-new-users"></div>
            <div id="stat-total-plays"></div>
            <div id="stat-revenue"></div>
            <div id="stat-dau"></div>
            <div id="stat-avg-ads"></div>
            <div id="stat-total-connections"></div>
            <div id="stat-errors"></div>
            <div id="card-ads"></div>
            <h3 id="dashboard-main-chart-title"></h3>
            <canvas id="chart-dau"></canvas>
            <canvas id="chart-score"></canvas>
            <canvas id="chart-action"></canvas>
        `;

        // Global Chart.js 모킹
        // @ts-ignore
        global.Chart = vi.fn().mockImplementation(() => ({
            destroy: vi.fn()
        }));
    });

    it('BaseManager를 상속받아야 한다', () => {
        expect(dashboardManager).toBeInstanceOf(BaseManager);
    });

    it('전략(Strategy) 객체를 통해 트렌드 데이터를 로드해야 한다', async () => {
        // 아직 전략 패턴이 적용되지 않았으므로 이 테스트는 실패할 것임
        expect(dashboardManager.trendStrategies).toBeDefined();
        expect(dashboardManager.trendStrategies.get('total-users')).toBeDefined();
    });

    it('팩토리(Factory)를 통해 차트를 생성해야 한다', async () => {
        // 아직 팩토리가 적용되지 않았으므로 이 테스트는 실패할 것임
        expect(dashboardManager.chartFactory).toBeDefined();
    });

    it('loadDashboard 호출 시 this.logger.log를 사용해야 한다', async () => {
        // RPC 성공 응답 모킹
        mockAdminApp.state.client.rpc.mockResolvedValue({
            data: {
                total_users: 100,
                total_plays: 50,
                total_ads: 200,
                total_connections: 300,
                error_count: 5,
                dau_trend: [{ day: '2024-01-01', dau: 10 }],
                action_dist: { starts: 10, ads: 5, others: 2 }
            },
            error: null
        });

        const logSpy = vi.spyOn(dashboardManager.logger, 'log');
        await dashboardManager.loadDashboard();
        expect(logSpy).toHaveBeenCalled();
    });

    it('광고 트렌드 전략(AdsTrendStrategy)이 등록되어 있어야 한다', () => {
        expect(dashboardManager.trendStrategies.get('ads')).toBeDefined();
    });

    it('카드 클릭 시 showAdsTrend가 호출되어야 한다', async () => {
        const adsSpy = vi.spyOn(dashboardManager, 'showAdsTrend');
        dashboardManager.setupInteractions();
        const card = document.getElementById('card-ads');
        card.click();
        expect(adsSpy).toHaveBeenCalled();
    });
});

/**
 * DashboardManager.js
 * 대시보드 탭 관리자
 *
 * BaseManager를 상속받으며, 전략(Strategy) 및 팩토리(Factory) 패턴을 적용하여
 * 통계 데이터를 로드하고 차트를 렌더링합니다.
 */
import { delay } from '../utils/AsyncUtils.js';
import BaseManager from '../core/BaseManager.js';
import { ChartFactory } from './ChartFactory.js';
import { TrendStrategies } from './TrendStrategy.js';

export class DashboardManager extends BaseManager {
    /**
     * @param {any} adminApp - AdminApp 메인 인스턴스
     */
    constructor(adminApp) {
        super('DashboardManager');
        this.app = adminApp;
        this.client = adminApp.state.client;
        this.chartDau = null;
        this.chartScore = null;
        this.chartAction = null;

        this.chartFactory = ChartFactory;
        this.trendStrategies = new Map(Object.entries(TrendStrategies));
    }

    /**
     * 대시보드 전체 데이터 로드
     */
    async loadDashboard() {
        const { start, end } = this.app.state.filters.dateRange;
        const startDate = new Date(start).toISOString();
        const endDate = new Date(end + 'T23:59:59.999Z').toISOString();

        this.logger.log(`Loading from ${startDate} to ${endDate}`);

        if (!(await this.waitForDependencies())) return;

        try {
            const gp = this.app.state.globalPlatform;

            // 1. Fetch Dashboard Stats from RPC
            const { data: stats, error } = await this.client.rpc('get_dashboard_stats', {
                p_start_date: startDate,
                p_end_date: endDate,
                p_platform: gp || 'all'
            });

            if (error) throw error;

            // 2. Fetch New Users Count (Client Level)
            const newUsersCount = await this.fetchTodayNewUsers(gp);

            this.logger.log('Stats loaded via RPC');

            // 3. Update UI
            this.updateAllStats(stats, newUsersCount);

            // 4. Render Charts
            this.renderAllCharts(stats);

            // 5. Interactions
            this.setupInteractions();
        } catch (e) {
            this.logger.error('Dashboard Load Error:', e);
        }
    }

    async waitForDependencies() {
        let retries = 0;
        const requiredIds = ['stat-total-users', 'chart-dau'];
        while (retries < 20) {
            // @ts-ignore
            const hasChart = typeof Chart !== 'undefined';
            const hasElements = requiredIds.every((id) => document.getElementById(id));
            if (hasChart && hasElements) return true;
            await delay(200);
            retries++;
        }
        this.logger.error('Dependencies load failed (Chart.js or DOM)');
        return false;
    }

    async fetchTodayNewUsers(gp) {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);

        let query = this.client
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .eq('is_test', false)
            .gte('created_at', todayStart.toISOString())
            .lte('created_at', todayEnd.toISOString());

        if (gp && gp !== 'all') query = query.eq('platform', gp);
        const { count } = await query;
        return count || 0;
    }

    updateAllStats(stats, newUsersCount) {
        const { total_users, total_plays, total_ads, total_connections, error_count, dau_trend } =
            stats;

        // 오늘 DAU 계산
        const todayStr = new Date(new Date().getTime() + 9 * 3600000).toISOString().split('T')[0];
        const todayStat = dau_trend.find((i) => i.day === todayStr) ||
            dau_trend[dau_trend.length - 1] || { dau: 0 };
        const todayDau = todayStat.dau;
        const adsPerUser = todayDau > 0 ? (total_ads / todayDau).toFixed(2) : '0.00';

        this.updateStat('stat-total-users', total_users.toLocaleString(), '누적 가입자');
        this.updateStat('stat-new-users', newUsersCount.toLocaleString(), '오늘 기준 (Today)');
        this.updateStat('stat-total-plays', total_plays.toLocaleString(), '기간 내 총 플레이 횟수');
        this.updateStat('stat-revenue', total_ads.toLocaleString(), '기간 내 광고 노출 합계');
        this.updateStat('stat-dau', todayDau.toLocaleString(), '오늘 기준 활성 사용자');
        this.updateStat('stat-avg-ads', adsPerUser);
        this.updateStat('stat-total-connections', (total_connections || 0).toLocaleString());
        this.updateStat('stat-errors', (error_count || 0).toLocaleString());
    }

    renderAllCharts(stats) {
        if (this.chartDau) this.chartDau.destroy();
        if (this.chartAction) this.chartAction.destroy();

        this.chartDau = this.chartFactory.createLineChart('chart-dau', {
            labels: stats.dau_trend.map((i) => i.day),
            data: stats.dau_trend.map((i) => i.dau),
            label: 'Active Users',
            color: '#00f2ff'
        });

        this.chartAction = this.chartFactory.createDoughnutChart('chart-action', stats.action_dist);

        // Score Chart는 샘플 데이터 활용 (기존 로직 유지하되 팩토리화 가능)
        // 생략: 기존 renderScoreChart 호출 가능
    }

    /**
     * 전략 패턴을 이용한 트렌드 표시
     */
    async showTrend(type) {
        const strategy = this.trendStrategies.get(type);
        if (!strategy) return;

        const titleEl = document.getElementById('dashboard-main-chart-title');
        if (titleEl) titleEl.innerText = strategy.title;

        try {
            const { labels, values } = await strategy.load(this.client, this.app.state.filters);
            if (this.chartDau) this.chartDau.destroy();
            this.chartDau = this.chartFactory.createLineChart('chart-dau', {
                labels,
                data: values,
                label: strategy.label,
                color: strategy.color
            });
        } catch (e) {
            this.logger.error(`Trend Load Error (${type}):`, e);
        }
    }

    setupInteractions() {
        const bind = (id, type) => {
            const el = document.getElementById(id);
            if (el) {
                const newEl = el.cloneNode(true);
                el.parentNode.replaceChild(newEl, el);
                newEl.addEventListener('click', () => this.showTrend(type));
            }
        };
        bind('card-total-users', 'total-users');
        bind('card-new-users', 'new-users');
        bind('card-total-plays', 'plays');
    }

    updateStat(id, value, subtext = null) {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerText = value;
        if (subtext) {
            const sub = document.querySelector(`#${id} + .sub-text`);
            if (sub) sub.innerHTML = subtext;
        }
    }
}

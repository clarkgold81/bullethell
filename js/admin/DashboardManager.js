import BaseManager from '../core/BaseManager.js';
import { TrendStrategies } from './TrendStrategy.js';
import { ChartFactory } from './ChartFactory.js';

const EXCLUDED_ADMIN_PLAYER_NAME = '넘버원';

/**
 * 대시보드 탭 관리자
 * KPI 통계 및 차트 렌더링을 담당합니다.
 */
export class DashboardManager extends BaseManager {
    constructor(adminApp) {
        super('DashboardManager');
        this.app = adminApp;
        this.client = adminApp.state.client;
        this.chartDau = null;
        this.chartScore = null;
        this.chartAction = null;

        // Pattern Refactoring
        this.trendStrategies = new Map(Object.entries(TrendStrategies));
        this.chartFactory = ChartFactory;
    }

    async loadDashboard() {
        const { start, end } = this.app.state.filters.dateRange;
        const startDate = new Date(start).toISOString();
        const endDate = new Date(end + 'T23:59:59.999Z').toISOString();

        this.logger.log(`[Dashboard] Loading from ${startDate} to ${endDate}`);

        // Chart.js 및 템플릿 요소 로딩 대기
        let retries = 0;
        const requiredIds = [
            'stat-total-users',
            'stat-new-users',
            'stat-total-connections',
            'stat-errors',
            'chart-dau',
            'chart-score',
            'chart-action'
        ];

        while (retries < 20) {
            // @ts-ignore
            const hasChart = typeof Chart !== 'undefined';
            const hasElements = requiredIds.every((id) => document.getElementById(id));

            if (hasChart && hasElements) break;

            await new Promise((r) => setTimeout(r, 200));
            retries++;
        }

        // @ts-ignore
        if (typeof Chart === 'undefined') {
            this.logger.error('[Dashboard] Chart.js 로드 실패');
            return;
        }

        if (!document.getElementById('stat-total-users')) {
            this.logger.error('[Dashboard] 템플릿 요소 로드 실패 (Timeout)');
            return;
        }

        try {
            const gp = this.app.state.globalPlatform;

            // 1. Fetch Dashboard Stats from RPC (DB Level Optimization)
            const { data: rpcStats, error } = await this.client.rpc('get_dashboard_stats', {
                p_start_date: startDate,
                p_end_date: endDate,
                p_platform: gp || 'all'
            });

            const stats = error ? await this.loadFallbackStats(startDate, endDate, gp) : rpcStats;
            if (error) this.logger.warn('[Dashboard] RPC unavailable; using direct queries:', error);
            if (!stats) throw error || new Error('대시보드 데이터를 불러오지 못했습니다.');

            // The selected range is the source of truth for this card.
            let newUsersQuery = this.client.from('profiles')
                .select('*', { count: 'exact', head: true }).eq('is_test', false)
                .neq('player_name', EXCLUDED_ADMIN_PLAYER_NAME)
                .gte('created_at', startDate).lte('created_at', endDate);

            if (gp && gp !== 'all') {
                newUsersQuery = newUsersQuery.eq('platform', gp);
            }

            const { count: newUsersCount } = await newUsersQuery;

            const {
                total_users,
                total_plays,
                total_ads,
                total_connections,
                error_count,
                dau_trend,
                action_dist
            } = stats;

            // 2. Process DAU for Charts
            const dates = dau_trend.map((i) => i.day);
            const dauValues = dau_trend.map((i) => i.dau);
            const todayStr = end.slice(0, 10);
            const todayDau = dau_trend.find((i) => i.day === todayStr)?.dau || 0;

            // 3. Derived Stats
            const adsPerUser = todayDau > 0 ? (total_ads / todayDau).toFixed(2) : '0.00';

            // 4. Update UI Safely
            this.updateStat('stat-total-users', total_users.toLocaleString(), '누적 가입자');
            this.updateStat(
                'stat-new-users',
                (newUsersCount || 0).toLocaleString(),
                '선택 기간 내 신규 가입'
            );
            this.updateStat(
                'stat-total-plays',
                total_plays.toLocaleString(),
                '기간 내 총 플레이 횟수'
            );
            this.updateStat('stat-revenue', total_ads.toLocaleString(), '기간 내 광고 노출 합계');
            this.updateStat('stat-dau', todayDau.toLocaleString(), '선택 기간 마지막 일자 DAU');
            this.updateStat('stat-avg-ads', adsPerUser);
            this.updateStat(
                'stat-total-connections',
                (total_connections || 0).toLocaleString(),
                '기간 내 총 접속 횟수'
            );
            this.updateStat(
                'stat-errors',
                (error_count || 0).toLocaleString(),
                '시스템/에러 로그 건수'
            );

            // 5. Score Distribution (Latest Snapshot - Keeping for now as it is limited)
            const { data: scoreStats } = await this.client
                .from('user_stats')
                .select('score, user_profiles!inner(player_name)')
                .neq('user_profiles.player_name', EXCLUDED_ADMIN_PLAYER_NAME)
                .gt('score', 0)
                .limit(1000);

            // 6. Render Charts
            this.chartDau = this.chartFactory.createLineChart('chart-dau', {
                labels: dates,
                data: dauValues,
                label: 'Active Users',
                color: '#00f2ff'
            });
            this.renderScoreChart(scoreStats || []);
            this.chartAction = this.chartFactory.createDoughnutChart('chart-action', action_dist);

            // 7. Interactions
            this.setupInteractions();
        } catch (e) {
            this.logger.error('Dashboard Load Error:', e);
        }
    }

    async loadFallbackStats(startDate, endDate, platform = 'all') {
        let profiles = this.client.from('profiles').select('id, created_at, platform, is_test, player_name', { count: 'exact' }).eq('is_test', false)
            .neq('player_name', EXCLUDED_ADMIN_PLAYER_NAME);
        if (platform && platform !== 'all') profiles = profiles.eq('platform', platform);
        let logs = this.client.from('game_logs')
            .select('created_at, user_id, event_type, event_category, payload, user_profiles!inner(is_test, platform, player_name)')
            .eq('user_profiles.is_test', false)
            .neq('user_profiles.player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .gte('created_at', startDate).lte('created_at', endDate);
        if (platform && platform !== 'all') logs = logs.eq('user_profiles.platform', platform);
        const access = this.client.from('access_logs')
            .select('visited_at, user_id, metadata, user_profiles!inner(player_name, is_test, platform)')
            .eq('user_profiles.is_test', false)
            .neq('user_profiles.player_name', EXCLUDED_ADMIN_PLAYER_NAME)
            .gte('visited_at', startDate).lte('visited_at', endDate);
        if (platform && platform !== 'all') access.eq('user_profiles.platform', platform);
        const [profilesResult, logsResult, accessResult] = await Promise.all([profiles, logs, access]);
        if (profilesResult.error) throw profilesResult.error;
        if (logsResult.error) throw logsResult.error;
        if (accessResult.error) throw accessResult.error;
        const rows = (logsResult.data || []).concat((accessResult.data || []).map((row) => ({ ...row, created_at: row.visited_at })));
        const dau = new Map();
        rows.forEach((row) => {
            const id = row.user_id || row.payload?.anonymous_id || row.metadata?.anonymous_id;
            if (!id || !row.created_at) return;
            const key = new Date(row.created_at).toISOString().slice(0, 10);
            if (!dau.has(key)) dau.set(key, new Set());
            dau.get(key).add(id);
        });
        const logsData = logsResult.data || [];
        const starts = logsData.filter((row) => row.event_type === 'GAME_START').length;
        const ads = logsData.filter((row) => row.event_category === 'ECONOMY' && /AD/i.test(row.event_type || '')).length;
        const errors = logsData.filter((row) => row.event_category === 'ERROR' || /_fail/i.test(row.event_type || '')).length;
        return {
            total_users: profilesResult.count || 0,
            total_plays: starts,
            total_ads: ads,
            total_connections: (accessResult.data || []).length,
            error_count: errors,
            dau_trend: [...dau.keys()].sort().map((day) => ({ day, dau: dau.get(day).size })),
            action_dist: { starts, ads, others: Math.max(0, logsData.length - starts - ads) }
        };
    }

    setupInteractions() {
        // Remove old listeners if any? (Ideally, weak refs or just overwriting)
        // With simple addEventListener, duplication is possible if loadDashboard is called multiple times.
        // But loadDashboard is usually called on tab switch.

        const bind = (id, fn) => {
            const el = document.getElementById(id);
            if (el) {
                // Clone to strip listeners
                const newEl = el.cloneNode(true);
                el.parentNode.replaceChild(newEl, el);
                newEl.addEventListener('click', fn.bind(this));
            }
        };

        bind('card-total-users', this.showTotalUsersTrend);
        bind('card-new-users', this.showNewUsersTrend);
        bind('card-dau', this.showTodayHourlyTrend);
        bind('card-total-plays', this.showPlaysTrend);
        bind('card-access', this.showAccessTrend);
        bind('card-ads', this.showAdsTrend);

    }

    updateChartTitle(title) {
        const el = document.getElementById('dashboard-main-chart-title');
        if (el) el.innerText = title;
    }

    async showTrend(strategyKey) {
        const strategy = this.trendStrategies.get(strategyKey);
        if (!strategy) return;

        this.updateChartTitle(strategy.title);
        const { labels, values } = await strategy.load(this.client, this.app.state.filters);

        if (this.chartDau) this.chartDau.destroy();
        this.chartDau = this.chartFactory.createLineChart('chart-dau', {
            labels,
            data: values,
            label: strategy.label,
            color: strategy.color
        });
    }

    async showTotalUsersTrend() {
        await this.showTrend('total-users');
    }

    async showNewUsersTrend() {
        await this.showTrend('new-users');
    }

    async showTodayHourlyTrend() {
        // Hourly trend is a bit special, for now keep original or add separate strategy
        this.updateChartTitle('⏰ 시간대별 활동 (Today Hourly Activity)');
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date();
        end.setHours(23, 59, 59, 999);

        const { data, error } = await this.client
            .from('access_logs')
            .select('visited_at')
            .gte('visited_at', start.toISOString())
            .lte('visited_at', end.toISOString());

        if (error) {
            this.logger.error('[Dashboard] showTodayHourlyTrend Error:', error);
            return;
        }

        const hours = new Array(24).fill(0);
        data?.forEach((d) => {
            const h = new Date(d.visited_at).getHours();
            hours[h]++;
        });

        if (this.chartDau) this.chartDau.destroy();
        this.chartDau = this.chartFactory.createLineChart('chart-dau', {
            labels: hours.map((_, i) => `${i}시`),
            data: hours,
            label: 'Hourly Connections',
            color: '#ff00ff'
        });
    }

    async showPlaysTrend() {
        await this.showTrend('plays');
    }

    async showAdsTrend() {
        await this.showTrend('ads');
    }

    async showAccessTrend() {
        await this.showTrend('access');
    }

    aggregateByDay(data) {
        const trend = {};
        // Initialize range? (Optional, skipping for brevity)
        data.forEach((d) => {
            const dateStr = d.created_at || d.visited_at;
            if (!dateStr) return;
            const day = dateStr.split('T')[0];
            trend[day] = (trend[day] || 0) + 1;
        });
        // Sort keys
        return Object.keys(trend)
            .sort()
            .reduce((obj, key) => {
                obj[key] = trend[key];
                return obj;
            }, {});
    }

    renderActionChartFromDist(dist) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-action');
        if (!ctx) return;

        if (this.chartAction) this.chartAction.destroy();

        // @ts-ignore
        this.chartAction = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['게임 시작', '광고', '기타'],
                datasets: [
                    {
                        data: [dist.starts, dist.ads, dist.others],
                        backgroundColor: ['#00f2ff', '#ff00ff', '#444'],
                        borderColor: 'transparent'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right', labels: { color: '#ccc' } } }
            }
        });
    }

    renderDauChart(labels, data, label = 'Active Users', color = '#00f2ff') {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-dau');
        if (!ctx) return;

        if (this.chartDau) this.chartDau.destroy();

        // @ts-ignore
        this.chartDau = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels.map((d) => (d.includes('-') ? d.slice(5) : d)), // MM-DD or keep as is
                datasets: [
                    {
                        label: label,
                        data: data,
                        borderColor: color,
                        backgroundColor: this.hexToRgba(color, 0.1),
                        tension: 0.4,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                interaction: {
                    mode: 'index',
                    intersect: false
                },
                scales: {
                    x: { grid: { color: 'rgba(255,255,255,0.1)' }, ticks: { color: '#888' } },
                    y: {
                        grid: { color: 'rgba(255,255,255,0.1)' },
                        ticks: { color: '#888', beginAtZero: true, precision: 0 }
                    }
                }
            }
        });
    }

    hexToRgba(hex, alpha) {
        if (!hex) return `rgba(0, 242, 255, ${alpha})`;
        let r = 0,
            g = 0,
            b = 0;
        if (hex.length === 4) {
            r = parseInt(hex[1] + hex[1], 16);
            g = parseInt(hex[2] + hex[2], 16);
            b = parseInt(hex[3] + hex[3], 16);
        } else if (hex.length === 7) {
            r = parseInt(hex[1] + hex[2], 16);
            g = parseInt(hex[3] + hex[4], 16);
            b = parseInt(hex[5] + hex[6], 16);
        }
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    renderScoreChart(stats) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-score');
        if (!ctx) return;

        if (this.chartScore) this.chartScore.destroy();

        const bins = ['0-100', '101-500', '501-1000', '1001-5000', '5000+'];
        const counts = [0, 0, 0, 0, 0];
        stats.forEach((s) => {
            const sc = s.score;
            if (sc <= 100) counts[0]++;
            else if (sc <= 500) counts[1]++;
            else if (sc <= 1000) counts[2]++;
            else if (sc <= 5000) counts[3]++;
            else counts[4]++;
        });

        // @ts-ignore
        this.chartScore = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: bins,
                datasets: [
                    {
                        data: counts,
                        backgroundColor: [
                            'rgba(255, 99, 132, 0.5)',
                            'rgba(54, 162, 235, 0.5)',
                            'rgba(255, 206, 86, 0.5)',
                            'rgba(75, 192, 192, 0.5)',
                            'rgba(153, 102, 255, 0.5)'
                        ],
                        borderWidth: 1
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: '#aaa' } },
                    y: { ticks: { color: '#aaa' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });
    }

    /** UI 엘리먼트 존재 여부 확인 후 안전하게 값 업데이트 */
    updateStat(id, value, subtext = null) {
        const el = document.getElementById(id);
        if (el) {
            el.innerText = value;
            if (subtext) {
                const sub = document.querySelector(`#${id} + .sub-text`);
                if (sub) sub.innerHTML = subtext;
            }
        } else {
            this.logger.warn(`[Dashboard] Element not found: ${id}`);
        }
    }
}

/**
 * 대시보드 탭 관리자
 * KPI 통계 및 차트 렌더링을 담당합니다.
 */
export class DashboardManager {
    constructor(adminApp) {
        this.app = adminApp;
        this.client = adminApp.state.client;
        this.chartDau = null;
        this.chartScore = null;
        this.chartAction = null;
    }

    async loadDashboard() {
        const { start, end } = this.app.state.filters.dateRange;
        const startDate = new Date(start).toISOString();
        const endDate = new Date(end + 'T23:59:59.999Z').toISOString();

        console.log(`[Dashboard] Loading from ${startDate} to ${endDate}`);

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
            console.error('[Dashboard] Chart.js 로드 실패');
            return;
        }

        if (!document.getElementById('stat-total-users')) {
            console.error('[Dashboard] 템플릿 요소 로드 실패 (Timeout)');
            return;
        }

        try {
            const gp = this.app.state.globalPlatform;

            // 1. Fetch Dashboard Stats from RPC (DB Level Optimization)
            const { data: stats, error } = await this.client.rpc('get_dashboard_stats', {
                p_start_date: startDate,
                p_end_date: endDate,
                p_platform: gp || 'all'
            });

            if (error) throw error;

            // 1.5 Fetch New Users Count (Client Level - Today Only)
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const todayEnd = new Date();
            todayEnd.setHours(23, 59, 59, 999);

            let newUsersQuery = this.client
                .from('profiles')
                .select('*', { count: 'exact', head: true })
                .gte('created_at', todayStart.toISOString())
                .lte('created_at', todayEnd.toISOString());

            if (gp && gp !== 'all') {
                newUsersQuery = newUsersQuery.eq('platform', gp);
            }

            const { count: newUsersCount, error: newUsersError } = await newUsersQuery;

            if (newUsersError) {
                console.error('[Dashboard] Failed to fetch new users count:', newUsersError);
            }

            console.log('[Dashboard] Stats loaded via RPC:', stats);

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
            const todayStr = new Date().toISOString().split('T')[0];
            const todayDau = dau_trend.find((i) => i.day === todayStr)?.dau || 0;

            // 3. Derived Stats
            const adsPerUser = todayDau > 0 ? (total_ads / todayDau).toFixed(2) : '0.00';

            // 4. Update UI Safely
            this.updateStat('stat-total-users', total_users.toLocaleString(), '누적 가입자');
            this.updateStat(
                'stat-new-users',
                (newUsersCount || 0).toLocaleString(),
                '오늘 기준 (Today)'
            );
            this.updateStat(
                'stat-total-plays',
                total_plays.toLocaleString(),
                '기간 내 총 플레이 횟수'
            );
            this.updateStat('stat-revenue', total_ads.toLocaleString(), '기간 내 광고 노출 합계');
            this.updateStat('stat-dau', todayDau.toLocaleString(), '오늘 기준 활성 사용자');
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
                .select('score')
                .gt('score', 0)
                .limit(1000);

            // 6. Render Charts
            this.renderDauChart(dates, dauValues);
            this.renderScoreChart(scoreStats || []);
            this.renderActionChartFromDist(action_dist);
        } catch (e) {
            console.error('Dashboard Load Error:', e);
        }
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

    renderDauChart(labels, data) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-dau');
        if (!ctx) return;

        if (this.chartDau) this.chartDau.destroy();

        // @ts-ignore
        this.chartDau = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels.map((d) => d.slice(5)), // MM-DD
                datasets: [
                    {
                        label: 'Active Users',
                        data: data,
                        borderColor: '#00f2ff',
                        backgroundColor: 'rgba(0, 242, 255, 0.1)',
                        tension: 0.4,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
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
            console.warn(`[Dashboard] Element not found: ${id}`);
        }
    }
}

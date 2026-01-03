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

        // Chart.js 로딩 대기
        let retries = 0;
        // @ts-ignore
        while (typeof Chart === 'undefined' && retries < 10) {
            await new Promise((r) => setTimeout(r, 200));
            retries++;
        }

        // @ts-ignore
        if (typeof Chart === 'undefined') {
            console.error('Chart.js 로드 실패');
            return;
        }

        try {
            // 0. Fetch User Platform Map (Whole)
            const { data: profiles } = await this.client
                .from('user_profiles')
                .select('id, platform');
            const platformMap = {};
            const platformCounts = { GOOGLE: 0, TOSS: 0 };
            profiles?.forEach((p) => {
                platformMap[p.id] = p.platform || 'TOSS';
                platformCounts[platformMap[p.id]]++;
            });

            // 1. Basic Counts (Total)
            const [playCountRes, adCountRes] = await Promise.all([
                this.client
                    .from('game_logs')
                    .select('*', { count: 'exact', head: true })
                    .eq('event_type', 'GAME_START')
                    .gte('created_at', startDate)
                    .lte('created_at', endDate),
                this.client
                    .from('game_logs')
                    .select('*', { count: 'exact', head: true })
                    .eq('event_category', 'ECONOMY')
                    .ilike('event_type', '%AD%')
                    .gte('created_at', startDate)
                    .lte('created_at', endDate)
            ]);

            const userCount = profiles?.length || 0;
            const playCount = playCountRes.count;
            const adCount = adCountRes.count;

            // 2. Trend & Active Data Fetch
            const { data: logs } = await this.client
                .from('game_logs')
                .select('created_at, user_id, event_type, event_category')
                .gte('created_at', startDate)
                .lte('created_at', endDate)
                .order('created_at', { ascending: true })
                .limit(5000);

            // 3. Process DAU & Platform Breakdown
            const dailyActiveMap = {};
            const platformStats = {
                DAU: { GOOGLE: 0, TOSS: 0, TOTAL: 0 },
                PLAYS: { GOOGLE: 0, TOSS: 0 },
                ADS: { GOOGLE: 0, TOSS: 0 },
                ERRORS: { GOOGLE: 0, TOSS: 0 }
            };
            const dates = [];
            const todayStr = new Date().toISOString().split('T')[0];

            let curr = new Date(start);
            const last = new Date(end);
            while (curr <= last) {
                const s = curr.toISOString().split('T')[0];
                dates.push(s);
                dailyActiveMap[s] = new Set();
                curr.setDate(curr.getDate() + 1);
            }

            logs?.forEach((log) => {
                const d = log.created_at.split('T')[0];
                const p = platformMap[log.user_id] || 'TOSS';

                if (dailyActiveMap[d]) dailyActiveMap[d].add(log.user_id);

                // 오늘(투데이) 활성 유저 플랫폼 통계
                if (d === todayStr) {
                    // 세트 기반이므로 여기서 직접 카운트하면 중복됨. 아래에서 Set 순회하며 계산.
                }

                // 플레이/광고/에러 플랫폼 통계
                if (log.event_type === 'GAME_START') platformStats.PLAYS[p]++;
                if (log.event_category === 'ECONOMY' && log.event_type.includes('AD'))
                    platformStats.ADS[p]++;
                if (log.event_category === 'SYSTEM') platformStats.ERRORS[p]++;
            });

            // 오늘 DAU 플랫폼 분해
            if (dailyActiveMap[todayStr]) {
                dailyActiveMap[todayStr].forEach((userId) => {
                    const p = platformMap[userId] || 'TOSS';
                    platformStats.DAU[p]++;
                });
                platformStats.DAU.TOTAL = dailyActiveMap[todayStr].size;
            }

            const dauData = dates.map((d) => dailyActiveMap[d].size);
            const todayDau = platformStats.DAU.TOTAL;

            // 4. Calculate Derived Stats
            const adsPerUser = todayDau > 0 ? (adCount / todayDau).toFixed(2) : '0.00';

            // 5. Update UI (All Stats)
            document.getElementById('stat-total-users').innerText = (
                userCount || 0
            ).toLocaleString();
            document.querySelector(
                '#stat-total-users + .sub-text'
            ).innerHTML = `G: ${platformCounts.GOOGLE.toLocaleString()} | T: ${platformCounts.TOSS.toLocaleString()}`;

            document.getElementById('stat-total-plays').innerText = (
                playCount || 0
            ).toLocaleString();
            document.querySelector(
                '#stat-total-plays + .sub-text'
            ).innerHTML = `G: ${platformStats.PLAYS.GOOGLE.toLocaleString()} | T: ${platformStats.PLAYS.TOSS.toLocaleString()}`;

            document.getElementById('stat-revenue').innerText = (adCount || 0).toLocaleString();
            document.querySelector(
                '#stat-revenue + .sub-text'
            ).innerHTML = `G: ${platformStats.ADS.GOOGLE.toLocaleString()} | T: ${platformStats.ADS.TOSS.toLocaleString()}`;

            document.getElementById('stat-dau').innerText = todayDau.toLocaleString();
            document.querySelector(
                '#stat-dau + .sub-text'
            ).innerHTML = `오늘 - G: ${platformStats.DAU.GOOGLE.toLocaleString()} | T: ${platformStats.DAU.TOSS.toLocaleString()}`;

            document.getElementById('stat-avg-ads').innerText = adsPerUser;
            document.getElementById('stat-errors').innerText = (
                platformStats.ERRORS.GOOGLE + platformStats.ERRORS.TOSS || 0
            ).toLocaleString();
            document.querySelector(
                '#stat-errors + .sub-text'
            ).innerHTML = `G: ${platformStats.ERRORS.GOOGLE.toLocaleString()} | T: ${platformStats.ERRORS.TOSS.toLocaleString()}`;

            // 4. Score Distribution (Latest Snapshot)
            const { data: scoreStats } = await this.client
                .from('user_stats')
                .select('score')
                .gt('score', 0)
                .limit(1000);

            // 5. Render Charts
            this.renderDauChart(dates, dauData);
            this.renderScoreChart(scoreStats || []);
            this.renderActionChart(logs || []);
        } catch (e) {
            console.error('Dashboard Load Error:', e);
        }
    }

    renderDauChart(labels, data) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-dau');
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

    renderActionChart(logs) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-action');
        if (this.chartAction) this.chartAction.destroy();

        if (!logs || logs.length === 0) return;

        let starts = 0;
        let ads = 0;
        let others = 0;

        logs.forEach((l) => {
            if (!l.event_type) return;
            if (l.event_type.includes('GAME_START')) starts++;
            else if (l.event_type.includes('AD')) ads++;
            else others++;
        });

        // @ts-ignore
        this.chartAction = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['게임 시작', '광고', '기타'],
                datasets: [
                    {
                        data: [starts, ads, others],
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
}

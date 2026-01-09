/**
 * 대시보드 탭 관리자
 * KPI 통계 및 차트 렌더링을 담당합니다.
 */
import { delay } from '../utils/AsyncUtils.js';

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

            await delay(200);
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
                .eq('is_test', false)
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

            // KST 기준 오늘 날짜 구하기
            const now = new Date();
            const utc = now.getTime();
            const kstDiff = 9 * 60 * 60 * 1000;
            const kstDate = new Date(utc + kstDiff);
            const todayStr = kstDate.toISOString().split('T')[0];

            // 그래프에는 있는데 대시보드에는 0인 문제 수정
            // Trend 데이터에서 오늘 날짜를 찾거나, 가장 최근 데이터가 오늘이라면 그것을 사용
            let todayDau = 0;
            const todayStat = dau_trend.find((i) => i.day === todayStr);
            if (todayStat) {
                todayDau = todayStat.dau;
            } else if (dau_trend.length > 0) {
                const lastStat = dau_trend[dau_trend.length - 1];
                if (lastStat.day === todayStr) {
                    todayDau = lastStat.dau;
                }
            }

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
                .from('profiles')
                .select('score, player_name')
                .eq('is_test', false)
                .gt('score', 0)
                .limit(1000);

            // 6. Render Charts
            this.renderDauChart(dates, dauValues);
            this.renderScoreChart(scoreStats || []);
            this.renderActionChartFromDist(action_dist);

            // 7. Interactions
            this.setupInteractions();
        } catch (e) {
            console.error('Dashboard Load Error:', e);
        }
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
    }

    updateChartTitle(title) {
        const el = document.getElementById('dashboard-main-chart-title');
        if (el) el.innerText = title;
    }

    async showTotalUsersTrend() {
        this.updateChartTitle('📈 누적 유저 추이 (Total Users Growth)');
        const { start } = this.app.state.filters.dateRange;
        const startDate = new Date(start).toISOString();
        const end = new Date().toISOString();

        // 1. Base Count (Created before Start Date)
        const { count: baseCount, error: baseError } = await this.client
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .eq('is_test', false)
            .lt('created_at', startDate);

        if (baseError) {
            console.error('[Dashboard] Error fetching base users count:', baseError);
            return;
        }

        // 2. New Users in Range
        const { data: newUsers, error: newUsersError } = await this.client
            .from('profiles')
            .select('created_at')
            .eq('is_test', false)
            .gte('created_at', startDate)
            .lte('created_at', end);

        if (newUsersError) {
            console.error('[Dashboard] Error fetching new users:', newUsersError);
            return;
        }

        // 3. Process
        const dailyNew = this.aggregateByDay(newUsers || []);
        const labels = Object.keys(dailyNew);
        let currentTotal = baseCount || 0;

        const values = labels.map((day) => {
            currentTotal += dailyNew[day];
            return currentTotal;
        });

        // 데이터가 없어도 시작/끝 점은 표시
        if (labels.length === 0) {
            const kstStart = new Date(new Date(startDate).getTime() + 9 * 3600000)
                .toISOString()
                .split('T')[0];
            const kstEnd = new Date(new Date(end).getTime() + 9 * 3600000)
                .toISOString()
                .split('T')[0];

            if (kstStart === kstEnd) {
                this.renderDauChart([kstStart], [currentTotal], 'Total Users', '#4bc0c0');
            } else {
                this.renderDauChart(
                    [kstStart, kstEnd],
                    [currentTotal, currentTotal],
                    'Total Users',
                    '#4bc0c0'
                );
            }
            return;
        }

        this.renderDauChart(labels, values, 'Total Users', '#4bc0c0');
    }

    async showNewUsersTrend() {
        this.updateChartTitle('📅 일별 신규 가입 (Daily New Users)');
        const { start } = this.app.state.filters.dateRange;
        // 오늘 데이터까지 확실하게 포함하기 위해 end를 현재 시간으로 설정
        const end = new Date().toISOString();

        const { data } = await this.client
            .from('profiles')
            .select('created_at')
            .eq('is_test', false)
            .gte('created_at', new Date(start).toISOString())
            .lte('created_at', end);

        if (!data) return;
        const trend = this.aggregateByDay(data);
        this.renderDauChart(Object.keys(trend), Object.values(trend), 'New Users', '#33ff99');
    }

    async showTodayHourlyTrend() {
        this.updateChartTitle('⏰ 시간대별 활동 (Today Hourly Activity)');
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const end = new Date();
        end.setHours(23, 59, 59, 999);

        // Use access logs for activity
        const { data, error } = await this.client
            .from('access_logs')
            .select('visited_at, user_profiles!inner(player_name)')
            .eq('user_profiles.is_test', false)
            .gte('visited_at', start.toISOString())
            .lte('visited_at', end.toISOString());

        if (error) {
            console.error('[Dashboard] showTodayHourlyTrend Error:', error);
            return;
        }

        if (!data) return;

        const hours = new Array(24).fill(0);
        data.forEach((d) => {
            const h = new Date(d.visited_at).getHours();
            hours[h]++;
        });

        this.renderDauChart(
            hours.map((_, i) => `${i}시`),
            hours,
            'Hourly Connections',
            '#ff00ff'
        );
    }

    async showPlaysTrend() {
        this.updateChartTitle('🎮 일별 플레이 횟수 (Daily Plays)');
        const { start } = this.app.state.filters.dateRange;
        // 오늘 데이터 포함
        const end = new Date().toISOString();

        const { data, error } = await this.client
            .from('game_logs')
            .select('created_at, user_profiles!inner(player_name)')
            .eq('user_profiles.is_test', false)
            .eq('event_type', 'GAME_START')
            .gte('created_at', new Date(start).toISOString())
            .lte('created_at', end);

        if (error) {
            console.error('[Dashboard] showPlaysTrend Error:', error);
            return;
        }

        if (!data) return;
        const trend = this.aggregateByDay(data);
        this.renderDauChart(Object.keys(trend), Object.values(trend), 'Plays', '#ffff00');
    }

    async showAccessTrend() {
        this.updateChartTitle('📊 일별 접속 횟수 (Daily Access)');
        const { start } = this.app.state.filters.dateRange;
        // 오늘 데이터 포함
        const end = new Date().toISOString();

        const { data, error } = await this.client
            .from('access_logs')
            .select('visited_at, user_profiles!inner(player_name)')
            .eq('user_profiles.is_test', false)
            .gte('visited_at', new Date(start).toISOString())
            .lte('visited_at', end);

        if (error) {
            console.error('[Dashboard] showAccessTrend Error:', error);
            return;
        }

        if (!data) return;
        const trend = this.aggregateByDay(data);
        this.renderDauChart(Object.keys(trend), Object.values(trend), 'Access', '#0099ff');
    }

    aggregateByDay(data) {
        const trend = {};
        // Initialize range? (Optional, skipping for brevity)
        data.forEach((d) => {
            const dateStr = d.created_at || d.visited_at;
            if (!dateStr) return;

            // UTC to KST 변환
            const date = new Date(dateStr);
            const kstDate = new Date(date.getTime() + 9 * 60 * 60 * 1000);
            const day = kstDate.toISOString().split('T')[0];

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

        // 1. Determine Max Score & Bins
        let maxScore = 0;
        stats.forEach((s) => {
            if (s.score > maxScore) maxScore = s.score;
        });

        // 최대 점수에 맞춰 1000 단위로 버킷 생성 (최소 5000까지는 확보)
        // 예: max=2500 -> 3000 (0-1000, 1001-2000, 2001-3000)
        let maxCeil = Math.ceil(Math.max(maxScore, 5000) / 1000) * 1000;
        const binCount = maxCeil / 1000;

        const bins = [];
        const counts = new Array(binCount).fill(0);

        for (let i = 0; i < binCount; i++) {
            const start = i * 1000;
            const end = (i + 1) * 1000; // 1000, 2000 ...
            // 라벨 생성 (예: 0-1000, 1001-2000)
            // 첫 구간은 0-1000, 이후는 1001-2000 형식으로 표기 보정
            if (i === 0) bins.push(`0-${end}`);
            else bins.push(`${start + 1}-${end}`);
        }

        // 2. Count
        stats.forEach((s) => {
            const sc = s.score;
            let idx = Math.floor((sc - 0.1) / 1000); // 1000점은 0번 인덱스(0-1000)에 포함시키기 위해, 혹은 0~999 / 1000~1999 방식?
            // "1000 단위" 라고 하면 보통 0~1000, 1001~2000 보다는
            // 0~999, 1000~1999 가 일반적이지만
            // 기존 코드가 0-100, 101-500 방식이었음.

            // 사용자의 "1000 단위" 요청에 맞게 1 ~ 1000, 1001 ~ 2000 식으로 처리
            // score 0은 예외처리 혹은 0~1000에 포함.

            // Bucket Index 계산: (score - 1) / 1000
            // score=0 -> idx=-0.001 -> floor -> -1 (0점 처리 필요)
            // score=1000 -> idx=0.999 -> floor -> 0
            // score=1001 -> idx=1.0 -> floor -> 1

            if (sc === 0) idx = 0;
            else idx = Math.floor((sc - 1) / 1000);

            if (idx >= 0 && idx < binCount) {
                counts[idx]++;
            } else if (idx >= binCount) {
                counts[binCount - 1]++;
            }
        });

        // @ts-ignore
        this.chartScore = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: bins,
                datasets: [
                    {
                        data: counts,
                        backgroundColor: 'rgba(54, 162, 235, 0.5)',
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

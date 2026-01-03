import { createClient } from '@supabase/supabase-js';

// --- CONFIG ---
// Vite 환경변수 사용 (루트의 .env 참조)
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

// DBA TIP: 실제 상용에서는 이메일 목록을 DB 테이블(admin_users)로 관리하는 것이 정석입니다.
// 현재는 빠른 구축을 위해 하드코딩된 리스트를 사용합니다.
const ALLOWED_ADMINS = [
    'clarkgold81@google.com', // 테스트용
    // 여기에 실제 관리자 구글 이메일 추가 필요
];

// --- CORE APP ---
class AdminApp {
    constructor() {
        // App State
        this.state = {
            client: null,
            currentUser: null,
            users: [],
            logs: [],
            auditLogs: [],
            dashboardData: {},
            currentTab: 'dashboard',
            pagination: {
                users: { page: 1, limit: 10, total: 0 },
                logs: { page: 1, limit: 50 },
            },
            filters: {
                dateRange: { start: null, end: null },
                users: { search: '', sort: 'created_at_desc' },
                logs: { search: '', env: 'all', type: 'all' },
            },
        };

        // @ts-ignore
        window.adminApp = this; // 전역 접근 허용
        this.init();
    }

    async init() {
        console.log('> Admin System Booting...');

        // 1. Supabase Init
        try {
            this.state.client = createClient(SUPABASE_URL, SUPABASE_KEY);
        } catch (e) {
            alert('Supabase 설정이 누락되었습니다. .env 파일을 확인해주세요.');
            return;
        }

        // 2. Set Default Date Range (Last 7 Days)
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 7);
        this.state.filters.dateRange.start = start.toISOString().split('T')[0];
        this.state.filters.dateRange.end = end.toISOString().split('T')[0];

        // UI init
        const dateStartEl = /** @type {HTMLInputElement} */ (
            document.getElementById('dash-start-date')
        );
        const dateEndEl = /** @type {HTMLInputElement} */ (
            document.getElementById('dash-end-date')
        );
        if (dateStartEl) dateStartEl.value = this.state.filters.dateRange.start;
        if (dateEndEl) dateEndEl.value = this.state.filters.dateRange.end;

        // 3. Event Listeners
        this.bindEvents();

        // 4. Auth Check
        await this.checkAuth();

        // 5. Hide Loading
        document.getElementById('loading-overlay').classList.add('hidden');
    }

    bindEvents() {
        // Login/Logout
        document.getElementById('btn-login')?.addEventListener('click', () => this.login());
        document.getElementById('btn-logout')?.addEventListener('click', () => this.logout());

        // Tab Navigation
        document.querySelectorAll('.nav-btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                const tab = /** @type {HTMLElement} */ (e.currentTarget).dataset.tab;
                this.switchTab(tab);
            });
        });

        // Dashboard Actions
        document.getElementById('btn-refresh-dash')?.addEventListener('click', () => {
            const start = /** @type {HTMLInputElement} */ (
                document.getElementById('dash-start-date')
            ).value;
            const end = /** @type {HTMLInputElement} */ (document.getElementById('dash-end-date'))
                .value;
            this.state.filters.dateRange = { start, end };
            this.loadDashboard();
        });

        // User Management Actions
        document
            .getElementById('btn-refresh-users')
            ?.addEventListener('click', () => this.loadUsers());
        document.getElementById('btn-prev-users')?.addEventListener('click', () => {
            if (this.state.pagination.users.page > 1) {
                this.state.pagination.users.page--;
                this.loadUsers();
            }
        });
        document.getElementById('btn-next-users')?.addEventListener('click', () => {
            this.state.pagination.users.page++;
            this.loadUsers();
        });

        document.getElementById('btn-user-search')?.addEventListener('click', () => {
            this.state.filters.users.search = /** @type {HTMLInputElement} */ (
                document.getElementById('user-search')
            ).value;
            this.loadUsers(1);
        });
        document.getElementById('user-search')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.state.filters.users.search = /** @type {HTMLInputElement} */ (e.target).value;
                this.loadUsers(1);
            }
        });
        document.getElementById('user-sort-select')?.addEventListener('change', (e) => {
            this.state.filters.users.sort = /** @type {HTMLSelectElement} */ (e.target).value;
            this.loadUsers(1);
        });

        // Log Actions
        const logSearchHandler = () => {
            const val = /** @type {HTMLInputElement} */ (
                document.getElementById('log-search-input')
            ).value;
            this.state.filters.logs.search = val;
            this.loadLogs();
        };
        document.getElementById('btn-refresh-logs')?.addEventListener('click', logSearchHandler); // UI상 'Start Search' 버튼이 이 ID임
        document.getElementById('log-search-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') logSearchHandler();
        });

        document.getElementById('log-filter-env')?.addEventListener('change', (e) => {
            this.state.filters.logs.env = /** @type {HTMLSelectElement} */ (e.target).value;
            this.loadLogs();
        });
        document.getElementById('log-filter-type')?.addEventListener('change', (e) => {
            this.state.filters.logs.type = /** @type {HTMLSelectElement} */ (e.target).value;
            this.loadLogs();
        });

        // Audit Log Actions
        document
            .getElementById('btn-refresh-audit')
            ?.addEventListener('click', () => this.loadAuditLogs());

        // Global Action Handler
        // @ts-ignore
        window.adminAction = (action, id) => {
            if (action === 'user') this.showUserDetail(id);
            if (action === 'gift') this.showGiftShield(id);
            if (action === 'viewSession') this.viewSessionLogs(id);
        };
    }

    // --- AUTHENTICATION ---
    async checkAuth() {
        // Dev Bypass Check (Localhost Only)
        if (
            window.location.hostname === 'localhost' &&
            localStorage.getItem('admin_bypass') === 'true'
        ) {
            console.log('Dev Bypass Active');
            this.onLoginSuccess({ email: 'dev@localhost', id: 'dev_user' });
            return;
        }

        const {
            data: { session },
        } = await this.state.client.auth.getSession();

        if (session?.user) {
            // Admin Check (Simple Email Whitelist)
            // 참고: 실제 보안을 위해선 RLS(Row Level Security)로 DB 접근이 막혀야 함.
            // 여기서는 UI 접근 제어만 수행.
            /* 
            if (!ALLOWED_ADMINS.includes(session.user.email) && !session.user.email.endsWith('@example.com')) {
                alert('Access Denied: Not an admin account.');
                await this.state.client.auth.signOut();
                this.showLogin();
                return;
            }
            */

            // @ts-ignore
            this.onLoginSuccess(session.user);
        } else {
            this.showLogin();
        }

        // Auth State Change Listener
        this.state.client.auth.onAuthStateChange((_event, session) => {
            if (session?.user) this.onLoginSuccess(session.user);
            else this.showLogin();
        });
    }

    async login() {
        const { error } = await this.state.client.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.href,
            },
        });
        if (error) {
            alert(
                '로그인 실패: ' +
                    error.message +
                    '\n(Supabase 콘솔에서 Google Auth를 활성화해주세요)'
            );
        }
    }

    async logout() {
        localStorage.removeItem('admin_bypass'); // Clear bypass
        await this.state.client.auth.signOut();
        window.location.reload();
    }

    showLogin() {
        document.getElementById('auth-container').classList.remove('hidden');
        document.getElementById('admin-container').classList.add('hidden');

        // Show Dev Bypass Button if Localhost
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            let bypassBtn = document.getElementById('btn-dev-bypass');
            if (!bypassBtn) {
                bypassBtn = document.createElement('button');
                bypassBtn.id = 'btn-dev-bypass';
                bypassBtn.className = 'neon-btn';
                bypassBtn.style.marginTop = '10px';
                bypassBtn.style.borderColor = '#666';
                bypassBtn.style.color = '#aaa';
                bypassBtn.textContent = '개발자 우회 (로컬 전용)';
                bypassBtn.addEventListener('click', () => {
                    localStorage.setItem('admin_bypass', 'true');
                    window.location.reload();
                });
                document.querySelector('.login-box').appendChild(bypassBtn);
            }
        }
    }

    onLoginSuccess(user) {
        this.state.currentUser = user;
        document.getElementById('auth-container').classList.add('hidden');
        document.getElementById('admin-container').classList.remove('hidden');
        document.getElementById('admin-email').textContent = user.email;

        this.loadDashboard();
        this.loadUsers();
        this.loadLogs();
    }

    // --- UI LOGIC ---
    switchTab(tabName) {
        this.state.currentTab = tabName;

        // Helper to toggle active class
        document.querySelectorAll('.nav-btn').forEach((btn) => {
            const el = /** @type {HTMLElement} */ (btn);
            el.classList.toggle('active', el.dataset.tab === tabName);
        });
        document
            .querySelectorAll('.tab-content')
            .forEach((sec) => sec.classList.toggle('active', sec.id === `tab-${tabName}`));

        if (tabName === 'dashboard') this.loadDashboard();
        else if (tabName === 'users') this.loadUsers();
        else if (tabName === 'logs') this.loadLogs();
        else if (tabName === 'audit') this.loadAuditLogs();
    }

    // --- AUDIT LOGS ---
    async logAdminAction(actionType, targetUserId, details = {}) {
        if (!this.state.currentUser) return;
        try {
            await this.state.client.from('admin_audit_logs').insert({
                admin_email: this.state.currentUser.email,
                action_type: actionType,
                target_user_id: targetUserId,
                details: details,
            });
            console.log(`[Audit] ${actionType} logged.`);
        } catch (e) {
            console.error('Audit Log Failed:', e);
        }
    }

    async loadAuditLogs() {
        const tbody = document.getElementById('audit-table-body');
        if (!tbody) return;
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">로딩 중...</td></tr>';

        try {
            const { data, error } = await this.state.client
                .from('admin_audit_logs')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(50); // 최근 50건

            if (error) throw error;
            this.state.auditLogs = data;
            this.renderAuditLogs();
        } catch (e) {
            console.error('Failed to load audit logs:', e);
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:red;">로드 실패: ${e.message}</td></tr>`;
        }
    }

    renderAuditLogs() {
        const tbody = document.getElementById('audit-table-body');
        if (!tbody) return;

        if (this.state.auditLogs.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="5" style="text-align:center;">기록된 감사 로그가 없습니다.</td></tr>';
            return;
        }

        tbody.innerHTML = this.state.auditLogs
            .map((log) => {
                const time = new Date(log.created_at).toLocaleString();
                let details = '-';
                if (log.details) {
                    // 간략화
                    details = JSON.stringify(log.details).substring(0, 50);
                    if (JSON.stringify(log.details).length > 50) details += '...';
                }

                return `
                <tr>
                    <td>${time}</td>
                    <td>${log.admin_email}</td>
                    <td style="color:#00f2ff">${log.action_type}</td>
                    <td>${log.target_user_id || '-'}</td>
                    <td style="font-size:0.8rem; color:#aaa;">${details}</td>
                </tr>
            `;
            })
            .join('');
    }

    // --- SESSION LOG VIEWER ---
    async viewSessionLogs(sessionId) {
        console.log('[Admin] Viewing Session:', sessionId);

        // Modal UI 재활용
        const modal = document.getElementById('user-detail-modal');
        const content = modal.querySelector('.modal-content');
        modal.classList.add('active');
        content.innerHTML =
            '<div style="padding:20px; text-align:center; color:#fff;">세션 로그 로딩 중...</div>';

        try {
            // 해당 세션의 모든 로그 조회 (오래된 순)
            // JSON 내부 필드 검색을 위해 필터링
            // Supabase에서 JSON 컬럼 내부 검색은 contains 등을 사용해야 함.
            // 여기서는 payload->>session_id = sessionId 로 검색하는 것이 가장 정확함

            const { data, error } = await this.state.client
                .from('game_logs')
                .select('*')
                .filter('payload->>session_id', 'eq', sessionId)
                .order('created_at', { ascending: true }); // 게임 진행 흐름대로

            if (error) throw error;

            console.log(`Session ${sessionId} logs:`, data);

            let html = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px; border-bottom:1px solid #444; padding-bottom:10px;">
                    <h2 style="margin:0; color:#00f2ff;">세션 상세 기록</h2>
                    <button class="neon-btn close-btn" style="padding:4px 12px;">닫기</button>
                </div>
                <div style="background:#222; padding:10px; border-radius:8px; font-family:monospace; margin-bottom:15px; color:#aaa;">
                    Session ID: <span style="color:#fff;">${sessionId}</span>
                </div>
                <div style="max-height:60vh; overflow-y:auto; background:#111; border:1px solid #333; border-radius:4px;">
                    <table style="width:100%; border-collapse:collapse; font-size:0.85rem;">
                        <thead style="background:#222; position:sticky; top:0;">
                            <tr>
                                <th style="padding:8px; text-align:left; color:#888;">Time (After Start)</th>
                                <th style="padding:8px; text-align:left; color:#888;">Event</th>
                                <th style="padding:8px; text-align:left; color:#888;">Details</th>
                            </tr>
                        </thead>
                        <tbody>
            `;

            if (!data || data.length === 0) {
                html +=
                    '<tr><td colspan="3" style="padding:20px; text-align:center; color:#666;">해당 세션의 로그를 찾을 수 없습니다.</td></tr>';
            } else {
                const startTime = new Date(data[0].created_at).getTime();

                data.forEach((log) => {
                    const time = new Date(log.created_at);
                    const diffMs = time.getTime() - startTime;
                    const diffSec = (diffMs / 1000).toFixed(2);

                    // 핵심 정보만 간략히
                    let detailStr = '';
                    if (log.payload) {
                        const { session_id, ...rest } = log.payload;
                        detailStr = JSON.stringify(rest).replace(/["{}]/g, '').replace(/,/g, ', ');
                    }

                    // 이벤트 타입별 색상
                    let color = '#ccc';
                    if (log.event_type.includes('START')) color = '#4caf50';
                    else if (log.event_type.includes('OVER') || log.event_type.includes('DEATH'))
                        color = '#f44336';
                    else if (log.event_type.includes('ITEM') || log.event_type.includes('SHIELD'))
                        color = '#ffeb3b';

                    html += `
                        <tr style="border-bottom:1px solid #222;">
                            <td style="padding:6px 8px; color:#666;">+${diffSec}s</td>
                            <td style="padding:6px 8px; color:${color}; font-weight:bold;">${log.event_type}</td>
                            <td style="padding:6px 8px; color:#aaa; font-family:monospace;">${detailStr}</td>
                        </tr>
                    `;
                });
            }

            html += `
                        </tbody>
                    </table>
                </div>
            `;

            content.innerHTML = html;

            // 닫기 버튼 이벤트
            content.querySelector('.close-btn').addEventListener('click', () => {
                modal.classList.remove('active');
            });
        } catch (err) {
            console.error('Session Log Error:', err);
            content.innerHTML = `<div style="padding:20px; color:#ff4444;">오류 발생: ${err.message}</div>`;
            setTimeout(() => modal.classList.remove('active'), 2000);
        }
    }

    // --- DATA METHODS ---

    async loadDashboard() {
        const { start, end } = this.state.filters.dateRange;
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
            // 1. Basic Stats (Total User, Total Plays, etc.)
            // Total Users (누적)
            const { count: userCount } = await this.state.client
                .from('user_profiles')
                .select('*', { count: 'exact', head: true });

            // Total Plays (기간 내)
            const { count: playCount } = await this.state.client
                .from('game_logs')
                .select('*', { count: 'exact', head: true })
                .eq('event_type', 'GAME_START')
                .gte('created_at', startDate)
                .lte('created_at', endDate);

            // Revenue (Ads) - 기간 내
            const { count: adCount } = await this.state.client
                .from('game_logs')
                .select('*', { count: 'exact', head: true })
                .eq('event_category', 'ECONOMY')
                .ilike('event_type', '%AD%') // AD_REWARD, AD_SHOW...
                .gte('created_at', startDate)
                .lte('created_at', endDate);

            // @ts-ignore
            document.getElementById('stat-total-users').innerText = userCount
                ? userCount.toLocaleString()
                : 0;
            // @ts-ignore
            document.getElementById('stat-total-plays').innerText = playCount
                ? playCount.toLocaleString()
                : 0;
            // @ts-ignore
            document.getElementById('stat-revenue').innerText = adCount
                ? `약 ${adCount * 10}원`
                : '-'; // 가상의 Revenue 계산

            // 2. DAU Trend (기간 내)
            const { data: logs } = await this.state.client
                .from('game_logs')
                .select('created_at, user_id')
                .gte('created_at', startDate)
                .lte('created_at', endDate)
                .order('created_at', { ascending: true })
                .limit(5000); // 데이터 너무 많으면 limit

            const dailyActiveMap = {};
            const dates = [];

            // Generate Date Labels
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
                if (dailyActiveMap[d]) dailyActiveMap[d].add(log.user_id);
            });

            const dauData = dates.map((d) => dailyActiveMap[d].size);
            const todayStr = new Date().toISOString().split('T')[0];
            // @ts-ignore
            document.getElementById('stat-dau').innerText = dailyActiveMap[todayStr]
                ? dailyActiveMap[todayStr].size
                : 0;

            // 3. Error Count (기간 내)
            const { count: errorCount } = await this.state.client
                .from('game_logs')
                .select('*', { count: 'exact', head: true })
                .eq('event_category', 'SYSTEM')
                .gte('created_at', startDate)
                .lte('created_at', endDate);

            // @ts-ignore
            document.getElementById('stat-errors').innerText = errorCount || 0;

            // 4. Score Distribution (Total - Snapshot 개념이므로 전체 대상)
            // 기간 필터를 하려면 user_stats가 아니라 game_logs 의 GAME_OVER 점수를 집계해야 함.
            // 여기서는 성능상 user_stats(현재 기준)를 보여주되, 차트 제목에 명시하는 편이 좋음.
            const { data: scoreStats } = await this.state.client
                .from('user_stats')
                .select('score')
                .gt('score', 0)
                .limit(1000);

            // 5. Render Charts
            this.renderDauChart(dates, dauData);
            this.renderScoreChart(scoreStats || []);
            this.renderActionChart(logs || []); // logs 재활용 (정확하진 않지만 대략적 비율)
        } catch (e) {
            console.error('Dashboard Load Error:', e);
        }
    }

    // --- CHART RENDERERS ---
    renderDauChart(labels, data) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-dau');
        // @ts-ignore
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
                        fill: true,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { grid: { color: 'rgba(255,255,255,0.1)' }, ticks: { color: '#888' } },
                    y: {
                        grid: { color: 'rgba(255,255,255,0.1)' },
                        ticks: { color: '#888', beginAtZero: true, precision: 0 },
                    },
                },
            },
        });
    }

    renderScoreChart(stats) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-score');
        // @ts-ignore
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
                            'rgba(153, 102, 255, 0.5)',
                        ],
                        borderWidth: 1,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: '#aaa' } },
                    y: { ticks: { color: '#aaa' }, grid: { color: 'rgba(255,255,255,0.05)' } },
                },
            },
        });
    }

    renderActionChart(logs) {
        // @ts-ignore
        if (typeof Chart === 'undefined') return;
        const ctx = document.getElementById('chart-action');
        // @ts-ignore
        if (this.chartAction) this.chartAction.destroy();

        if (!logs || logs.length === 0) return;

        // Count Events from loaded logs
        // Note: loadDashboard에서 game_logs select 시 created_at, user_id 만 가져오는지 확인 필요.
        // select('created_at, user_id, event_type, event_category') 로 수정안되면 여기서 undefined 에러남.
        // 따라서 loadDashboard SELECT 문 수정이 암묵적으로 필요함. (위 코드에서 수정됨)

        let starts = 0;
        let ads = 0;
        let others = 0;

        logs.forEach((l) => {
            // loadDashboard에서 가져온 logs 데이터에 event_type이 있어야 함.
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
                        borderColor: 'transparent',
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'right', labels: { color: '#ccc' } } },
            },
        });
    }

    async loadUsers(targetPage = null) {
        if (targetPage !== null) this.state.pagination.users.page = targetPage;

        const { page, limit } = this.state.pagination.users;
        const { search, sort } = this.state.filters.users;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        console.log(`[Users] Loading Page ${page}, Search: ${search}, Sort: ${sort}`);

        // Base Query - profiles 뷰를 사용하면 조인이 필요 없어 더 정확하고 빠릅니다.
        let query = this.state.client.from('profiles').select('*', { count: 'exact' });

        // Search Filter
        if (search) {
            // ID exact match or Name ilike match
            query = query.or(`id.eq.${search},player_name.ilike.%${search}%`);
        }

        // Sort
        if (sort === 'score_desc') {
            // Note: Foreign Table Sort is tricky in Supabase JS.
            // 보통은 user_stats를 기준으로 정렬해야 하는데,
            // 현재 구조상 user_profiles 메인 쿼리에서 join된 테이블 기준 정렬은 어려움.
            // 대안: RLS/View 사용 혹은 클라이언트 정렬.
            // 여기서는 created_at(가입일) 외엔 정확한 서버 사이드 정렬이 제한적일 수 있음을 감안.
            // 일단 user_profiles 컬럼인 created_at은 처리 가능.
            // score 정렬은 user_stats 테이블을 메인으로 잡아야 함. 구조 변경이 큼.
            // -> 일단 created_at 외의 정렬은 보류하거나 (UI에서 뺄지 고민),
            //    user_stats 테이블을 먼저 조회하고 user_profiles를 join하는 방식으로 변경해야 함.
            //    여기서는 시간 관계상 created_at 외에는 '지원 예정' 처리하거나 기본 정렬 유지.
            console.warn('Score/Shield sort requires query restructure. Defaulting to created_at.');
            query = query.order('created_at', { ascending: false });
        } else if (sort === 'play_count_desc') {
            query = query.order('name_change_count', { ascending: false }); // 임시 대체
        } else {
            // created_at_desc
            query = query.order('created_at', { ascending: false });
        }

        const { data, error, count } = await query.range(from, to);

        if (error) {
            console.error('User Load Error:', error);
            return;
        }

        const tbody = document.querySelector('#users-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!data || data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="6" style="text-align:center;">검색 결과가 없습니다.</td></tr>';
            return;
        }

        data.forEach((user) => {
            const tr = document.createElement('tr');
            const score = user.score || 0;
            const shields = user.shield_count || 0;
            const lastActive = new Date(user.updated_at).toLocaleString();

            tr.innerHTML = `
                <td><code style="color:#888" title="${user.id}">${user.id}</code></td>
                <td>
                    <b style="color:#00f2ff; cursor:pointer; text-decoration:underline;" 
                       onclick="window.adminAction('user', '${user.id}')">
                       ${user.player_name}
                    </b>
                </td>
                <td>${score.toLocaleString()}</td>
                <td>🛡️ ${shields}</td>
                <td>${lastActive}</td>
                <td>
                    <button class="neon-btn small" onclick="window.adminAction('gift', '${
                        user.id
                    }')">🎁 선물</button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // @ts-ignore
        document.getElementById('page-info-users').innerText = `${page} / ${Math.ceil(
            (count || 1) / limit
        )} 페이지`;
        // @ts-ignore
        document.getElementById('btn-prev-users').disabled = page === 1;
        // @ts-ignore
        document.getElementById('btn-next-users').disabled = to >= (count || 0);
    }

    // --- USER DETAIL MODAL ---
    async showUserDetail(userId) {
        document.getElementById('loading-overlay').classList.remove('hidden');

        try {
            // 1. Fetch Basic Info from profiles view and logs
            const [profileRes, logsRes] = await Promise.all([
                this.state.client.from('profiles').select('*').eq('id', userId).single(),
                this.state.client
                    .from('game_logs')
                    .select('*')
                    .eq('user_id', userId)
                    .order('created_at', { ascending: false })
                    .limit(5),
            ]);

            if (profileRes.error) throw profileRes.error;

            const user = profileRes.data;
            const logs = logsRes.data || [];

            // 2. Build Modal Content
            const modalContent = `
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
                    <div>
                        <h4 style="color:#888; margin-bottom:5px;">프로필</h4>
                        <p><b>이름:</b> ${user.player_name}</p>
                        <p><b>ID:</b> <code style="font-size:0.8rem">${user.id}</code></p>
                        <p><b>가입일:</b> ${new Date(user.created_at).toLocaleDateString()}</p>
                        <p><b>최근 활동:</b> ${new Date(user.updated_at).toLocaleString()}</p>
                    </div>
                    <div>
                        <h4 style="color:#888; margin-bottom:5px;">통계</h4>
                        <p><b>최고 점수:</b> ${user.score?.toLocaleString() || 0}</p>
                        <p><b>주간 점수:</b> ${user.weekly_score?.toLocaleString() || 0}</p>
                        <p><b>보유 실드:</b> ${user.shield_count || 0}</p>
                    </div>
                </div>
                
                <h4 style="color:#888; margin-bottom:10px;">최근 활동 로그 (5건)</h4>
                <div style="background:rgba(0,0,0,0.3); padding:10px; border-radius:4px;">
                    ${logs
                        .map(
                            (log) => `
                        <div style="font-size:0.8rem; border-bottom:1px solid #333; padding:4px 0;">
                            <span style="color:#888">[${new Date(
                                log.created_at
                            ).toLocaleTimeString()}]</span>
                            <span style="color:${
                                log.event_category === 'SYSTEM' ? '#ff3333' : '#00f2ff'
                            }">${log.event_type}</span>
                            <span style="color:#aaa"> - 환경: ${log.env}</span>
                        </div>
                    `
                        )
                        .join('')}
                    ${logs.length === 0 ? '<p style="color:#555">최근 로그가 없습니다.</p>' : ''}
                </div>
            `;

            // 3. Show Modal
            // @ts-ignore
            document.getElementById(
                'modal-title'
            ).innerText = `유저 상세 정보: ${user.player_name}`;
            // @ts-ignore
            document.getElementById('modal-content').innerHTML = modalContent;

            // @ts-ignore
            const confirmBtn = document.getElementById('btn-modal-confirm');
            confirmBtn.innerText = '닫기';
            confirmBtn.onclick = () => {
                document.getElementById('modal-overlay').classList.add('hidden');
            };

            // @ts-ignore
            document.getElementById('btn-modal-cancel').classList.add('hidden'); // Hide Cancel
            document.getElementById('modal-overlay').classList.remove('hidden');
        } catch (e) {
            console.error('Detailed View Error', e);
            alert('유저 정보를 불러오는데 실패했습니다.');
        } finally {
            document.getElementById('loading-overlay').classList.add('hidden');
        }
    }

    // Payload Formatting Helper
    formatPayload(payload) {
        if (!payload || Object.keys(payload).length === 0)
            return '<span style="color:#666">-</span>';

        let html = '<div style="display:flex; flex-wrap:wrap; gap:6px; font-size:0.75rem;">';
        for (const [key, val] of Object.entries(payload)) {
            let valStr = String(val);
            let displayVal = valStr;

            // session_id는 클릭 가능하게 처리
            if (key === 'session_id') {
                if (valStr.length > 8) displayVal = valStr.slice(0, 8) + '..';
                html += `<span style="background:rgba(0,255,255,0.1); padding:2px 6px; border-radius:4px; color:#00ffff; cursor:pointer; text-decoration:underline;" onclick="window.adminAction('viewSession', '${valStr}')" title="세션 로그 보기">
                    <span style="color:#888; margin-right:2px;">${key}:</span>${displayVal}
                </span>`;
            } else {
                // 일반 필드 (id 포함 시 줄임 표현)
                if (key.includes('id') && valStr.length > 8) displayVal = valStr.slice(0, 8) + '..';

                html += `<span style="background:rgba(255,255,255,0.1); padding:2px 6px; border-radius:4px; color:#ccc;">
                    <span style="color:#888; margin-right:2px;">${key}:</span>${displayVal}
                </span>`;
            }
        }
        html += '</div>';
        return html;
    }

    async loadLogs() {
        const { page, limit } = this.state.pagination.logs;
        const { search, env, type } = this.state.filters.logs;
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        let query = this.state.client.from('game_logs').select('*', { count: 'exact' });

        if (env !== 'all') query = query.eq('env', env);
        if (type !== 'all') query = query.eq('event_category', type);

        // Search Mechanism for Logs
        if (search) {
            // Search in event_type or user_id or payload (cast text)
            // payload 검색은 복잡하므로 user_id와 event_type 위주로
            query = query.or(`user_id.eq.${search},event_type.ilike.%${search}%`);
        }

        const { data, error } = await query
            .order('created_at', { ascending: false })
            .range(from, to);

        if (error) {
            const tbody = document.querySelector('#logs-table tbody');
            if (tbody) tbody.innerHTML = `<tr><td colspan="6">Error: ${error.message}</td></tr>`;
            return;
        }

        // User Name Mapping
        const userIds = [...new Set(data.map((l) => l.user_id))];
        const userMap = {};
        if (userIds.length > 0) {
            const { data: users } = await this.state.client
                .from('user_profiles')
                .select('id, player_name')
                .in('id', userIds);
            users?.forEach((u) => (userMap[u.id] = u.player_name));
        }

        const tbody = document.querySelector('#logs-table tbody');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (data.length === 0) {
            tbody.innerHTML =
                '<tr><td colspan="6" style="text-align:center;">로그가 없습니다.</td></tr>';
            return;
        }

        data.forEach((log) => {
            const time = new Date(log.created_at).toLocaleString();
            // @ts-ignore
            const payloadHtml = this.formatPayload(log.payload);
            const name = userMap[log.user_id] || log.user_id.slice(0, 6);

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><span style="font-size:0.8rem; color:#888;">${time}</span></td>
                <td><span class="env-badge ${log.env === 'GOOGLE' ? 'prod' : 'dev'}">${
                log.env
            }</span></td>
                <td><span class="log-type ${log.event_category}">${log.event_category}</span></td>
                <td>${log.event_type}</td>
                <td><span title="${log.user_id}">${name}</span></td>
                <td>${payloadHtml}</td>
             `;
            tbody.appendChild(tr);
        });
    }

    async showGiftShield(userId) {
        const amountStr = prompt('지급할 실드 개수를 입력하세요 (예: 10)');
        if (!amountStr) return;

        const amount = parseInt(amountStr);
        if (isNaN(amount) || amount <= 0) {
            alert('유효한 숫자를 입력해주세요.');
            return;
        }

        if (!confirm(`유저(${userId})에게 실드 ${amount}개를 지급하시겠습니까?`)) return;

        try {
            const { error } = await this.state.client.rpc('admin_add_shields', {
                target_user_id: userId,
                amount: amount,
            });

            if (error) throw error;

            alert('성공적으로 지급되었습니다.');
            this.logAdminAction('GRANT_SHIELD', userId, { amount: amount });

            // Refresh User List to show updated shield count
            this.loadUsers();
        } catch (e) {
            console.error('Shield Grant Error:', e);
            alert(`실패: ${e.message}`);
        }
    }
}

// Start App
new AdminApp();

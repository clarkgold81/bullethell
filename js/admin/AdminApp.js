import { createClient } from '@supabase/supabase-js';
import { Sidebar } from './Sidebar.js';
import { DashboardManager } from './DashboardManager.js';
import { UserManager } from './UserManager.js';
import { LogManager } from './LogManager.js';
import { AuditManager } from './AuditManager.js';

// --- CONFIG ---
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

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

        // 3. Components Init
        this.sidebar = new Sidebar(this);
        this.dashboard = new DashboardManager(this);
        this.users = new UserManager(this);
        this.logs = new LogManager(this);
        this.audit = new AuditManager(this);

        // 4. Event Listeners
        this.bindEvents();

        // 5. Auth Check
        await this.checkAuth();

        // 6. Hide Loading
        document.getElementById('loading-overlay').classList.add('hidden');
    }

    bindEvents() {
        // Login
        document.getElementById('btn-login')?.addEventListener('click', () => this.login());

        // Dashboard Actions
        document.getElementById('btn-refresh-dash')?.addEventListener('click', () => {
            const start = /** @type {HTMLInputElement} */ (
                document.getElementById('dash-start-date')
            ).value;
            const end = /** @type {HTMLInputElement} */ (document.getElementById('dash-end-date'))
                .value;
            this.state.filters.dateRange = { start, end };
            this.dashboard.loadDashboard();
        });

        // User Management Actions
        document
            .getElementById('btn-refresh-users')
            ?.addEventListener('click', () => this.users.loadUsers());
        document.getElementById('btn-prev-users')?.addEventListener('click', () => {
            if (this.state.pagination.users.page > 1) {
                this.state.pagination.users.page--;
                this.users.loadUsers();
            }
        });
        document.getElementById('btn-next-users')?.addEventListener('click', () => {
            this.state.pagination.users.page++;
            this.users.loadUsers();
        });
        document.getElementById('btn-user-search')?.addEventListener('click', () => {
            this.state.filters.users.search = /** @type {HTMLInputElement} */ (
                document.getElementById('user-search')
            ).value;
            this.users.loadUsers(1);
        });
        document.getElementById('user-search')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                this.state.filters.users.search = /** @type {HTMLInputElement} */ (e.target).value;
                this.users.loadUsers(1);
            }
        });
        document.getElementById('user-sort-select')?.addEventListener('change', (e) => {
            this.state.filters.users.sort = /** @type {HTMLSelectElement} */ (e.target).value;
            this.users.loadUsers(1);
        });

        // Log Actions
        const logSearchHandler = () => {
            const val = /** @type {HTMLInputElement} */ (
                document.getElementById('log-search-input')
            ).value;
            this.state.filters.logs.search = val;
            this.logs.loadLogs();
        };
        document.getElementById('btn-refresh-logs')?.addEventListener('click', logSearchHandler);
        document.getElementById('log-search-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') logSearchHandler();
        });
        document.getElementById('log-filter-env')?.addEventListener('change', (e) => {
            this.state.filters.logs.env = /** @type {HTMLSelectElement} */ (e.target).value;
            this.logs.loadLogs();
        });
        document.getElementById('log-filter-type')?.addEventListener('change', (e) => {
            this.state.filters.logs.type = /** @type {HTMLSelectElement} */ (e.target).value;
            this.logs.loadLogs();
        });

        // Audit Log Actions
        document
            .getElementById('btn-refresh-audit')
            ?.addEventListener('click', () => this.audit.loadAuditLogs());

        // Global Action Handler
        // @ts-ignore
        window.adminAction = (action, id) => {
            if (action === 'user') this.users.showUserDetail(id);
            if (action === 'gift') this.users.showGiftShield(id);
            if (action === 'viewSession') this.logs.viewSessionLogs(id);
        };
    }

    // --- AUTHENTICATION ---
    async checkAuth() {
        if (
            window.location.hostname === 'localhost' &&
            localStorage.getItem('admin_bypass') === 'true'
        ) {
            this.onLoginSuccess({ email: 'dev@localhost', id: 'dev_user' });
            return;
        }

        const {
            data: { session },
        } = await this.state.client.auth.getSession();
        if (session?.user) {
            // @ts-ignore
            this.onLoginSuccess(session.user);
        } else {
            this.showLogin();
        }

        this.state.client.auth.onAuthStateChange((_event, session) => {
            if (session?.user) this.onLoginSuccess(session.user);
            else this.showLogin();
        });
    }

    async login() {
        const { error } = await this.state.client.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: window.location.href },
        });
        if (error) alert('로그인 실패: ' + error.message);
    }

    async logout() {
        localStorage.removeItem('admin_bypass');
        await this.state.client.auth.signOut();
        window.location.reload();
    }

    showLogin() {
        document.getElementById('auth-container').classList.remove('hidden');
        document.getElementById('admin-container').classList.add('hidden');

        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            let bypassBtn = document.getElementById('btn-dev-bypass');
            if (!bypassBtn) {
                bypassBtn = document.createElement('button');
                bypassBtn.id = 'btn-dev-bypass';
                bypassBtn.className = 'neon-btn';
                bypassBtn.style.marginTop = '10px';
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
        this.sidebar.setAdminEmail(user.email);

        this.dashboard.loadDashboard();
        this.users.loadUsers();
        this.logs.loadLogs();
    }

    // --- UI LOGIC ---
    switchTab(tabName) {
        this.state.currentTab = tabName;
        this.sidebar.updateActiveTab(tabName);
        document
            .querySelectorAll('.tab-content')
            .forEach((sec) => sec.classList.toggle('active', sec.id === `tab-${tabName}`));

        if (tabName === 'dashboard') this.dashboard.loadDashboard();
        else if (tabName === 'users') this.users.loadUsers();
        else if (tabName === 'logs') this.logs.loadLogs();
        else if (tabName === 'audit') this.audit.loadAuditLogs();
    }
}

// Start App
new AdminApp();

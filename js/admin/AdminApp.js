import CONFIG from '../config/Config.js';
import { createClient } from '@supabase/supabase-js';
import { Sidebar } from './Sidebar.js';
import { DashboardManager } from './DashboardManager.js';
import { UserManager } from './UserManager.js';
import { LogManager } from './LogManager.js';
import { AuditManager } from './AuditManager.js';

// --- CONFIG ---
const PROJECTS = CONFIG.admin.projects;

// --- CORE APP ---
class AdminApp {
    constructor() {
        // App State
        this.state = {
            currentProjectId: import.meta.env.VITE_PLATFORM === 'TOSS' ? 'toss' : 'google',
            client: null,
            currentUser: null,
            users: [],
            logs: [],
            auditLogs: [],
            dashboardData: {},
            currentTab: 'dashboard',
            pagination: {
                users: { page: 1, limit: 15, total: 0 },
                logs: { page: 1, limit: 15 },
                errors: { page: 1, limit: 15 },
                audit: { page: 1, limit: 15 }
            },
            filters: {
                dateRange: { start: null, end: null },
                users: { search: '', sort: { field: 'created_at', direction: 'desc' } },
                logs: {
                    search: '',
                    category: 'user_name',
                    env: 'all',
                    type: 'all',
                    sort: { field: 'created_at', direction: 'desc' }
                },
                errors: { search: '', env: 'all', sort: { field: 'created_at', direction: 'desc' } }
            }
        };

        // @ts-ignore
        window.adminApp = this; // 전역 접근 허용
        this.init();
    }

    async init() {
        console.log(`> Admin System Booting (${this.state.currentProjectId})...`);

        // UI 기본 설정
        const projectSwitch = /** @type {HTMLSelectElement} */ (
            document.getElementById('project-switch')
        );
        if (projectSwitch) projectSwitch.value = this.state.currentProjectId;

        // 1. Supabase Init
        this.initClient(this.state.currentProjectId);

        // 2. Load HTML Templates
        await this.loadTemplates();

        // 3. Set Default Date Range (Last 7 Days)
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - 7);
        this.state.filters.dateRange.start = start.toISOString().split('T')[0];
        this.state.filters.dateRange.end = end.toISOString().split('T')[0];

        // UI init (Templates loaded, elements exist now)
        const dateStartEl = /** @type {HTMLInputElement} */ (
            document.getElementById('dash-start-date')
        );
        const dateEndEl = /** @type {HTMLInputElement} */ (
            document.getElementById('dash-end-date')
        );
        if (dateStartEl) dateStartEl.value = this.state.filters.dateRange.start;
        if (dateEndEl) dateEndEl.value = this.state.filters.dateRange.end;

        // 4. Components Init
        this.sidebar = new Sidebar(this);
        this.dashboard = new DashboardManager(this);
        this.users = new UserManager(this);
        this.logs = new LogManager(this);
        this.audit = new AuditManager(this);

        // 5. Event Listeners
        this.bindEvents();

        // 6. Auth Check
        await this.checkAuth();

        // 7. Hide Loading
        document.getElementById('loading-overlay').classList.add('hidden');
    }

    async loadTemplates() {
        const tabs = ['dashboard', 'users', 'logs', 'errors', 'audit'];
        const promises = tabs.map(async (tab) => {
            try {
                const response = await fetch(`./admin/tabs/${tab}.html`);
                if (!response.ok) throw new Error(`Failed to load ${tab} template`);
                const html = await response.text();
                const section = document.getElementById(`tab-${tab}`);
                if (section) {
                    section.innerHTML = html;
                }
            } catch (err) {
                console.error(`Template loading error (${tab}):`, err);
            }
        });
        await Promise.all(promises);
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
        // Table Sort Headers
        document.querySelectorAll('th.sortable').forEach((th) => {
            th.addEventListener('click', () => {
                const field = th.getAttribute('data-sort');
                const tableId = th.closest('table').id;
                this.handleTableSort(tableId, field);
            });
        });
        document.getElementById('user-limit-select')?.addEventListener('change', (e) => {
            this.state.pagination.users.limit = parseInt(
                /** @type {HTMLSelectElement} */ (e.target).value
            );
            this.users.loadUsers(1);
        });

        // Log Actions
        const logSearchHandler = () => {
            const category = /** @type {HTMLSelectElement} */ (
                document.getElementById('log-search-category')
            ).value;
            const search = /** @type {HTMLInputElement} */ (
                document.getElementById('log-search-input')
            ).value;

            this.state.filters.logs.category = category;
            this.state.filters.logs.search = search;
            this.logs.loadLogs();
        };
        document.getElementById('btn-refresh-logs')?.addEventListener('click', logSearchHandler);
        document.getElementById('log-search-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') logSearchHandler();
        });
        // 카테고리 변경 시에는 상태만 업데이트하고 검색은 실행하지 않음 (유저 요청)
        document.getElementById('log-search-category')?.addEventListener('change', (e) => {
            this.state.filters.logs.category = /** @type {HTMLSelectElement} */ (e.target).value;
        });

        // Logs Pagination
        document.getElementById('log-limit-select')?.addEventListener('change', (e) => {
            this.state.pagination.logs.limit = parseInt(
                /** @type {HTMLSelectElement} */ (e.target).value
            );
            this.state.pagination.logs.page = 1;
            this.logs.loadLogs();
        });
        document.getElementById('log-filter-type')?.addEventListener('change', (e) => {
            this.state.filters.logs.type = /** @type {HTMLSelectElement} */ (e.target).value;
            this.state.pagination.logs.page = 1;
            this.logs.loadLogs();
        });

        // Error Log Actions
        const errorSearchHandler = () => {
            this.state.filters.errors.search = /** @type {HTMLInputElement} */ (
                document.getElementById('error-search-input')
            ).value;
            this.logs.loadErrors();
        };
        document
            .getElementById('btn-refresh-errors')
            ?.addEventListener('click', errorSearchHandler);
        document.getElementById('error-search-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') errorSearchHandler();
        });

        // Errors Pagination
        document.getElementById('error-limit-select')?.addEventListener('change', (e) => {
            this.state.pagination.errors.limit = parseInt(
                /** @type {HTMLSelectElement} */ (e.target).value
            );
            this.state.pagination.errors.page = 1;
            this.logs.loadErrors();
        });

        // Audit Log Actions
        document
            .getElementById('btn-refresh-audit')
            ?.addEventListener('click', () => this.audit.loadAuditLogs());
        document.getElementById('audit-limit-select')?.addEventListener('change', (e) => {
            this.state.pagination.audit.limit = parseInt(
                /** @type {HTMLSelectElement} */ (e.target).value
            );
            this.audit.loadAuditLogs(1);
        });

        // Global Action Handler
        // @ts-ignore
        window.adminAction = (action, id) => {
            if (action === 'user') this.users.showUserDetail(id);
            if (action === 'gift') this.users.showGiftShield(id);
            if (action === 'viewSession') this.logs.viewSessionLogs(id);
            if (action === 'viewError') this.logs.viewErrorDetail(id);
            if (action === 'deleteLog') this.logs.deleteLog(id);
        };

        // Project Switcher
        document.getElementById('project-switch')?.addEventListener('change', (e) => {
            const projectId = /** @type {HTMLSelectElement} */ (e.target).value;
            this.switchProject(projectId);
        });
    }

    initClient(projectId) {
        const config = PROJECTS[projectId];
        if (!config) return;

        try {
            this.state.client = createClient(config.url, config.key);
            this.state.currentProjectId = projectId;
        } catch (e) {
            console.error('Supabase Init Error:', e);
            alert(`${config.name} 프로젝트 초기화에 실패했습니다.`);
        }
    }

    handleTableSort(tableId, field) {
        let filterTarget = null;
        let loadFunc = null;

        if (tableId === 'users-table') {
            filterTarget = this.state.filters.users;
            loadFunc = () => this.users.loadUsers(1);
        } else if (tableId === 'logs-table') {
            filterTarget = this.state.filters.logs;
            loadFunc = () => this.logs.loadLogs();
        } else if (tableId === 'errors-table') {
            filterTarget = this.state.filters.errors;
            loadFunc = () => this.logs.loadErrors();
        }

        if (filterTarget && loadFunc) {
            if (filterTarget.sort.field === field) {
                filterTarget.sort.direction =
                    filterTarget.sort.direction === 'asc' ? 'desc' : 'asc';
            } else {
                filterTarget.sort.field = field;
                filterTarget.sort.direction = 'desc';
            }
            this.updateSortIcons(tableId, field, filterTarget.sort.direction);
            loadFunc();
        }
    }

    updateSortIcons(tableId, activeField, direction) {
        const table = document.getElementById(tableId);
        if (!table) return;

        table.querySelectorAll('th.sortable').forEach((th) => {
            th.classList.remove('asc', 'desc');
            if (th.getAttribute('data-sort') === activeField) {
                th.classList.add(direction);
            }
        });
    }

    async switchProject(projectId) {
        if (this.state.currentProjectId === projectId) return;

        console.log(`> Switching to project: ${projectId}`);
        document.getElementById('loading-overlay').classList.remove('hidden');

        // 클라이언트 재초기화
        this.initClient(projectId);

        // 하위 매니저들의 클라이언트 업데이트
        this.dashboard.client = this.state.client;
        this.users.client = this.state.client;
        this.logs.client = this.state.client;
        this.audit.client = this.state.client;

        // 권한 다시 체크 (다른 프로젝트이므로 세션이 없을 수 있음)
        await this.checkAuth();

        // 탭 로딩
        if (this.state.currentUser) {
            this.switchTab(this.state.currentTab);
        }

        document.getElementById('loading-overlay').classList.add('hidden');
    }

    showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.innerHTML = `
            <i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-exclamation-circle'}"></i>
            <span>${message}</span>
        `;
        container.appendChild(toast);

        // 3초 후 제거
        setTimeout(() => {
            toast.remove();
        }, 3000);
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
            data: { session }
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
            options: { redirectTo: window.location.href }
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
        else if (tabName === 'errors') this.logs.loadErrors();
        else if (tabName === 'audit') this.audit.loadAuditLogs();
    }
}

// Start App
new AdminApp();

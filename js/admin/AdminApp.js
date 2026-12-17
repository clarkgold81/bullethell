import CONFIG from '../config/Config.js';
// @ts-ignore
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { Sidebar } from './Sidebar.js';
import { DashboardManager } from './DashboardManager.js';
import { UserManager } from './UserManager.js';
import { LogManager } from './LogManager.js';
import { AccessManager } from './AccessManager.js';
import { AuditManager } from './AuditManager.js';
import { DailyManager } from './DailyManager.js';
import BaseSingleton from '../core/BaseSingleton.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';
import AdminContext from './AdminContext.js';
import { persistenceService } from '../services/PersistenceService.js';
import STORAGE_KEYS from '../utils/StorageKeys.js';

// --- CONFIG ---

// --- CORE APP ---
export class AdminApp extends BaseSingleton {
    constructor() {
        const instance = super();
        if (AdminApp.instance && AdminApp.instance !== this) {
            return AdminApp.instance;
        }

        if (this.booted) return this;

        this.logger = LoggerFactory.create('AdminApp');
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
                users: { page: 1, limit: 15, total: 0 },
                logs: { page: 1, limit: 15 },
                access: { page: 1, limit: 15 },
                errors: { page: 1, limit: 15 },
                audit: { page: 1, limit: 15 }
            },
            globalPlatform: 'all',
            filters: {
                dateRange: { start: null, end: null },
                users: { search: '', sort: { field: 'created_at', direction: 'desc' } },
                logs: {
                    search: '',
                    category: 'user_name',
                    type: 'all',
                    sort: { field: 'created_at', direction: 'desc' }
                },
                errors: { search: '', sort: { field: 'created_at', direction: 'desc' } },
                access: { search: '', category: 'user_name' }
            }
        };

        // @ts-ignore
        window.adminApp = this; // 전역 접근 허용
        this.init();
    }

    async init() {
        if (this.booted) return;
        this.booted = true;
        this.logger.log('Admin System Booting...');

        // 1. Supabase Init
        this.initClient();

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
        this.access = new AccessManager(this);
        this.audit = new AuditManager(this);
        this.daily = new DailyManager(this);

        // 5. Event Listeners
        this.bindEvents();

        // 6. Auth Check
        await this.checkAuth();

        // 7. Hide Loading
        const loadingOverlay = document.getElementById('loading-overlay');
        if (loadingOverlay) loadingOverlay.classList.add('hidden');
    }

    async loadTemplates() {
        const tabs = ['dashboard', 'users', 'logs', 'access', 'errors', 'audit', 'daily'];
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
                this.logger.error(`Template loading error (${tab}):`, err);
            }
        });
        await Promise.all(promises);
    }

    bindEvents() {
        // Login
        document.getElementById('btn-login')?.addEventListener('click', () => this.login());

        // Platform Selector
        const platSelect = document.getElementById('platform-selector');
        if (platSelect && !platSelect.dataset.bound) {
            platSelect.addEventListener('change', (e) => {
                this.state.globalPlatform = /** @type {HTMLSelectElement} */ (e.target).value;
                this.refreshCurrentTab();
            });
            // @ts-ignore
            platSelect.dataset.bound = 'true';
        }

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

        // Log Type Filter
        document.getElementById('log-type-filter')?.addEventListener('change', (e) => {
            this.state.filters.logs.type = /** @type {HTMLSelectElement} */ (e.target).value;
            this.state.pagination.logs.page = 1; // Reset to page 1
            this.logs.loadLogs();
        });

        // Logs Pagination
        document.getElementById('log-limit-select')?.addEventListener('change', (e) => {
            this.state.pagination.logs.limit = parseInt(
                /** @type {HTMLSelectElement} */ (e.target).value
            );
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

        // Access Log Actions
        const accessSearchHandler = () => {
            const category = /** @type {HTMLSelectElement} */ (
                document.getElementById('access-search-category')
            ).value;
            const search = /** @type {HTMLInputElement} */ (
                document.getElementById('access-search-input')
            ).value;

            this.state.filters.access.category = category;
            this.state.filters.access.search = search;
            this.access.loadAccessLogs(1);
        };
        document
            .getElementById('btn-refresh-access')
            ?.addEventListener('click', accessSearchHandler);
        document.getElementById('access-search-input')?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') accessSearchHandler();
        });
        document.getElementById('access-limit-select')?.addEventListener('change', (e) => {
            this.state.pagination.access.limit = parseInt(
                /** @type {HTMLSelectElement} */ (e.target).value
            );
            this.state.pagination.access.page = 1;
            this.access.loadAccessLogs(1);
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

            if (action === 'viewSession') this.logs.viewSessionLogs(id);
            if (action === 'viewError') this.logs.viewErrorDetail(id);
            if (action === 'deleteLog') this.logs.deleteLog(id);
            if (action === 'deleteAccess') this.access.deleteAccess(id);
        };
    }

    initClient() {
        try {
            this.state.client = createClient(CONFIG.supabase.url, CONFIG.supabase.anonKey);
        } catch (e) {
            console.error('Supabase Init Error:', e);
            alert(`프로젝트 초기화에 실패했습니다.`);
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

    refreshCurrentTab() {
        const activeTab = document.querySelector('.nav-btn.active')?.getAttribute('data-tab');
        this.logger.log(`Refreshing tab: ${activeTab} with platform: ${this.state.globalPlatform}`);

        switch (activeTab) {
            case 'dashboard':
                this.dashboard.loadDashboard();
                break;
            case 'users':
                this.users.loadUsers(1);
                break;
            case 'logs':
                this.logs.loadLogs();
                break;
            case 'access':
                this.access.loadAccessLogs();
                break;
            case 'errors':
                this.logs.loadErrors();
                break;
            case 'audit':
                this.audit.loadAuditLogs();
                break;
            case 'daily':
                this.daily.load();
                break;
        }
    }

    // --- AUTHENTICATION ---
    async checkAuth() {
        const bypassVal = persistenceService.getItem(STORAGE_KEYS.ADMIN_BYPASS);
        const isLocal = window.location.hostname === 'localhost' ||
            window.location.hostname === '127.0.0.1' ||
            window.location.hostname.startsWith('192.168.');

        if (isLocal && (bypassVal === true || bypassVal === 'true')) {
            this.onLoginSuccess({ email: 'dev@localhost', id: 'dev_user' });
            return;
        }

        const {
            data: { session }
        } = await this.state.client.auth.getSession();
        if (session?.user) {
            const { data: isAdmin, error } = await this.state.client.rpc('is_log_admin');
            if (error || isAdmin !== true) {
                this.logger.warn('[Admin] Access denied:', error || 'not an administrator');
                await this.state.client.auth.signOut();
                this.showLogin();
            } else {
                // @ts-ignore
                this.onLoginSuccess(session.user);
            }
        } else {
            this.showLogin();
        }

        this.state.client.auth.onAuthStateChange(async (_event, session) => {
            if (!session?.user) {
                this.showLogin();
                return;
            }
            const { data: isAdmin, error } = await this.state.client.rpc('is_log_admin');
            if (error || isAdmin !== true) {
                await this.state.client.auth.signOut();
                this.showLogin();
                return;
            }
            this.onLoginSuccess(session.user);
        });
    }

    async login() {
        const { error } = await this.state.client.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: window.location.origin + window.location.pathname }
        });
        if (error) alert('로그인 실패: ' + error.message);
    }

    async logout() {
        persistenceService.setItem(STORAGE_KEYS.ADMIN_BYPASS, null);
        await this.state.client.auth.signOut();
        window.location.reload();
    }

    showLogin() {
        const authContainer = document.getElementById('auth-container');
        if (authContainer) authContainer.classList.remove('hidden');
        const adminContainer = document.getElementById('admin-container');
        if (adminContainer) adminContainer.classList.add('hidden');

        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            let bypassBtn = document.getElementById('btn-dev-bypass');
            if (!bypassBtn) {
                bypassBtn = document.createElement('button');
                bypassBtn.id = 'btn-dev-bypass';
                bypassBtn.className = 'btn-secondary';
                bypassBtn.style.marginTop = '12px';
                bypassBtn.style.width = '100%';
                bypassBtn.textContent = '개발자 우회 (로컬 전용)';
                bypassBtn.addEventListener('click', () => {
                    persistenceService.setItem(STORAGE_KEYS.ADMIN_BYPASS, 'true');
                    window.location.reload();
                });
                const loginCard = document.querySelector('.login-card') || document.querySelector('.login-box');
                if (loginCard) {
                    loginCard.appendChild(bypassBtn);
                }
            }
        }
    }

    onLoginSuccess(user) {
        if (this.state.currentUser && this.state.currentUser.id === user.id) return;
        this.logger.log(`Login Success: ${user.email}`);

        this.state.currentUser = user;
        document.getElementById('auth-container').classList.add('hidden');
        document.getElementById('admin-container').classList.remove('hidden');
        this.sidebar.setAdminEmail(user.email);

        this.dashboard.loadDashboard();
        this.users.loadUsers();
        this.logs.loadLogs();
        this.access.loadAccessLogs();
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
        else if (tabName === 'access') this.access.loadAccessLogs();
        else if (tabName === 'errors') this.logs.loadErrors();
        else if (tabName === 'audit') this.audit.loadAuditLogs();
        else if (tabName === 'daily') this.daily.load();
    }
}

/**
 * 페이지네이션 UI 업데이트 유틸리티 (Global)
 */
// @ts-ignore
window.updatePaginationUI = function (suffix, page, limit, count, onPageChange) {
    const pageNumbersContainer = document.getElementById(`page-numbers-${suffix}`);
    const totalItemsSpan = document.getElementById(`page-info-${suffix}`);
    const prevBtn = /** @type {HTMLButtonElement} */ (
        document.getElementById(`btn-prev-${suffix}`)
    );
    const nextBtn = /** @type {HTMLButtonElement} */ (
        document.getElementById(`btn-next-${suffix}`)
    );

    if (pageNumbersContainer) {
        pageNumbersContainer.innerHTML = '';
        const totalPages = Math.ceil((count || 0) / limit) || 1;

        let startPage = Math.max(1, page - 2);
        let endPage = Math.min(totalPages, startPage + 4);
        if (endPage - startPage < 4) startPage = Math.max(1, endPage - 4);

        for (let i = startPage; i <= endPage; i++) {
            const btn = document.createElement('button');
            btn.innerText = i.toString();
            if (i === page) btn.classList.add('active');
            btn.onclick = () => onPageChange(i);
            pageNumbersContainer.appendChild(btn);
        }

        if (totalItemsSpan) {
            totalItemsSpan.innerText = `Total: ${count?.toLocaleString() || 0}`;
        }
    }

    if (prevBtn) {
        prevBtn.disabled = page <= 1;
        prevBtn.onclick = () => onPageChange(page - 1);
    }
    if (nextBtn) {
        nextBtn.disabled = page * limit >= (count || 0);
        nextBtn.onclick = () => onPageChange(page + 1);
    }
};

// Start App
new AdminApp();

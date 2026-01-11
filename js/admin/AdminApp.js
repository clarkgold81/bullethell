/**
 * AdminApp.js
 * 관리자 페이지 메인 애플리케이션 클래스
 *
 * BaseSingleton을 상속받아 싱글톤으로 관리되며,
 * 전체 어드민 시스템의 상태 제어 및 컴포넌트 조율을 담당합니다.
 */
import { gsap } from 'gsap';
import { Logger } from '../utils/Logger.js';
import BaseSingleton from '../core/BaseSingleton.js';
import { Sidebar } from './Sidebar.js';
import { DashboardManager } from './DashboardManager.js';
import { UserManager } from './UserManager.js';
import { LogManager } from './LogManager.js';
import { AccessManager } from './AccessManager.js';
import { AuditManager } from './AuditManager.js';

export class AdminApp extends BaseSingleton {
    constructor() {
        super();
        // BaseSingleton이 이미 AdminApp.instance를 반환했을 수 있음
        if (this.initialized) return AdminApp.instance;

        this.logger = new Logger('AdminApp');

        // 초기 상태 구성
        this.state = {
            client: null,
            currentUser: null,
            currentTab: 'dashboard',
            globalPlatform: 'all',
            filters: {
                users: {
                    search: '',
                    sort: { field: 'updated_at', direction: 'desc' },
                    showTestUsers: false
                },
                logs: {
                    search: '',
                    category: 'user_name',
                    type: 'all',
                    sort: { field: 'created_at', direction: 'desc' }
                },
                errors: { search: '', sort: { field: 'created_at', direction: 'desc' } },
                access: { search: '', category: 'user_name' },
                audit: { search: '' },
                dateRange: { start: this.getYesterdayISO(), end: this.getTodayISO() }
            },
            pagination: {
                users: { page: 1, limit: 15 },
                logs: { page: 1, limit: 15 },
                errors: { page: 1, limit: 15 },
                access: { page: 1, limit: 15 },
                audit: { page: 1, limit: 15 }
            },
            auditLogs: []
        };

        this.initManagers();
        this.bindGlobalActions();

        this.initialized = true;
        this.logger.log('AdminApp Initialized');
    }

    initManagers() {
        this.sidebar = new Sidebar(this);
        this.dashboard = new DashboardManager(this);
        this.users = new UserManager(this);
        this.logs = new LogManager(this);
        this.access = new AccessManager(this);
        this.audit = new AuditManager(this);
    }

    /**
     * 외부(window 등)에서 호출 가능한 액션 바인딩
     */
    bindGlobalActions() {
        // @ts-ignore
        window.adminAction = (action, ...args) => {
            this.logger.log(`Action triggered: ${action}`, args);
            switch (action) {
                case 'user':
                    this.users.showUserDetail(args[0]);
                    break;
                case 'gift':
                    this.users.showGiftShield(args[0]);
                    break;
                case 'deleteUser':
                    this.users.deleteUser(args[0]);
                    break;
                case 'deleteLog':
                    this.logs.deleteLog(args[0]);
                    break;
                case 'deleteAccess':
                    this.access.deleteAccess(args[0]);
                    break;
                case 'viewSession':
                    this.logs.viewSessionLogs(args[0]);
                    break;
                case 'viewError':
                    this.logs.viewErrorDetail(args[0]);
                    break;
            }
        };

        // 전역 페이지네이션 UI 업데이트 함수 브릿지
        // @ts-ignore
        window.updatePaginationUI = (type, page, limit, total, callback) => {
            const containerId = `${type}-pagination`;
            const container = document.getElementById(containerId);
            if (!container) return;

            const totalPages = Math.ceil(total / limit);
            container.innerHTML = `
                <button class="neon-btn small" ${page <= 1 ? 'disabled' : ''} onclick="window.paginationBtn('${type}', ${page - 1})">Prev</button>
                <span style="color:#888; margin:0 10px;">Page ${page} / ${totalPages} (${total})</span>
                <button class="neon-btn small" ${page >= totalPages ? 'disabled' : ''} onclick="window.paginationBtn('${type}', ${page + 1})">Next</button>
            `;
            // @ts-ignore
            window[`${type}PaginationCallback`] = callback;
        };

        // @ts-ignore
        window.paginationBtn = (type, newPage) => {
            // @ts-ignore
            const cb = window[`${type}PaginationCallback`];
            if (cb) cb(newPage);
        };
    }

    /**
     * 탭 전환
     * @param {string} tabId
     */
    async switchTab(tabId) {
        if (this.state.currentTab === tabId) return;

        this.logger.log(`Switching tab to: ${tabId}`);

        // UI 처리
        const oldSection = document.getElementById(`section-${this.state.currentTab}`);
        const newSection = document.getElementById(`section-${tabId}`);

        if (oldSection) oldSection.classList.add('hidden');
        if (newSection) newSection.classList.remove('hidden');

        this.state.currentTab = tabId;
        this.sidebar.updateActiveTab(tabId);

        // 데이터 로드
        this.loadTabData(tabId);
    }

    async loadTabData(tabId) {
        switch (tabId) {
            case 'dashboard':
                await this.dashboard.loadDashboard();
                break;
            case 'users':
                await this.users.loadUsers();
                break;
            case 'logs':
                await this.logs.loadLogs();
                break;
            case 'access':
                await this.access.loadAccessLogs();
                break;
            case 'errors':
                await this.logs.loadErrors();
                break;
            case 'audit':
                await this.audit.loadAuditLogs();
                break;
        }
    }

    getYesterdayISO() {
        const d = new Date();
        d.setDate(d.getDate() - 1);
        return d.toISOString().split('T')[0];
    }

    getTodayISO() {
        return new Date().toISOString().split('T')[0];
    }

    async logout() {
        this.logger.log('Logging out...');
        if (this.state.client) {
            await this.state.client.auth.signOut();
        }
        window.location.reload();
    }
}

// 자동 생성 방지 및 명시적 인스턴스화 지원
export default AdminApp;

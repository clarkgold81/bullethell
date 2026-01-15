/**
 * Sidebar.js
 * 관리자 코드 분리: 사이드바 컴포넌트
 * 탭 전환 및 관리자 정보 표시를 담당합니다.
 */
import BaseComponent from '../ui/BaseComponent.js';

export class Sidebar extends BaseComponent {
    /**
     * @param {any} adminApp - AdminApp 메인 인스턴스 (상호작용용)
     */
    constructor(adminApp) {
        super('admin-sidebar');
        this.app = adminApp;

        // BaseComponent.mount()가 bindEvents를 호출하므로 여기서 명시적 호출 제거 가능
        // 하지만 기존 로직 유지를 위해 수동 mount() 호출
        this.mount();
    }

    /**
     * 사이드바 관련 이벤트 바인딩
     */
    bindEvents() {
        this.navButtons = document.querySelectorAll('.nav-btn');
        this.adminEmailEl = document.getElementById('admin-email');
        this.logoutBtn = document.getElementById('btn-logout');
        this.menuToggleBtn = document.getElementById('menu-toggle');
        this.sidebarEl = document.getElementById('admin-sidebar');

        // 오버레이 생성 (모바일용)
        this.createOverlay();

        // 탭 메뉴 버튼 클릭 이벤트
        this.navButtons.forEach((btn) => {
            btn.addEventListener('click', (e) => {
                const tab = /** @type {HTMLElement} */ (e.currentTarget).dataset.tab;
                if (tab) {
                    this.app.switchTab(tab);
                    // 모바일에서는 탭 전환 후 사이드바 닫기
                    if (window.innerWidth <= 768) {
                        this.toggleSidebar(false);
                    }
                }
            });
        });

        // 메뉴 토글 버튼 이벤트
        this.menuToggleBtn?.addEventListener('click', () => {
            this.toggleSidebar();
        });

        // 오버레이 클릭 시 사이드바 닫기
        this.overlayEl?.addEventListener('click', () => {
            this.toggleSidebar(false);
        });

        // 로그아웃 버튼 이벤트
        this.logoutBtn?.addEventListener('click', () => {
            this.app.logout();
        });
    }

    /**
     * 모바일용 오버레이 생성
     */
    createOverlay() {
        if (document.querySelector('.sidebar-overlay')) return;
        this.overlayEl = document.createElement('div');
        this.overlayEl.className = 'sidebar-overlay';
        document.body.appendChild(this.overlayEl);
    }

    /**
     * 사이드바 토글
     * @param {boolean} [force] - 강제 상태 지정
     */
    toggleSidebar(force) {
        if (!this.sidebarEl || !this.overlayEl) return;
        const isActive = force !== undefined ? force : !this.sidebarEl.classList.contains('active');
        this.sidebarEl.classList.toggle('active', isActive);
        this.overlayEl.classList.toggle('active', isActive);

        // 아이콘 변경 (옵션)
        const icon = this.menuToggleBtn?.querySelector('i');
        if (icon) {
            icon.className = isActive ? 'fas fa-times' : 'fas fa-bars';
        }
    }

    /**
     * 현재 활성화된 탭 UI 업데이트 (Active 클래스 관리)
     * @param {string} tabName
     */
    updateActiveTab(tabName) {
        this.navButtons.forEach((btn) => {
            const el = /** @type {HTMLElement} */ (btn);
            el.classList.toggle('active', el.dataset.tab === tabName);
        });
    }

    /**
     * 상단에 표시되는 관리자 이메일 설정
     * @param {string} email
     */
    setAdminEmail(email) {
        if (this.adminEmailEl) {
            this.adminEmailEl.textContent = email;
        }
    }
}

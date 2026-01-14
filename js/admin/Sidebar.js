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

        // 탭 메뉴 버튼 클릭 이벤트
        this.navButtons.forEach((btn) => {
            btn.addEventListener('click', (e) => {
                const tab = /** @type {HTMLElement} */ (e.currentTarget).dataset.tab;
                if (tab) {
                    this.app.switchTab(tab);
                }
            });
        });

        // 로그아웃 버튼 이벤트
        this.logoutBtn?.addEventListener('click', () => {
            this.app.logout();
        });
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

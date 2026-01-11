/**
 * Sidebar.js
 * 관리자 사이드바 컴포넌트
 *
 * BaseComponent를 상속받아 표준화된 UI 구성 요소 기능을 제공합니다.
 * 탭 전환 및 관리자 정보 표시를 담당합니다.
 */
import BaseComponent from '../ui/BaseComponent.js';

export class Sidebar extends BaseComponent {
    /**
     * @param {any} adminApp - AdminApp 메인 인스턴스 (상호작용용)
     */
    constructor(adminApp) {
        super('Sidebar');
        this.app = adminApp;
        this.navButtons = document.querySelectorAll('.nav-btn');
        this.adminEmailEl = document.getElementById('admin-email');
        this.logoutBtn = document.getElementById('btn-logout');

        this.bindEvents();
    }

    /**
     * 사이드바 관련 이벤트 바인딩
     */
    bindEvents() {
        this.logger.log('Binding sidebar events');

        // 탭 메뉴 버튼 클릭 이벤트
        this.navButtons.forEach((btn) => {
            btn.addEventListener('click', (e) => {
                const tab = /** @type {HTMLElement} */ (e.currentTarget).dataset.tab;
                if (tab) {
                    this.logger.log(`Tab switched to: ${tab}`);
                    this.app.switchTab(tab);
                }
            });
        });

        // 로그아웃 버튼 이벤트
        this.logoutBtn?.addEventListener('click', () => {
            this.logger.log('Logout button clicked');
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

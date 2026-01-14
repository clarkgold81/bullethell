import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Sidebar } from '../../../js/admin/Sidebar.js';
import BaseComponent from '../../../js/ui/BaseComponent.js';

// AdminApp 모킹
const mockAdminApp = {
    switchTab: vi.fn(),
    logout: vi.fn()
};

describe('Sidebar Refactoring', () => {
    let sidebar;

    beforeEach(() => {
        vi.clearAllMocks();

        // DOM 요소 모킹
        document.body.innerHTML = `
            <div id="admin-sidebar">
                <button class="nav-btn" data-tab="dashboard"></button>
                <div id="admin-email"></div>
                <button id="btn-logout"></button>
            </div>
        `;

        sidebar = new Sidebar(mockAdminApp);
    });

    it('BaseComponent를 상속받아야 한다', () => {
        expect(sidebar).toBeInstanceOf(BaseComponent);
    });

    it('생성 시 Logger가 올바르게 초기화되어야 한다', () => {
        expect(sidebar.logger).toBeDefined();
    });

    it('탭 버튼 클릭 시 AdminApp의 switchTab을 호출해야 한다', () => {
        const btn = document.querySelector('.nav-btn');
        btn.click();
        expect(mockAdminApp.switchTab).toHaveBeenCalledWith('dashboard');
    });
});

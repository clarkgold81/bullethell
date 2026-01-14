import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminApp } from '../../../js/admin/AdminApp.js';
import BaseSingleton from '../../../js/core/BaseSingleton.js';

describe('AdminApp Refactoring', () => {
    let adminApp;

    beforeEach(() => {
        vi.clearAllMocks();

        // DOM 요소 모킹
        document.body.innerHTML = `
            <div id="admin-email"></div>
            <button id="btn-logout"></button>
            <div id="stat-total-users"></div>
            <canvas id="chart-dau"></canvas>
            <table id="users-table"><tbody></tbody></table>
            <div id="modal-overlay" class="hidden"><div class="modal"></div></div>
            <div id="loading-overlay" class="hidden"></div>
            <div id="platform-selector"></div>
            <div id="tab-dashboard"></div>
            <div id="tab-users"></div>
            <div id="tab-logs"></div>
            <div id="tab-access"></div>
            <div id="tab-errors"></div>
            <div id="tab-audit"></div>
            <div id="toast-container"></div>
            <div id="auth-container" class="hidden"></div>
            <div id="admin-container" class="hidden"></div>
        `;

        // fetch 모킹 (템플릿 로딩 방지)
        global.fetch = vi.fn().mockResolvedValue({
            ok: true,
            text: () => Promise.resolve('<div>Mock Template</div>')
        });

        // 싱글톤 초기화
        // @ts-ignore
        AdminApp.instance = null;
        adminApp = new AdminApp();
    });

    it('BaseSingleton을 상속받아야 한다', () => {
        expect(adminApp).toBeInstanceOf(BaseSingleton);
    });

    it('싱글톤 인스턴스로 관리되어야 한다', () => {
        const instance1 = new AdminApp();
        const instance2 = new AdminApp();
        expect(instance1).toBe(instance2);
    });

    it('생성 시 Logger가 올바르게 초기화되어야 한다', () => {
        expect(adminApp.logger).toBeDefined();
    });

    it('AdminContext를 통해 초기 상태를 구성해야 한다', () => {
        expect(adminApp.state).toBeDefined();
        // AdminContext에서 정의한 Pagination 구조 등을 체크할 수 있음
    });
});

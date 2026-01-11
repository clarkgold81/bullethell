import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UserManager } from '../../../js/admin/UserManager.js';
import BaseManager from '../../../js/core/BaseManager.js';

// AdminApp 모킹
const mockAdminApp = {
    state: {
        client: {
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            or: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 }),
            single: vi.fn().mockResolvedValue({ data: {}, error: null })
        },
        pagination: {
            users: { page: 1, limit: 15 }
        },
        filters: {
            users: {
                search: '',
                sort: { field: 'updated_at', direction: 'desc' },
                showTestUsers: false
            }
        },
        globalPlatform: 'all'
    }
};

describe('UserManager Refactoring', () => {
    let userManager;

    beforeEach(() => {
        vi.clearAllMocks();
        userManager = new UserManager(mockAdminApp);
    });

    it('BaseManager를 상속받아야 한다', () => {
        expect(userManager).toBeInstanceOf(BaseManager);
    });

    it('loadUsers 호출 시 this.logger.log를 사용해야 한다', async () => {
        const logSpy = vi.spyOn(userManager.logger, 'log');

        // DOM 요소 모킹
        document.body.innerHTML = '<table id="users-table"><tbody></tbody></table>';

        await userManager.loadUsers(1);
        expect(logSpy).toHaveBeenCalled();
    });

    it('showUserDetail 호출 시 에러가 발생하면 this.logger.error를 사용해야 한다', async () => {
        const errorSpy = vi.spyOn(userManager.logger, 'error');
        mockAdminApp.state.client.single.mockResolvedValueOnce({
            data: null,
            error: { message: 'Fetch Failed' }
        });

        // DOM 요소 모킹 (로딩 오버레이)
        document.body.innerHTML = '<div id="loading-overlay"></div>';

        await userManager.showUserDetail('user123');
        expect(errorSpy).toHaveBeenCalled();
    });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AccessManager } from '../../../js/admin/AccessManager.js';
import BaseManager from '../../../js/core/BaseManager.js';

// AdminApp 모킹
const mockAdminApp = {
    state: {
        client: {
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            filter: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
        },
        pagination: {
            access: { limit: 15, page: 1 }
        },
        filters: {
            access: { search: '', category: 'user_name' }
        },
        globalPlatform: 'all'
    }
};

describe('AccessManager Refactoring', () => {
    let accessManager;

    beforeEach(() => {
        vi.clearAllMocks();
        accessManager = new AccessManager(mockAdminApp);
    });

    it('BaseManager를 상속받아야 한다', () => {
        expect(accessManager).toBeInstanceOf(BaseManager);
    });

    it('생성 시 Logger가 올바르게 초기화되어야 한다', () => {
        expect(accessManager.logger).toBeDefined();
        // Logger는 내부적으로 클래스명을 가지고 있어야 함
    });

    it('loadAccessLogs 호출 시 console.log 대신 this.logger.log를 사용해야 한다', async () => {
        const logSpy = vi.spyOn(accessManager.logger, 'log');

        // DOM 요소 모킹 (테이블 바디)
        document.body.innerHTML = '<table id="access-table"><tbody></tbody></table>';

        await accessManager.loadAccessLogs(1);

        expect(logSpy).toHaveBeenCalled();
    });
});

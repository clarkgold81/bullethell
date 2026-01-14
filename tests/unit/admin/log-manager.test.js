import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LogManager } from '../../../js/admin/LogManager.js';
import BaseManager from '../../../js/core/BaseManager.js';

// AdminApp 모킹
const mockAdminApp = {
    state: {
        client: {
            from: vi.fn().mockReturnThis(),
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            neq: vi.fn().mockReturnThis(),
            not: vi.fn().mockReturnThis(),
            ilike: vi.fn().mockReturnThis(),
            filter: vi.fn().mockReturnThis(),
            or: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
        },
        pagination: {
            logs: { page: 1, limit: 15 },
            errors: { page: 1, limit: 15 }
        },
        filters: {
            logs: {
                search: '',
                category: 'user_name',
                type: 'all',
                sort: { field: 'created_at', direction: 'desc' }
            },
            errors: { search: '', sort: { field: 'created_at', direction: 'desc' } }
        },
        globalPlatform: 'all'
    }
};

describe('LogManager Refactoring', () => {
    let logManager;

    beforeEach(() => {
        vi.clearAllMocks();
        // @ts-ignore
        LogManager.instance = null;
        logManager = new LogManager(mockAdminApp);
    });

    it('BaseManager를 상속받아야 한다', () => {
        expect(logManager).toBeInstanceOf(BaseManager);
    });

    it('loadLogs 호출 시 this.logger.log를 사용해야 한다', async () => {
        const logSpy = vi.spyOn(logManager.logger, 'log');

        // DOM 요소 모킹
        document.body.innerHTML = '<table id="logs-table"><tbody></tbody></table>';

        await logManager.loadLogs();
        expect(logSpy).toHaveBeenCalled();
    });

    it('loadErrors 호출 시 this.logger.log를 사용해야 한다', async () => {
        const logSpy = vi.spyOn(logManager.logger, 'log');

        // DOM 요소 모킹
        document.body.innerHTML = '<table><tbody id="errors-table-body"></tbody></table>';

        await logManager.loadErrors();
        expect(logSpy).toHaveBeenCalled();
    });
});

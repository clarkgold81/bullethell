import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuditManager } from '../../../js/admin/AuditManager.js';
import BaseManager from '../../../js/core/BaseManager.js';

// AdminApp 모킹
const mockAdminApp = {
    state: {
        client: {
            from: vi.fn().mockReturnThis(),
            insert: vi.fn().mockResolvedValue({ error: null }),
            select: vi.fn().mockReturnThis(),
            order: vi.fn().mockReturnThis(),
            range: vi.fn().mockResolvedValue({ data: [], error: null, count: 0 })
        },
        currentUser: { email: 'admin@test.com' },
        pagination: {
            audit: { limit: 15, page: 1 }
        },
        auditLogs: [],
        globalPlatform: 'all'
    }
};

describe('AuditManager Refactoring', () => {
    let auditManager;

    beforeEach(() => {
        vi.clearAllMocks();
        // @ts-ignore
        AuditManager.instance = null;
        auditManager = new AuditManager(mockAdminApp);
    });

    it('BaseManager를 상속받아야 한다', () => {
        expect(auditManager).toBeInstanceOf(BaseManager);
    });

    it('logAdminAction 호출 시 console.log 대신 this.logger.log를 사용해야 한다', async () => {
        const logSpy = vi.spyOn(auditManager.logger, 'log');
        await auditManager.logAdminAction('TEST_ACTION', 'user123', {});
        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('TEST_ACTION'));
    });

    it('loadAuditLogs 호출 시 에러가 발생하면 this.logger.error를 사용해야 한다', async () => {
        const errorSpy = vi.spyOn(auditManager.logger, 'error');
        mockAdminApp.state.client.range.mockResolvedValueOnce({
            data: null,
            error: { message: 'DB Error' }
        });

        // DOM 요소 모킹
        document.body.innerHTML = '<table id="audit-table-body"></table>';

        await auditManager.loadAuditLogs(1);
        expect(errorSpy).toHaveBeenCalled();
    });
});

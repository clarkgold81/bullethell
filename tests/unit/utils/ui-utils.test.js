import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UIUtils } from '../../../js/utils/UIUtils.js';

describe('UIUtils Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        const uiUtils = new UIUtils();
        expect(uiUtils.logger).toBeDefined();
        expect(uiUtils.logger.className).toBe('UIUtils');
    });

    it('엘리먼트 생성 시 Logger.log가 호출되어야 한다 (디버그용)', () => {
        const uiUtils = new UIUtils();
        const logSpy = vi.spyOn(uiUtils.logger, 'log');

        uiUtils.createElement('div', { id: 'test' });

        expect(logSpy).toHaveBeenCalledWith(
            expect.stringContaining('Creating element'),
            expect.any(Object)
        );
    });
});

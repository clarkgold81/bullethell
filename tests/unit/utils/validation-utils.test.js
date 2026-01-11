import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ValidationUtils } from '../../../js/utils/ValidationUtils.js';

describe('ValidationUtils Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        const utils = new ValidationUtils();
        expect(utils.logger).toBeDefined();
        expect(utils.logger.className).toBe('ValidationUtils');
    });

    it('validate가 실패할 경우 Logger.warn을 호출해야 한다', () => {
        const utils = new ValidationUtils();
        const warnSpy = vi.spyOn(utils.logger, 'warn');

        utils.validate(null, 'test', 'Test value is null');

        expect(warnSpy).toHaveBeenCalledWith(
            expect.stringContaining('Validation failed'),
            expect.any(Object)
        );
    });
});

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

    describe('validateUserName', () => {
        let utils;

        beforeEach(() => {
            utils = new ValidationUtils();
        });

        it('정상적인 이름은 valid: true를 반환해야 한다', () => {
            const result = utils.validateUserName('Player1', 'OldName');
            expect(result.valid).toBe(true);
        });

        it('현재 이름과 동일하면 실패해야 한다', () => {
            const result = utils.validateUserName('SameName', 'SameName');
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('현재 이름과 같습니다.');
        });

        it('이름이 너무 짧으면(2자 미만) 실패해야 한다', () => {
            const result = utils.validateUserName('A', 'OldName');
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('2~20글자여야 합니다.');
        });

        it('이름이 너무 길면(20자 초과) 실패해야 한다', () => {
            const longName = 'A'.repeat(21);
            const result = utils.validateUserName(longName, 'OldName');
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('2~20글자여야 합니다.');
        });

        it('특수문자가 포함되면 실패해야 한다', () => {
            const result = utils.validateUserName('User@123', 'OldName');
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('특수문자는 사용할 수 없습니다.');
        });

        it('한글 이름도 허용되어야 한다', () => {
            const result = utils.validateUserName('테스터123', 'OldName');
            expect(result.valid).toBe(true);
        });

        it('공백이 포함된 이름도 허용되어야 한다', () => {
            const result = utils.validateUserName('User Name', 'OldName');
            expect(result.valid).toBe(true);
        });

        it('trim 처리가 되어야 한다', () => {
            const result = utils.validateUserName('  Player1  ', 'OldName');
            expect(result.valid).toBe(true);
        });
    });
});

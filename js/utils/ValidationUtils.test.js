import { describe, test, expect } from 'vitest';
import { validateUserName } from './ValidationUtils.js';

/**
 * ValidationUtils 유닛 테스트
 */
describe('ValidationUtils', () => {
    const mockLocalization = {
        get: (key) => `localized_${key}`
    };

    describe('validateUserName', () => {
        test('정상적인 이름은 통과해야 한다', () => {
            const result = validateUserName('ValidName123', 'OldName', mockLocalization);
            expect(result.valid).toBe(true);
        });

        test('현재 이름과 같으면 실패해야 한다', () => {
            const result = validateUserName('SameName', 'SameName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_same');
        });

        test('2자 미만이면 실패해야 한다', () => {
            const result = validateUserName('A', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });

        test('20자 초과하면 실패해야 한다', () => {
            const longName = 'a'.repeat(21);
            const result = validateUserName(longName, 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });

        test('특수문자가 포함되면 실패해야 한다', () => {
            const result = validateUserName('User@123', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_chars');
        });

        test('한글 이름은 통과해야 한다', () => {
            const result = validateUserName('홍길동', 'OldName', mockLocalization);
            expect(result.valid).toBe(true);
        });

        test('공백만 있는 이름은 trim 후 길이 체크에서 걸려야 한다', () => {
            const result = validateUserName('   ', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });
    });
});

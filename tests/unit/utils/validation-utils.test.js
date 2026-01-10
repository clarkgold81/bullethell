import { describe, test, expect } from 'vitest';
import { validateUserName } from '../../..js/../js/ValidationUtils.js';

/**
 * ValidationUtils ? ë‹› ?ŒìŠ¤??
 */
describe('ValidationUtils', () => {
    const mockLocalization = {
        get: (key) => `localized_${key}`
    };

    describe('validateUserName', () => {
        test('?•ìƒ?ì¸ ?´ë¦„?€ ?µê³¼?´ì•¼ ?œë‹¤', () => {
            const result = validateUserName('ValidName123', 'OldName', mockLocalization);
            expect(result.valid).toBe(true);
        });

        test('?„ìž¬ ?´ë¦„ê³?ê°™ìœ¼ë©??¤íŒ¨?´ì•¼ ?œë‹¤', () => {
            const result = validateUserName('SameName', 'SameName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_same');
        });

        test('2??ë¯¸ë§Œ?´ë©´ ?¤íŒ¨?´ì•¼ ?œë‹¤', () => {
            const result = validateUserName('A', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });

        test('20??ì´ˆê³¼?˜ë©´ ?¤íŒ¨?´ì•¼ ?œë‹¤', () => {
            const longName = 'a'.repeat(21);
            const result = validateUserName(longName, 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });

        test('?¹ìˆ˜ë¬¸ìžê°€ ?¬í•¨?˜ë©´ ?¤íŒ¨?´ì•¼ ?œë‹¤', () => {
            const result = validateUserName('User@123', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_chars');
        });

        test('?œê? ?´ë¦„?€ ?µê³¼?´ì•¼ ?œë‹¤', () => {
            const result = validateUserName('?ê¸¸??, 'OldName', mockLocalization);
            expect(result.valid).toBe(true);
        });

        test('ê³µë°±ë§??ˆëŠ” ?´ë¦„?€ trim ??ê¸¸ì´ ì²´í¬?ì„œ ê±¸ë ¤???œë‹¤', () => {
            const result = validateUserName('   ', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });
    });
});

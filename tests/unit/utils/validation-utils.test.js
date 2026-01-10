import { describe, test, expect, vi } from 'vitest';
import { validateUserName } from '@/utils/ValidationUtils.js';

vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    },
    default: vi.fn().mockImplementation(() => ({
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    }))
}));

/**
 * ValidationUtils 테스트 모듈
 */
describe('ValidationUtils', () => {
    const mockLocalization = {
        get: (key) => "localized_" + key
    };

    describe('validateUserName', () => {
        test('정상적인 닉네임 유효성 검사', () => {
            const result = validateUserName('ValidName123', 'OldName', mockLocalization);
            expect(result.valid).toBe(true);
        });

        test('현재 이름과 동일한 경우', () => {
            const result = validateUserName('SameName', 'SameName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_same');
        });

        test('2자 미만인 경우', () => {
            const result = validateUserName('A', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });

        test('20자 초과인 경우', () => {
            const longName = 'a'.repeat(21);
            const result = validateUserName(longName, 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });

        test('특수문자가 포함된 경우', () => {
            const result = validateUserName('User@123', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_chars');
        });

        test('한글 닉네임 유효성 검사', () => {
            const result = validateUserName('사용자1', 'OldName', mockLocalization);
            expect(result.valid).toBe(true);
        });

        test('공백만 입력된 경우', () => {
            const result = validateUserName('   ', 'OldName', mockLocalization);
            expect(result.valid).toBe(false);
            expect(result.msg).toBe('localized_name_change_error_length');
        });
    });
});
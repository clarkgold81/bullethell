import { Logger } from './Logger.js';

/**
 * ValidationUtils.js
 * 데이터 유효성 검사 유틸리티
 *
 * 클래스 구조로 리팩토링되었으며, 모든 로깅은 표준 Logger를 사용합니다.
 */
export class ValidationUtils {
    constructor() {
        this.logger = new Logger('ValidationUtils');
    }

    /**
     * 사용자 이름 유효성 검사
     * @param {string} name 입력된 이름
     * @param {string} currentName 현재 이름
     * @param {Object} [localization] 다국어 객체
     * @returns {Object} { valid: boolean, msg?: string }
     */
    validateUserName(name, currentName, localization) {
        name = name.trim();

        if (name === currentName) {
            const msg = localization
                ? localization.get('name_change_error_same')
                : '현재 이름과 같습니다.';
            this.logger.warn('User name validation failed: Same as current', { name });
            return { valid: false, msg };
        }

        if (name.length < 2 || name.length > 20) {
            const msg = localization
                ? localization.get('name_change_error_length')
                : '2~20글자여야 합니다.';
            this.logger.warn('User name validation failed: Invalid length', {
                name,
                length: name.length
            });
            return { valid: false, msg };
        }

        // Regex: Unicode Letters, Numbers, and Whitespace
        const regex = /^[\p{L}\p{N}\s]+$/u;
        if (!regex.test(name)) {
            const msg = localization
                ? localization.get('name_change_error_chars')
                : '특수문자는 사용할 수 없습니다.';
            this.logger.warn('User name validation failed: Invalid characters', { name });
            return { valid: false, msg };
        }

        return { valid: true };
    }

    /**
     * 범용 유효성 검사 메서드
     * @param {any} value 검사할 값
     * @param {string} label 로그용 라벨
     * @param {string} errorMsg 에러 메시지
     * @returns {boolean}
     */
    validate(value, label, errorMsg) {
        if (!value) {
            this.logger.warn(`Validation failed for ${label}: ${errorMsg}`, { value });
            return false;
        }
        return true;
    }
}

// 기존 함수형 API 호환성 유지
const defaultInstance = new ValidationUtils();
export const validateUserName = defaultInstance.validateUserName.bind(defaultInstance);

export default ValidationUtils;

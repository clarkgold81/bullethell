/**
 * 사용자 이름 유효성 검사
 * @param {string} name 입력된 이름
 * @param {string} currentName 현재 이름
 * @param {Object} localization 다국어 객체 (메시지 반환용)
 * @returns {Object} 검사 결과
 */
export function validateUserName(name, currentName, localization) {
    name = name.trim();
    if (name === currentName) {
        return {
            valid: false,
            msg: localization ? localization.get('name_change_error_same') : '현재 이름과 같습니다.'
        };
    }
    if (name.length < 2 || name.length > 20) {
        return {
            valid: false,
            msg: localization
                ? localization.get('name_change_error_length')
                : '2~20글자여야 합니다.'
        };
    }
    // Regex: Unicode Letters, Numbers, and Whitespace
    // \p{L}: Any Unicode Letter, \p{N}: Any Unicode Number, \s: Whitespace
    const regex = /^[\p{L}\p{N}\s]+$/u;
    if (!regex.test(name)) {
        return {
            valid: false,
            msg: localization
                ? localization.get('name_change_error_chars')
                : '특수문자는 사용할 수 없습니다.'
        };
    }
    return { valid: true };
}

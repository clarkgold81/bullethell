/**
 * AuthStrategy.js
 * 인증 Strategy Base 인터페이스
 *
 * 플랫폼별 인증 로직을 Strategy 패턴으로 분리합니다.
 */
export class AuthStrategy {
    /**
     * 로그인 수행
     * @returns {Promise<{success: boolean, userId: string}>}
     */
    async login() {
        throw new Error('login() must be implemented by subclass');
    }

    /**
     * 사용자 이름 업데이트
     * @param {string} userId - 사용자 ID
     * @param {string} newName - 새 이름
     * @returns {Promise<boolean>}
     */
    async updateUserName(userId, newName) {
        throw new Error('updateUserName() must be implemented by subclass');
    }

    /**
     * 계정 삭제
     * @param {string} userId - 사용자 ID
     * @returns {Promise<boolean>}
     */
    async deleteAccount(userId) {
        throw new Error('deleteAccount() must be implemented by subclass');
    }
}

export default AuthStrategy;

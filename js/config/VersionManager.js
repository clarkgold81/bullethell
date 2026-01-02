import CONFIG from './Config.js';

/**
 * VersionManager.js
 * 게임의 현재 버전과 로드맵 설정을 비교하여 특정 기능의 활성화 여부를 결정합니다.
 */
export default class VersionManager {
    /**
     * 특정 기능이 현재 버전에서 사용 가능한지 확인합니다.
     * @param {string} featureId Config.features에 정의된 기능 ID
     * @returns {boolean} 기능 활성화 여부
     */
    static isFeatureEnabled(featureId) {
        const currentVersion = CONFIG.version;
        const requiredVersion = CONFIG.features[featureId];

        // 리스트에 없는 기능은 버전 1.0 기본 기능으로 간주하여 항상 활성화
        if (!requiredVersion) return true;

        return this.compareVersions(currentVersion, requiredVersion) >= 0;
    }

    /**
     * 두 버전 문자열을 비교합니다.
     * @param {string} v1 버전 1
     * @param {string} v2 버전 2
     * @returns {number} v1 > v2 이면 1, v1 < v2 이면 -1, 같으면 0
     */
    static compareVersions(v1, v2) {
        const parts1 = v1.split('.').map(Number);
        const parts2 = v2.split('.').map(Number);
        const length = Math.max(parts1.length, parts2.length);

        for (let i = 0; i < length; i++) {
            const num1 = parts1[i] || 0;
            const num2 = parts2[i] || 0;

            if (num1 > num2) return 1;
            if (num1 < num2) return -1;
        }

        return 0;
    }
}

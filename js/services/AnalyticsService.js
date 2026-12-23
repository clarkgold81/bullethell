import CONFIG from '../config/Config.js';
import { graniteEvent } from '@apps-in-toss/web-framework';
import authService from './AuthService.js';

/**
 * AnalyticsService.js
 * 게임 내 모든 분석용 로그 이벤트를 중앙 관리하는 클래스입니다.
 */
export class AnalyticsService {
    /**
     * 모든 분석 로그의 기초가 되는 이벤트 전송 메서드
     * @param {string} eventName 이벤트 이름 (Snake Case 추천)
     * @param {Object} params 추가 속성 데이터
     */
    static logEvent(eventName, params = {}) {
        // 테스트 유저는 로그 제외
        if (authService.isTestUser()) {
            return;
        }

        const isToss = CONFIG.PLATFORM === 'TOSS';

        // 개발 모드에서는 콘솔에 출력하여 확인
        if (import.meta.env.DEV) {
            console.log(`[Analytics][${isToss ? 'TOSS' : 'NONE'}] ${eventName}`, params);
        }

        // Toss 플랫폼 - 프레임워크 이벤트 전송 (그 외 플랫폼은 전송 없음)
        if (isToss) {
            try {
                const globalGraniteEvent = /** @type {any} */ (window).graniteEvent || graniteEvent;
                if (typeof globalGraniteEvent === 'function') {
                    globalGraniteEvent(eventName, params);
                }
            } catch (e) {
                // 에러 방지
            }
        }
    }

    // --- 5. 유저 속성 (User Properties) ---
    // 유저를 그룹화하여 비교 분석하기 위함 (예: 고수 vs 초보)

    /**
     * 유저 속성 설정 (공통)
     * @param {Object} properties { key: value } 형태
     */
    static setUserProperties(properties) {
        // 테스트 유저는 속성 설정 제외
        if (authService.isTestUser()) {
            return;
        }

        // 개발 모드 로깅
        if (import.meta.env.DEV) {
            console.log(`[Analytics][UserProperty]`, properties);
        }
    }
}

const analyticsService = new AnalyticsService();
export { analyticsService };
export default AnalyticsService;

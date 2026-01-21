import CONFIG from '../config/Config.js';
import { AnalyticsEvents } from '../config/Constants.js';
import { graniteEvent } from '@apps-in-toss/web-framework';
import {
    logEvent as firebaseLogEvent,
    setUserProperties as firebaseSetUserProperties
} from 'firebase/analytics';
import { firebaseManager } from '../integrations/firebase/FirebaseManager.js';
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
            console.log(`[Analytics][${isToss ? 'TOSS' : 'FIREBASE'}] ${eventName}`, params);
        }

        if (isToss) {
            // 1. Toss 플랫폼 - 프레임워크 이벤트 전송
            try {
                const globalGraniteEvent = /** @type {any} */ (window).graniteEvent || graniteEvent;
                if (typeof globalGraniteEvent === 'function') {
                    globalGraniteEvent(eventName, params);
                }
            } catch (e) {
                // 에러 방지
            }
        } else {
            // 2. 그 외(Web, Google 등) - Firebase Analytics 전송
            try {
                if (firebaseManager.analytics) {
                    firebaseLogEvent(firebaseManager.analytics, eventName, params);
                }
            } catch (e) {
                // 에러 방지
            }
        }
    }

    /** 이용약관 동의 화면 노출 */
    static logConsentView() {
        this.logEvent(AnalyticsEvents.CONSENT_VIEW);
    }

    /** 이용약관 동의 완료 */
    static logConsentAgree() {
        this.logEvent(AnalyticsEvents.CONSENT_AGREE);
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

        const isToss = CONFIG.PLATFORM === 'TOSS';

        // 개발 모드 로깅
        if (import.meta.env.DEV) {
            console.log(`[Analytics][UserProperty]`, properties);
        }

        if (!isToss) {
            try {
                if (firebaseManager.analytics) {
                    firebaseSetUserProperties(firebaseManager.analytics, properties);
                }
            } catch (e) {
                console.warn('[Analytics] User Property Error:', e);
            }
        }
    }

    /** 유저 랭크 설정 (예: 'gold', 'silver') */
    static setUserRank(rank) {
        this.setUserProperties({ user_rank: rank });
    }

    /** 보유 실드량 구간 설정 (예: '0', '1-5', '5+') */
    static setTotalShields(count) {
        let range = '0';
        if (count > 0 && count <= 5) range = '1-5';
        else if (count > 5 && count <= 20) range = '6-20';
        else if (count > 20) range = '20+';

        this.setUserProperties({
            total_shields: count, // 정확한 수치
            shield_range: range // 분석용 구간
        });
    }

    // --- 6. 에러 추적 ---

    /** 에러 바운더리 (치명적 에러 흐름 파악) */
    static logErrorBoundary(error, componentName = 'unknown') {
        this.logEvent('error_boundary', {
            component_name: componentName,
            error_message: error?.message || 'unknown',
            error_stack: error?.stack?.slice(0, 200) || '' // 스택은 너무 길면 잘림
        });
    }
}

const analyticsService = new AnalyticsService();
export { analyticsService };
export default AnalyticsService;

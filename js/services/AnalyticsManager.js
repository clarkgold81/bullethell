import CONFIG from '../config/Config.js';
import { graniteEvent } from '@apps-in-toss/web-framework';
import { logEvent as firebaseLogEvent } from 'firebase/analytics';
import { firebaseManager } from '../integrations/firebase/FirebaseManager.js';

/**
 * AnalyticsManager.js
 * 게임 내 모든 분석용 로그 이벤트를 중앙 관리하는 클래스입니다.
 */
export class AnalyticsManager {
    /**
     * 모든 분석 로그의 기초가 되는 이벤트 전송 메서드
     * @param {string} eventName 이벤트 이름 (Snake Case 추천)
     * @param {Object} params 추가 속성 데이터
     */
    static logEvent(eventName, params = {}) {
        const isToss = CONFIG.PLATFORM === 'TOSS';

        // 개발 모드에서는 콘솔에 출력하여 확인
        if (import.meta.env.DEV) {
            console.log(`[Analytics][${isToss ? 'TOSS' : 'FIREBASE'}] ${eventName}`, params);
        }

        if (isToss) {
            // 1. Toss 플랫폼 - 프레임워크 이벤트 전송
            try {
                const globalGraniteEvent = /** @type {any} */(window).graniteEvent || graniteEvent;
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

    // --- 1. 유입 및 리텐션 관련 ---

    /** 앱 진입 로깅 */
    static logAppOpen() {
        this.logEvent('app_open');
    }

    /** 로딩 완료 (메인 리소스 로드됨) */
    static logLoadingComplete() {
        this.logEvent('loading_complete');
    }

    /** 약관 동의 팝업 노출 */
    static logConsentView() {
        this.logEvent('consent_view');
    }

    /** 약관 동의 완료 */
    static logConsentAgree() {
        this.logEvent('consent_agree');
    }

    /** 시작 화면(메인) 진입 */
    static logStartScreenView() {
        this.logEvent('start_screen_view');
    }

    /** 유저의 첫 상호작용 (터치/클릭) */
    static logFirstTouch() {
        this.logEvent('first_touch');
    }

    /** 일일 보상 획득 성공 */
    static logDailyRewardClaim(day) {
        this.logEvent('daily_reward_claim', { day });
    }

    // --- 2. 게임 코어 루프 관련 ---

    /** 게임 시작 */
    static logGameStart(isShieldActive) {
        this.logEvent('game_start', {
            is_shield_active: isShieldActive
        });
    }

    /** 게임 오버 (결과 기록) */
    static logGameOver(score, survivalTime, withShield) {
        this.logEvent('game_over', {
            score,
            survival_time: parseFloat(survivalTime.toFixed(2)),
            with_shield: withShield
        });
    }

    /** 부활 시도 */
    static logReviveClick() {
        this.logEvent('revive_click');
    }

    // --- 3. 광고 관련 ---

    /** 광고 요청 시작 */
    static logAdRequest(type, unit) {
        this.logEvent('ad_request', { ad_type: type, ad_unit: unit });
    }

    /** 광고 시청 완료 (보상 지급 시점) */
    static logAdComplete(type, unit) {
        this.logEvent('ad_complete', { ad_type: type, ad_unit: unit });
    }

    // --- 4. 사용자 행동 패턴 ---

    /** 리더보드 오픈 */
    static logLeaderboardOpen() {
        this.logEvent('leaderboard_open');
    }

    /** 이름 변경 시도 */
    static logNameChangeClick() {
        this.logEvent('name_change_click');
    }

    /** 이름 변경 성공 */
    static logNameChangeSuccess() {
        this.logEvent('name_change_success');
    }

    // --- 5. 유저 속성 (User Properties) ---
    // 유저를 그룹화하여 비교 분석하기 위함 (예: 고수 vs 초보)

    /**
     * 유저 속성 설정 (공통)
     * @param {Object} properties { key: value } 형태
     */
    static setUserProperties(properties) {
        const isToss = CONFIG.PLATFORM === 'TOSS';
        
        // 개발 모드 로깅
        if (import.meta.env.DEV) {
            console.log(`[Analytics][UserProperty]`, properties);
        }

        if (!isToss) {
            try {
                // 동적 import로 순환 참조 방지 및 필요한 경우에만 로드
                import('firebase/analytics').then(({ setUserProperties }) => {
                    if (firebaseManager.analytics) {
                        setUserProperties(firebaseManager.analytics, properties);
                    }
                });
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
            total_shields: count,   // 정확한 수치
            shield_range: range     // 분석용 구간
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

export default AnalyticsManager;

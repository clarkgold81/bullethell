/**
 * LocalStorage 키 중앙 관리
 *
 * 모든 localStorage 키를 한 곳에서 관리하여:
 * - 타이핑 오류 방지
 * - 키 충돌 방지
 * - 코드 자동완성 지원
 * - 마이그레이션 용이성 향상
 *
 * [시니어 가이드]
 * - UX를 위한 캐시 데이터만 유지하십시오.
 * - 비즈니스 로직(보상 수령 여부, 점수 초기화 등)은 서버(Supabase)를 진실의 원천으로 사용하십시오.
 */

const STORAGE_KEYS = {
    // 사용자 정보 (UX 캐시)
    USER_NAME: 'user_name',
    USER_ID: 'flash_dodge_user_id',

    // 게임 데이터 (UX 캐시)
    BEST_SCORE: 'flash_dodge_best_score',
    SHIELD_COUNT: 'flash_dodge_shield_count',

    // 사운드 설정 (로컬 전용)
    BGM_ENABLED: 'bgm_enabled',
    SFX_ENABLED: 'sfx_enabled',

    // 동의 (법적 필수 - 로컬 필수)
    CONSENT: 'flash_dodge_consent',
    CONSENT_MARKETING: 'flash_dodge_consent_marketing',

    // 가이드 확인 여부
    HAS_SEEN_NAME_CHANGE_GUIDE: 'flash_dodge_seen_name_change_guide',
    PENDING_SCORES: 'flash_dodge_pending_scores'
};

export default STORAGE_KEYS;

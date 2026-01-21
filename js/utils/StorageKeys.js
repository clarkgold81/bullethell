/**
 * LocalStorage 키 중앙 관리
 *
 * [원칙]
 * - 서버를 단일 진실의 원천(Single Source of Truth)으로 사용
 * - localStorage는 로컬 전용 설정(사운드, 동의)과 오프라인 대기열만 사용
 * - 사용자 데이터(이름, 점수, 실드)는 서버에서 직접 조회
 */

const STORAGE_KEYS = {
    // 사운드 설정 (로컬 전용)
    BGM_ENABLED: 'bgm_enabled',
    SFX_ENABLED: 'sfx_enabled',

    // 동의 (법적 필수 - 로컬 필수)
    CONSENT: 'flash_dodge_consent',
    CONSENT_MARKETING: 'flash_dodge_consent_marketing',

    // 오프라인 점수 대기열
    PENDING_SCORES: 'flash_dodge_pending_scores'
};

export default STORAGE_KEYS;

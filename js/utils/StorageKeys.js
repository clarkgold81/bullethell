/**
 * LocalStorage 키 중앙 관리
 *
 * [원칙]
 * - localStorage를 단일 진실의 원천(Single Source of Truth)으로 사용
 * - 모든 사용자 진행 상태(점수)는 로컬에 우선 저장
 * - Supabase는 익명 로그인 및 시스템 로그 기록용으로만 활용
 */

const STORAGE_KEYS = {
    // 사용자 진행 상태 (Single Source of Truth)
    BEST_SCORE: 'flash_dodge_best_score',
    PLAY_COUNT: 'flash_dodge_play_count',
    PLAYER_NAME: 'flash_dodge_player_name',
    LAST_DAILY_REWARD: 'flash_dodge_last_daily_reward',
    ENERGY: 'flash_dodge_energy',
    SHIELD_EQUIPPED: 'flash_dodge_shield_equipped',
    DAILY_MISSIONS: 'flash_dodge_daily_missions',
    TOURNAMENT: 'flash_dodge_tournament',
    SEASON_PASS: 'flash_dodge_season_pass',

    // 설정 (로컬 전용)
    BGM_ENABLED: 'bgm_enabled',
    SFX_ENABLED: 'sfx_enabled',

    // 동의 (법적 필수)
    CONSENT: 'flash_dodge_consent',
    CONSENT_MARKETING: 'flash_dodge_consent_marketing',

    // 시스템 및 오프라인 대기열
    PENDING_SCORES: 'flash_dodge_pending_scores',
    MIGRATION_COMPLETE: 'flash_dodge_migration_complete',
    DEPLOYMENT_ID: 'flash_dodge_deployment_id',
    APP_VERSION: 'flash_dodge_app_version',

    // 인증 및 복구
    USER_ID: 'flash_dodge_user_id',
    SKIP_RECOVERY: 'flash_dodge_skip_recovery',

    // 관리 기능 (관리자 전용)
    ADMIN_BYPASS: 'admin_bypass'
};

export { STORAGE_KEYS };
export default STORAGE_KEYS;

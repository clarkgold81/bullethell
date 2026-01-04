/**
 * Constants.js
 * 게임 전반에서 사용되는 하드코딩된 상수들을 관리합니다.
 */
import CONFIG from './Config.js';

/**
 * SoundKeys
 * 모든 SFX 및 BGM 키 상수를 정의합니다.
 */
export const SoundKeys = {
    // BGM
    BGM_MAIN: 'bgm',
    BGM_LOBBY: 'bgm_lobby',

    // SFX
    EXPLOSION: 'explosion',
    IMPLOSION: 'implosion',
    GAMEOVER: 'gameover',
    CLICK: 'click',
    START: 'start',
    REVIVE: 'revive',
    SHIELD_EQUIP: 'shield_equip',
    TRANSITION: 'transition',
    SHIELD_DROPED: 'shield_droped',
    CONGRATULATIONS: 'congraulations',
    BOOM: 'boom',
    SCORE_COUNT: 'score_count',
    SHIELD_SHATTER: 'shield_shatter'
};

export const GameConfig = {
    // 캔버스 해상도 (Config.js 참조)
    Resolution: {
        WIDTH: CONFIG.canvasWidth,
        HEIGHT: CONFIG.canvasHeight
    },

    // 애니메이션 및 타이밍 설정
    Animation: {
        EXIT_WAIT: 600, // 시작 화면 종료 애니메이션 대기 시간 (ms)
        FADE_DURATION: 600, // 배경 페이드 아웃 시간 (ms)
        REVIVE_COUNTDOWN: 7, // 부활 카운트다운 시작 숫자
        REVIVE_FADE: 1000, // 부활 버튼 페이드 아웃 시간 (ms)
        REVIVE_WAIT_ZERO: 500, // 카운트다운 '0' 표시 후 대기 시간 (ms)
        SCORE_COUNT: 800, // 점수 카운팅 애니메이션 소요 시간 (ms)
        REVIVE_PROCESS_WAIT: 2500, // 부활 광고 시청 후 게임 재개까지 대기 시간 (ms)
        START_MESSAGE_HOLD: 45, // 시작 메시지 화면 유지 프레임 수
        FLOATING_AMPLITUDE: 8, // 시작 화면 플레이어 부유 진폭 (px)
        TOOLTIP_DURATION: 3000 // 툴팁 노출 시간 (ms)
    },

    // 랭킹 보상 연출 관련
    RankReward: {
        LANDING_INTERVAL: 0.45,
        INITIAL_DELAY: 0.3,
        IMPACT_OFFSET: 0.35,
        FINAL_BOOM_DELAY: 0.6,
        CONFETTI_COUNT_DEFAULT: 30,
        CONFETTI_COUNT_FINALE: 100,
        CLEANUP_DELAY: 6000
    },

    // 물리 및 게임플레이 관련 수치
    Physics: {
        PLAYER_INVINCIBLE_DURATION: 3000, // 부활 또는 시작 시 무적 시간 (ms)
        PLAYER_COLLISION_SIZE: 20, // 플레이어 충돌 판정 크기 (참고용)
        BULLET_SPAWN_OFFSET: 20, // 화면 밖 총알 생성 오프셋 (px)
        BULLET_BASE_SPEED_MIN: 3, // 총알 최소 기본 속도
        BULLET_BASE_SPEED_RANGE: 2 // 총알 기본 속도 가변 범위
    }
};

/**
 * AnalyticsEvents
 * 분석용 이벤트 이름 상수 정의
 */
export const AnalyticsEvents = {
    // 1. 앱 수명주기 및 리텐션
    APP_OPEN: 'app_open',
    LOADING_COMPLETE: 'loading_complete',
    CONSENT_VIEW: 'consent_view',
    CONSENT_AGREE: 'consent_agree',
    START_SCREEN_VIEW: 'start_screen_view',
    FIRST_TOUCH: 'first_touch',

    // 2. 핵심 게임플레이 루프
    GAME_START: 'game_start',
    GAME_OVER: 'game_over',
    GAME_PAUSE: 'game_pause',
    GAME_RESUME: 'game_resume',
    GAME_REVIVE_SUCCESS: 'game_revive_success',
    REVIVE_CLICK: 'revive_click', // Deprecated? (Maybe kept for non-gameover revive intent if any)
    GAMEOVER_HOME_CLICK: 'gameover_home_click',
    GAMEOVER_RESTART_CLICK: 'gameover_restart_click',
    GAMEOVER_REVIVE_CLICK: 'gameover_revive_click',

    // 3. 광고 및 경제
    AD_REQUEST: 'ad_request',
    AD_COMPLETE: 'ad_complete',
    DAILY_REWARD_CLAIM: 'daily_reward_claim',

    // 4. 유저 상호작용 및 UI
    // Start Screen
    START_BUTTON_CLICK: 'start_button_click',
    SETTINGS_BUTTON_CLICK: 'settings_button_click',
    RANK_BUTTON_CLICK: 'rank_button_click',
    SHIELD_TOGGLE: 'shield_toggle',
    SHIELD_CHARGE_CLICK: 'shield_charge_click',
    ITEM_LOCKED_CLICK: 'item_locked_click',
    GOD_MODE_CLICK: 'god_mode_click',

    // Settings Popup
    SETTINGS_SOUND_TOGGLE: 'settings_sound_toggle',
    SETTINGS_NAME_EDIT_CLICK: 'settings_name_edit_click',
    SETTINGS_UID_COPY: 'settings_uid_copy',
    SETTINGS_DELETE_ACCOUNT_CLICK: 'settings_delete_account_click',
    SETTINGS_LINK_CLICK: 'settings_link_click',
    SETTINGS_LANGUAGE_CHANGE: 'settings_language_change',
    SETTINGS_CLOSE: 'settings_close',
    NAME_CHANGE_CLICK: 'name_change_click',
    NAME_CHANGE_SUCCESS: 'name_change_success',

    // Leaderboard
    LEADERBOARD_OPEN: 'leaderboard_open',
    LEADERBOARD_TAB_SWITCH: 'leaderboard_tab_switch',
    LEADERBOARD_CLOSE: 'leaderboard_close',

    // Rewards
    DAILY_REWARD_POPUP_OPEN: 'daily_reward_popup_open',
    DAILY_REWARD_CLOSE: 'daily_reward_close',
    RANK_REWARD_POPUP_OPEN: 'rank_reward_popup_open',
    RANK_REWARD_CLAIM_CLICK: 'rank_reward_claim_click',

    // System & WebViews
    WEBVIEW_OPEN: 'webview_open',
    WEBVIEW_CLOSE: 'webview_close',
    MODAL_CONFIRM: 'modal_confirm',
    MODAL_CANCEL: 'modal_cancel',
    ERROR_BOUNDARY: 'error_boundary'
};

/**
 * AdPolicy
 * 광고 정책 관련 설정
 */
export const AdPolicy = {
    // 광고 시청이 필수인 타입 (실패 시 보상 미지급)
    STRICT_TYPES: ['shield', 'revive', 'daily', 'name']
};

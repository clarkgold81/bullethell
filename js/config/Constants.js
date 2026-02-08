/**
 * Constants.js
 * 게임 전반에서 사용되는 하드코딩된 상수들을 관리합니다.
 */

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

// GameConfig는 Config.js로 이동되었습니다.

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

    // 4. 유저 상호작용 및 UI
    // Start Screen
    START_BUTTON_CLICK: 'start_button_click',
    SETTINGS_BUTTON_CLICK: 'settings_button_click',
    RANK_BUTTON_CLICK: 'rank_button_click',
    SHIELD_TOGGLE: 'shield_toggle',
    SHIELD_CHARGE_CLICK: 'shield_charge_click',

    // Settings Popup
    SETTINGS_NAME_EDIT_CLICK: 'settings_name_edit_click',
    SETTINGS_DELETE_ACCOUNT_CLICK: 'settings_delete_account_click',
    SETTINGS_LINK_CLICK: 'settings_link_click',
    SETTINGS_CLOSE: 'settings_close',
    NAME_CHANGE_CLICK: 'name_change_click',
    NAME_CHANGE_SUCCESS: 'name_change_success',
    FIRST_NAME_SET: 'first_name_set',

    // Leaderboard
    LEADERBOARD_OPEN: 'leaderboard_open',
    LEADERBOARD_TAB_SWITCH: 'leaderboard_tab_switch',
    LEADERBOARD_CLOSE: 'leaderboard_close',

    // Rewards
    DAILY_REWARD_POPUP_OPEN: 'daily_reward_popup_open',
    DAILY_REWARD_CLAIM: 'daily_reward_claim',
    DAILY_REWARD_LATER_CLICK: 'daily_reward_later_click',
    DAILY_REWARD_CLOSE: 'daily_reward_close',
    RANK_REWARD_POPUP_OPEN: 'rank_reward_popup_open',
    RANK_REWARD_CLAIM_CLICK: 'rank_reward_claim_click',

    // System & WebViews
    WEBVIEW_CLOSE: 'webview_close',
    MODAL_CONFIRM: 'modal_confirm',
    MODAL_CANCEL: 'modal_cancel',
    ERROR_BOUNDARY: 'error_boundary',
    BUTTON_DOUBLE_CLICK_PREVENTED: 'btn_double_click_prevented'
};

/**
 * AdPolicy
 * 광고 정책 관련 설정
 */
export const AdPolicy = {
    // 광고 시청이 필수인 타입 (실패 시 보상 미지급)
    STRICT_TYPES: ['shield', 'revive', 'daily', 'name']
};

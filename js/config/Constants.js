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
    GRAZE: 'graze',
    SHIELD_EQUIP: 'shield_equip',
    SHIELD_UNEQUIP: 'shield_unequip',
    START: 'start',
    REVIVE: 'revive',
    TRANSITION: 'transition',
    CONGRATULATIONS: 'congraulations',
    BOOM: 'boom',
    SCORE_COUNT: 'score_count'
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

    // 4. 유저 상호작용 및 UI
    // Start Screen
    START_BUTTON_CLICK: 'start_button_click',
    SETTINGS_BUTTON_CLICK: 'settings_button_click',
    RANK_BUTTON_CLICK: 'rank_button_click',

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
    STRICT_TYPES: ['shield', 'daily', 'name', 'energy'],
    // 앱인토스 광고 제한 기간(자연 유입 500명 미만, 2026-12-26~)에는
    // 광고 요청이 에러로 돌아오므로 실패해도 보상을 지급한다.
    // 제한이 풀리면 false로 되돌릴 것.
    RESTRICTED_FREE_PASS: true
};

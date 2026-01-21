/**
 * Events.js
 * 게임 전반에서 사용되는 이벤트 이름 상수를 정의합니다.
 */
export const EVENTS = {
    // 유저 상태 관련
    USER: {
        LOGIN_STATUS_CHANGED: 'user:login_status_changed',
        PROFILE_UPDATED: 'user:profile_updated',
        NAME_CHANGED: 'user:name_changed'
    },

    // 자산(에셋) 관련
    ASSETS: {
        SHIELD_COUNT_CHANGED: 'assets:shield_count_changed',
        SHIELD_SELECTION_CHANGED: 'assets:shield_selection_changed'
    },

    // 게임 흐름 관련
    GAME: {
        STATE_CHANGED: 'game:state_changed',
        SCORE_UPDATED: 'game:score_updated',
        GAME_OVER: 'game:game_over',
        REVIVED: 'game:revived'
    },

    // UI 관련
    UI: {
        MODAL_OPENED: 'ui:modal_opened',
        MODAL_CLOSED: 'ui:modal_closed',
        NOTIFICATION: 'ui:notification',
        SHOW_LOADING: 'ui:show_loading',
        HIDE_LOADING: 'ui:hide_loading'
    }
};

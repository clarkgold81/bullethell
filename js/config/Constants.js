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

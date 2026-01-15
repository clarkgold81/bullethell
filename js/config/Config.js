const CONFIG = {
    version: '1.0.2',

    /** 광고 활성화 여부 (기본값: true) */
    ADS_ENABLED: import.meta.env.VITE_ADS_ENABLED !== 'false',

    /** 개발 모드 여부 반환 - localhost 또는 허용된 호스트에서 true */
    get isDev() {
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        const isLocalhost =
            hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

        if (isLocalhost) return true;

        // 허용된 호스트(Whitelist) 체크
        return this.devAllowedHosts.some((h) => hostname === h || hostname.startsWith(h));
    },

    /** 개발 및 테스트를 위한 허용 호스트(Whitelist) */
    devAllowedHosts: [
        'localhost',
        '127.0.0.1',
        '192.168.', // LAN 테스트 허용
        '10.', // 사설 IP 허용
        '172.' // 사설 IP 허용
    ],
    set isDev(v) {
        // Runtime override 지원 (선택 사항)
        if (typeof window !== 'undefined') window['_isRuntimeDev'] = v;
    },

    /** 🔫 Bullet Test 모드 - 총알 10배 + 무적 모드 (localhost에서만) */
    get bulletTestMode() {
        return this.isDev && window['_bulletTestMode'] === true;
    },
    set bulletTestMode(v) {
        if (this.isDev && typeof window !== 'undefined') {
            window['_bulletTestMode'] = v;
            console.log(`[Config] 🔫 Bullet Test Mode: ${v ? 'ON' : 'OFF'}`);
        }
    },

    /** 👶 신규 유저 테스트 모드 - 실제 DB 영향 없이 온보딩 플로우를 시뮬레이션 (?test_new_user=true) */
    get testNewUserMode() {
        if (typeof window === 'undefined') return false;
        const params = new URLSearchParams(window.location.search);
        return params.get('test_new_user') === 'true' || window['_testNewUserMode'] === true;
    },
    set testNewUserMode(v) {
        if (typeof window !== 'undefined') {
            window['_testNewUserMode'] = v;
            console.log(`[Config] 👶 New User Test Mode: ${v ? 'ON' : 'OFF'}`);
        }
    },

    canvasWidth: 720,
    canvasHeight: 1280,
    colors: {
        primary: '#00f2ff', // Cyan
        danger: '#ff0055', // Pink
        warning: '#ff9900', // Orange
        homing: '#bf00ff', // Purple
        god: '#ffd700', // Gold
        white: '#ffffff',
        bg: '#050510'
    },

    gameplay: {
        introDuration: 1500,
        scoreMultiplier: 100,
        playerLerp: 0.15,
        introLerp: 0.05,
        playerStartYOffset: 400
    },

    ui: {
        hintInterval: 1000
    },

    effects: {
        shake: { intensity: 5, stepDuration: 50 },
        pop: { chance: 0.4, color: 'rgba(0, 242, 255, 0.5)' },
        explosionCount: 30
    },

    sounds: {
        bgm: 'assets/sounds/bgm_main.ogg',
        bgm_lobby: 'assets/sounds/bgm_lobby.ogg',
        explosion: 'assets/sounds/sfx_explosion.ogg',
        implosion: 'assets/sounds/sfx_implosion.ogg',
        gameover: 'assets/sounds/sfx_gameover.ogg',
        click: 'assets/sounds/sfx_click.ogg',
        start: 'assets/sounds/sfx_start.ogg',
        revive: 'assets/sounds/sfx_revive.ogg',
        shield_equip: 'assets/sounds/sfx_shield_equip.ogg',
        transition: 'assets/sounds/sfx_transition.ogg',
        shield_droped: 'assets/sounds/sfx_shield_droped.ogg',
        congraulations: 'assets/sounds/sfx_congraulations.ogg',
        boom: 'assets/sounds/sfx_boom.ogg'
    },

    particleCount: 100,
    playerSize: 20,
    bulletRadius: 8,
    difficulty: {
        rampDuration: 10,
        baseInterval: 500,
        homingChance: 0.05,
        homingSpeedMult: 1.3,
        speedIncreasePerLevel: 0.08
    },

    ads: {
        interstitialInterval: 3,
        toss: {
            interstitialId: import.meta.env.VITE_TOSS_INTERSTITIAL_ID,
            rewardedDailyId: import.meta.env.VITE_TOSS_REWARDED_DAILY_ID,
            rewardedNameId: import.meta.env.VITE_TOSS_REWARDED_NAME_ID,
            rewardedReviveId: import.meta.env.VITE_TOSS_REWARDED_REVIVE_ID,
            rewardedShieldId: import.meta.env.VITE_TOSS_REWARDED_SHIELD_ID
        },
        google: {
            interstitialId: import.meta.env.VITE_GOOGLE_INTERSTITIAL_ID,
            bannerId: import.meta.env.VITE_GOOGLE_BANNER_ID,
            rewardedDailyId: import.meta.env.VITE_GOOGLE_REWARDED_DAILY_ID,
            rewardedNameId: import.meta.env.VITE_GOOGLE_REWARDED_NAME_ID,
            rewardedReviveId: import.meta.env.VITE_GOOGLE_REWARDED_REVIVE_ID,
            rewardedShieldId: import.meta.env.VITE_GOOGLE_REWARDED_SHIELD_ID
        }
    },

    // --- [Moved from Constants.js] Adjustable Balancing Values ---
    physics: {
        playerInvincibleDuration: 3000,
        playerCollisionSize: 20,
        bulletSpawnOffset: 20,
        bulletBaseSpeedMin: 3,
        bulletBaseSpeedRange: 2
    },

    animation: {
        exitWait: 600,
        fadeDuration: 600,
        reviveCountdown: 7,
        reviveFade: 1000,
        reviveWaitZero: 500,
        scoreCount: 800,
        reviveProcessWait: 2500,
        startMessageHold: 45,
        floatingAmplitude: 8,
        tooltipDuration: 3000
    },

    rankReward: {
        landingInterval: 0.45,
        initialDelay: 0.3,
        impactOffset: 0.35,
        finalBoomDelay: 0.6,
        confettiCountDefault: 30,
        confettiCountFinale: 100,
        cleanupDelay: 6000
    },

    /** 로드맵 기능 버전 관리 */
    features: {
        itemGauge: '1.1',
        skinSystem: '1.2'
    },

    supabase: {
        url: import.meta.env.VITE_SUPABASE_URL,
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY
    },

    /** 어드민 시스템 설정 (Optional) */
    admin: {},

    /** 현재 실행 플랫폼 감지 */
    get PLATFORM() {
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
        const envPlatform = import.meta.env.VITE_PLATFORM;

        // 1. TOSS 플랫폼 감지 (UA 또는 환경변수)
        if (ua.includes('toss') || envPlatform === 'TOSS') return 'TOSS';

        // 2. GOOGLE 플랫폼 감지 (환경변수 위주)
        if (envPlatform === 'GOOGLE') return 'GOOGLE';

        // 3. 그 외에는 모두 개발(WEB) 모드로 간주
        return 'WEB';
    },

    log(...args) {
        if (import.meta.env.DEV) console.log('[Dev]', ...args);
    },

    warn(...args) {
        if (import.meta.env.DEV) console.warn('[Dev]', ...args);
    },

    error(...args) {
        console.error('[Neon Reflex]', ...args);
    }
};

/**
 * 하위 호환성을 위한 GameConfig 매핑
 * (Constants.js에서 이관된 코드들이 참조함)
 */
export const GameConfig = {
    Resolution: {
        WIDTH: CONFIG.canvasWidth,
        HEIGHT: CONFIG.canvasHeight
    },
    Animation: {
        EXIT_WAIT: CONFIG.animation.exitWait,
        FADE_DURATION: CONFIG.animation.fadeDuration,
        REVIVE_COUNTDOWN: CONFIG.animation.reviveCountdown,
        REVIVE_FADE: CONFIG.animation.reviveFade,
        REVIVE_WAIT_ZERO: CONFIG.animation.reviveWaitZero,
        SCORE_COUNT: CONFIG.animation.scoreCount,
        REVIVE_PROCESS_WAIT: CONFIG.animation.reviveProcessWait,
        START_MESSAGE_HOLD: CONFIG.animation.startMessageHold,
        FLOATING_AMPLITUDE: CONFIG.animation.floatingAmplitude,
        TOOLTIP_DURATION: CONFIG.animation.tooltipDuration
    },
    RankReward: {
        LANDING_INTERVAL: CONFIG.rankReward.landingInterval,
        INITIAL_DELAY: CONFIG.rankReward.initialDelay,
        IMPACT_OFFSET: CONFIG.rankReward.impactOffset,
        FINAL_BOOM_DELAY: CONFIG.rankReward.finalBoomDelay,
        CONFETTI_COUNT_DEFAULT: CONFIG.rankReward.confettiCountDefault,
        CONFETTI_COUNT_FINALE: CONFIG.rankReward.confettiCountFinale,
        CLEANUP_DELAY: CONFIG.rankReward.cleanupDelay
    },
    Physics: {
        PLAYER_INVINCIBLE_DURATION: CONFIG.physics.playerInvincibleDuration,
        PLAYER_COLLISION_SIZE: CONFIG.physics.playerCollisionSize,
        BULLET_SPAWN_OFFSET: CONFIG.physics.bulletSpawnOffset,
        BULLET_BASE_SPEED_MIN: CONFIG.physics.bulletBaseSpeedMin,
        BULLET_BASE_SPEED_RANGE: CONFIG.physics.bulletBaseSpeedRange
    }
};

export default CONFIG;

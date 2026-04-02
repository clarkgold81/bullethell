const CONFIG = {
    version: '1.5.1',

    /** 愿묎퀬 ?쒖꽦???щ? (湲곕낯媛? true) */
    ADS_ENABLED: import.meta.env.VITE_ADS_ENABLED !== 'false',

    /** 媛쒕컻 紐⑤뱶 ?щ? 諛섑솚 - localhost ?먮뒗 ?덉슜???몄뒪?몄뿉??true */
    get isDev() {
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        const isLocalhost =
            hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

        if (isLocalhost) return true;

        // ?덉슜???몄뒪??Whitelist) 泥댄겕
        return this.devAllowedHosts.some((h) => hostname === h || hostname.startsWith(h));
    },

    /** 媛쒕컻 諛??뚯뒪?몃? ?꾪븳 ?덉슜 ?몄뒪??Whitelist) */
    devAllowedHosts: [
        'localhost',
        '127.0.0.1',
        '192.168.', // LAN ?뚯뒪???덉슜
        '10.', // ?ъ꽕 IP ?덉슜
        '172.' // ?ъ꽕 IP ?덉슜
    ],
    set isDev(v) {
        // Runtime override 吏??(?좏깮 ?ы빆)
        if (typeof window !== 'undefined') window['_isRuntimeDev'] = v;
    },

    /** ?뵭 Bullet Test 紐⑤뱶 - 珥앹븣 10諛?+ 臾댁쟻 紐⑤뱶 (localhost?먯꽌留? */
    get bulletTestMode() {
        return this.isDev && window['_bulletTestMode'] === true;
    },
    set bulletTestMode(v) {
        if (this.isDev && typeof window !== 'undefined') {
            window['_bulletTestMode'] = v;
            console.log(`[Config] ?뵭 Bullet Test Mode: ${v ? 'ON' : 'OFF'}`);
        }
    },

    /** ?뫔 ?좉퇋 ?좎? ?뚯뒪??紐⑤뱶 - ?ㅼ젣 DB ?곹뼢 ?놁씠 ?⑤낫???뚮줈?곕? ?쒕??덉씠??(?test_new_user=true) */
    get testNewUserMode() {
        if (typeof window === 'undefined') return false;
        const params = new URLSearchParams(window.location.search);
        return params.get('test_new_user') === 'true' || window['_testNewUserMode'] === true;
    },
    set testNewUserMode(v) {
        if (typeof window !== 'undefined') {
            window['_testNewUserMode'] = v;
            console.log(`[Config] ?뫔 New User Test Mode: ${v ? 'ON' : 'OFF'}`);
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

    /** ?붿씪蹂?珥앹븣 ?닿툑 ?⑦꽩 (0: ?? 1: ?? ... 6: ?? */
    bulletPatterns: {
        0: { sequence: ['danger', 'homing', 'white'], isRandom: true }, // ?? 泥섏쓬遺???꾩껜 ?쒕뜡
        1: { sequence: ['danger', 'homing', 'white'], isRandom: false }, // ?? Red > Purple > White
        2: { sequence: ['danger', 'white', 'homing'], isRandom: false }, // ?? Red > White > Purple
        3: { sequence: ['homing', 'danger', 'white'], isRandom: false }, // ?? Purple > Red > White
        4: { sequence: ['white', 'danger', 'homing'], isRandom: false }, // 紐? White > Red > Purple
        5: { sequence: ['homing', 'white', 'danger'], isRandom: false }, // 湲? Purple > White > Red
        6: { sequence: ['white', 'homing', 'danger'], isRandom: false }  // ?? White > Purple > Red
    },

    ads: {
        interstitialInterval: 3,
        toss: {
            interstitialId: import.meta.env.VITE_TOSS_INTERSTITIAL_ID,
            rewardedId: import.meta.env.VITE_TOSS_REWARDED_ID
        },
        google: {
            interstitialId: import.meta.env.VITE_GOOGLE_INTERSTITIAL_ID,
            bannerId: import.meta.env.VITE_GOOGLE_BANNER_ID,
            rewardedId: import.meta.env.VITE_GOOGLE_REWARDED_ID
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

    /** 濡쒕뱶留?湲곕뒫 踰꾩쟾 愿由?*/
    features: {
        itemGauge: '1.1',
        skinSystem: '1.2'
    },

    supabase: {
        url: import.meta.env.VITE_SUPABASE_URL,
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY
    },

    /** ?대뱶誘??쒖뒪???ㅼ젙 (Optional) */
    admin: {},

    /** ?꾩옱 ?ㅽ뻾 ?뚮옯??媛먯? */
    get PLATFORM() {
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
        const envPlatform = import.meta.env.VITE_PLATFORM;

        // 1. TOSS ?뚮옯??媛먯? (UA ?먮뒗 ?섍꼍蹂??
        if (ua.includes('toss') || envPlatform === 'TOSS') return 'TOSS';

        // 2. GOOGLE ?뚮옯??媛먯? (?섍꼍蹂???꾩＜)
        if (envPlatform === 'GOOGLE') return 'GOOGLE';

        // 3. 洹??몄뿉??紐⑤몢 媛쒕컻(WEB) 紐⑤뱶濡?媛꾩＜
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
 * ?섏쐞 ?명솚?깆쓣 ?꾪븳 GameConfig 留ㅽ븨
 * (Constants.js?먯꽌 ?닿???肄붾뱶?ㅼ씠 李몄“??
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

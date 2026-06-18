const CONFIG = {
    version: '1.5.1',

    /** ?용쵌????뽮쉐????? (疫꿸퀡??첎? true) */
    ADS_ENABLED: import.meta.env.VITE_ADS_ENABLED !== 'false',

    /** 揶쏆뮆而?筌뤴뫀諭???? 獄쏆꼹??- localhost ?癒?뮉 ??됱뒠???紐꾨뮞?紐꾨퓠??true */
    get isDev() {
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        const isLocalhost =
            hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

        if (isLocalhost) return true;

        // ??됱뒠???紐꾨뮞??Whitelist) 筌ｋ똾寃?
        return this.devAllowedHosts.some((h) => hostname === h || hostname.startsWith(h));
    },

    /** 揶쏆뮆而?獄????뮞?紐? ?袁る립 ??됱뒠 ?紐꾨뮞??Whitelist) */
    devAllowedHosts: [
        'localhost',
        '127.0.0.1',
        '192.168.', // LAN ???뮞????됱뒠
        '10.', // ??苑?IP ??됱뒠
        '172.' // ??苑?IP ??됱뒠
    ],
    set isDev(v) {
        // Runtime override 筌왖??(?醫뤾문 ??鍮?
        if (typeof window !== 'undefined') window['_isRuntimeDev'] = v;
    },

    /** ?逾?Bullet Test 筌뤴뫀諭?- ?μ빘釉?10獄?+ ?얜똻??筌뤴뫀諭?(localhost?癒?퐣筌? */
    get bulletTestMode() {
        return this.isDev && window['_bulletTestMode'] === true;
    },
    set bulletTestMode(v) {
        if (this.isDev && typeof window !== 'undefined') {
            window['_bulletTestMode'] = v;
            console.log(`[Config] ?逾?Bullet Test Mode: ${v ? 'ON' : 'OFF'}`);
        }
    },

    /** ?維??醫됲뇣 ?醫? ???뮞??筌뤴뫀諭?- ??쇱젫 DB ?怨밸샨 ??곸뵠 ??ㅻ궖?????쨮?怨? ?????됱뵠??(?test_new_user=true) */
    get testNewUserMode() {
        if (typeof window === 'undefined') return false;
        const params = new URLSearchParams(window.location.search);
        return params.get('test_new_user') === 'true' || window['_testNewUserMode'] === true;
    },
    set testNewUserMode(v) {
        if (typeof window !== 'undefined') {
            window['_testNewUserMode'] = v;
            console.log(`[Config] ?維?New User Test Mode: ${v ? 'ON' : 'OFF'}`);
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
        blink: '#00ff66', // Lime Green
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
        transition: 'assets/sounds/sfx_transition.ogg',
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

    /** ?遺우뵬癰??μ빘釉???욱닊 ???쉘 (0: ?? 1: ?? ... 6: ?? */
    bulletPatterns: {
        0: { sequence: ['danger', 'homing', 'white'], isRandom: true }, // ?? 筌ｌ꼷?ч겫????袁⑷퍥 ??뺣쑁
        1: { sequence: ['danger', 'homing', 'white'], isRandom: false }, // ?? Red > Purple > White
        2: { sequence: ['danger', 'white', 'homing'], isRandom: false }, // ?? Red > White > Purple
        3: { sequence: ['homing', 'danger', 'white'], isRandom: false }, // ?? Purple > Red > White
        4: { sequence: ['white', 'danger', 'homing'], isRandom: false }, // 筌? White > Red > Purple
        5: { sequence: ['homing', 'white', 'danger'], isRandom: false }, // 疫? Purple > White > Red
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

    /** 嚥≪뮆諭띰쭕?疫꿸퀡??甕곌쑴???온??*/
    features: {
        itemGauge: '1.1',
        skinSystem: '1.2'
    },

    supabase: {
        url: import.meta.env.VITE_SUPABASE_URL,
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY
    },

    /** ??諭띈첋???뽯뮞????쇱젟 (Optional) */
    admin: {},

    /** ?袁⑹삺 ??쎈뻬 ???삸??揶쏅Ŋ? */
    get PLATFORM() {
        const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
        const envPlatform = import.meta.env.VITE_PLATFORM;

        // 1. TOSS ???삸??揶쏅Ŋ? (UA ?癒?뮉 ??띻펾癰궰??
        if (ua.includes('toss') || envPlatform === 'TOSS') return 'TOSS';

        // 2. GOOGLE ???삸??揶쏅Ŋ? (??띻펾癰궰???袁⑼폒)
        if (envPlatform === 'GOOGLE') return 'GOOGLE';

        // 3. 域??紐꾨퓠??筌뤴뫀紐?揶쏆뮆而?WEB) 筌뤴뫀諭뜻에?揶쏄쑴竊?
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
 * ??륁맄 ?紐낆넎?源놁뱽 ?袁る립 GameConfig 筌띲끋釉?
 * (Constants.js?癒?퐣 ??????꾨뗀諭??쇱뵠 筌〓챷???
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

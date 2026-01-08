const CONFIG = {
    version: '0.0.97',

    /** 개발 모드 여부 반환 - localhost에서만 true */
    get isDev() {
        const hostname = typeof window !== 'undefined' ? window.location.hostname : '';
        const isLocalhost =
            hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
        return isLocalhost;
    },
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
        trail: { chance: 0.2, color: 'rgba(0, 242, 255, 0.5)' },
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

export default CONFIG;

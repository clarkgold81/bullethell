const CONFIG = {
    version: '1.5.41',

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

    /**
     * 디버그 UI 노출 여부 (기본값 false — 유저에게 디버그 버튼을 보여주지 않는다).
     * ?debug=1 로 켜면 localStorage에 저장되어 유지되고, ?debug=0 으로 끈다.
     */
    get debugUiEnabled() {
        if (typeof window === 'undefined') return false;
        try {
            const params = new URLSearchParams(window.location.search);
            const param = params.get('debug');
            if (param === '1') {
                window.localStorage.setItem('flash_dodge_debug_ui', '1');
                return true;
            }
            if (param === '0') {
                window.localStorage.removeItem('flash_dodge_debug_ui');
                return false;
            }
            return window.localStorage.getItem('flash_dodge_debug_ui') === '1';
        } catch (e) {
            return false;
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
        blink: '#00ff66', // Lime Green
        bg: '#050510'
    },

    gameplay: {
        introDuration: 1500,
        scoreMultiplier: 100, // 1초 생존당 100점
        playerLerp: 0.15,
        introLerp: 0.05,
        playerStartYOffset: 400,
        // 근접 회피 보너스: 기본 10점, 1초 이내 연속 시 단계별 증가 (최대 50점)
        // 10, 20, 30, 40, 50, 50, 50, 50...
        graze: {
            basePoints: 10,
            chainWindowMs: 1000,
            maxChain: 5
        }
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
        click: 'assets/sounds/sfx_button_click.wav',
        graze: 'assets/sounds/sfx_graze.wav',
        shield_equip: 'assets/sounds/sfx_shield_equip.wav',
        shield_unequip: 'assets/sounds/sfx_shield_unequip.wav',
        start: 'assets/sounds/sfx_start.ogg',
        revive: 'assets/sounds/sfx_revive.ogg',
        transition: 'assets/sounds/sfx_transition.ogg',
        congraulations: 'assets/sounds/sfx_congraulations.ogg',
        boom: 'assets/sounds/sfx_explosion.ogg'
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
        toss: {
            rewardedId: import.meta.env.VITE_TOSS_REWARDED_ID
        },
        google: {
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

    /** 로드맵 기능 버전 관리 */
    features: {
        itemGauge: '1.1',
        skinSystem: '1.2'
    },

    supabase: {
        url: import.meta.env.VITE_SUPABASE_URL,
        anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY
    },

    /** 현재 실행 플랫폼 감지 */
    get PLATFORM() {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const queryPlatform = params.get('platform');
            if (queryPlatform === 'toss') return 'TOSS';
            if (queryPlatform === 'google') return 'GOOGLE';
            if (queryPlatform === 'web') return 'WEB';
        }

        const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
        const envPlatform = import.meta.env.VITE_PLATFORM;

        // 1. TOSS 플랫폼 감지 (UA 또는 환경변수)
        if (ua.includes('toss') || envPlatform === 'TOSS') return 'TOSS';

        // 2. GOOGLE 플랫폼 감지 (환경변수 위주)
        if (envPlatform === 'GOOGLE') return 'GOOGLE';

        // 3. 그 외에는 모두 개발(WEB) 모드로 간주
        return 'WEB';
    }
};

export default CONFIG;

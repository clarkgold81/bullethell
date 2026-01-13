/**
 * Toss 플랫폼 테스트 Mock 유틸리티
 *
 * Toss 환경을 시뮬레이션하기 위한 헬퍼 함수들
 */

import { vi } from 'vitest';

/**
 * Toss 환경 전체 Mock
 */
export const mockTossEnvironment = () => {
    global.window = {
        ...global.window,
        getUserKeyForGame: vi.fn(),
        TossGaming: {
            getUserKeyForGame: vi.fn()
        },
        graniteEvent: vi.fn(),
        location: {
            hostname: 'toss.im',
            search: '',
            href: 'https://toss.im/game'
        },
        matchMedia: vi.fn().mockReturnValue({
            matches: false,
            addListener: vi.fn(),
            removeListener: vi.fn()
        }),
        navigator: {
            language: 'ko-KR',
            userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) Toss/1.0'
        }
    };

    // 환경 변수 설정
    process.env.VITE_PLATFORM = 'TOSS';

    return global.window;
};

/**
 * getUserKeyForGame Mock (성공)
 * @param {string} hash - 반환할 Toss hash
 */
export const mockGetUserKeyForGame = (hash = 'test-hash-123') => {
    const mock = vi.fn().mockResolvedValue({
        type: 'HASH',
        hash
    });

    if (global.window) {
        global.window.getUserKeyForGame = mock;
        if (!global.window.TossGaming) global.window.TossGaming = {};
        global.window.TossGaming.getUserKeyForGame = mock;
    }

    return mock;
};

/**
 * getUserKeyForGame Mock (실패)
 * @param {Error} error - 던질 에러
 */
export const mockGetUserKeyForGameError = (error = new Error('Toss Error')) => {
    const mock = vi.fn().mockRejectedValue(error);

    if (global.window) {
        global.window.getUserKeyForGame = mock;
        if (!global.window.TossGaming) global.window.TossGaming = {};
        global.window.TossGaming.getUserKeyForGame = mock;
    }

    return mock;
};

/**
 * getUserKeyForGame Mock (재시도 시나리오)
 * @param {number} failCount - 실패 횟수 (이후 성공)
 * @param {string} successHash - 성공 시 반환할 hash
 */
export const mockGetUserKeyForGameWithRetry = (failCount = 2, successHash = 'retry-success') => {
    let callCount = 0;

    const mock = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount <= failCount) {
            return Promise.reject(new Error(`Retry ${callCount}/${failCount}`));
        }
        return Promise.resolve({
            type: 'HASH',
            hash: successHash
        });
    });

    if (global.window) {
        global.window.getUserKeyForGame = mock;
        if (!global.window.TossGaming) global.window.TossGaming = {};
        global.window.TossGaming.getUserKeyForGame = mock;
    }

    return mock;
};

/**
 * getUserKeyForGame Mock (유효하지 않은 응답)
 * @param {Object} invalidResponse - 잘못된 응답 객체
 */
export const mockGetUserKeyForGameInvalid = (invalidResponse = {}) => {
    const mock = vi.fn().mockResolvedValue(invalidResponse);

    if (global.window) {
        global.window.getUserKeyForGame = mock;
        if (!global.window.TossGaming) global.window.TossGaming = {};
        global.window.TossGaming.getUserKeyForGame = mock;
    }

    return mock;
};

/**
 * graniteEvent Mock
 */
export const mockGraniteEvent = () => {
    const mock = vi.fn();

    if (global.window) {
        global.window.graniteEvent = mock;
    }

    return mock;
};

/**
 * Toss 광고 SDK Mock
 */
export const mockTossAds = () => {
    const adsMock = {
        show: vi.fn().mockResolvedValue({ watched: true, rewarded: true }),
        isReady: vi.fn().mockReturnValue(true),
        load: vi.fn().mockResolvedValue(true),
        onAdClosed: vi.fn(),
        onAdRewarded: vi.fn()
    };

    if (global.window) {
        global.window.TossAds = adsMock;
    }

    return adsMock;
};

/**
 * Toss 광고 SDK Mock (실패)
 */
export const mockTossAdsError = () => {
    const adsMock = {
        show: vi.fn().mockRejectedValue(new Error('Ad failed to load')),
        isReady: vi.fn().mockReturnValue(false),
        load: vi.fn().mockRejectedValue(new Error('Ad SDK not initialized'))
    };

    if (global.window) {
        global.window.TossAds = adsMock;
    }

    return adsMock;
};

/**
 * Toss 광고 SDK Mock (사용자 취소)
 */
export const mockTossAdsCancelled = () => {
    const adsMock = {
        show: vi.fn().mockResolvedValue({ watched: false, rewarded: false, cancelled: true }),
        isReady: vi.fn().mockReturnValue(true),
        load: vi.fn().mockResolvedValue(true)
    };

    if (global.window) {
        global.window.TossAds = adsMock;
    }

    return adsMock;
};

/**
 * Toss 네비게이션 바 Mock
 */
export const mockTossNavigation = () => {
    const navMock = {
        hide: vi.fn(),
        show: vi.fn(),
        isVisible: vi.fn().mockReturnValue(true)
    };

    if (global.window) {
        global.window.TossNavigation = navMock;
    }

    return navMock;
};

/**
 * Toss 앱 생명주기 이벤트 시뮬레이션
 */
export const simulateTossLifecycle = {
    /**
     * 백그라운드 전환
     */
    goToBackground: () => {
        const event = new Event('visibilitychange');
        Object.defineProperty(document, 'visibilityState', {
            writable: true,
            configurable: true,
            value: 'hidden'
        });
        document.dispatchEvent(event);
    },

    /**
     * 포그라운드 복귀
     */
    goToForeground: () => {
        const event = new Event('visibilitychange');
        Object.defineProperty(document, 'visibilityState', {
            writable: true,
            configurable: true,
            value: 'visible'
        });
        document.dispatchEvent(event);
    },

    /**
     * 앱 일시정지
     */
    pause: () => {
        const event = new Event('pause');
        window.dispatchEvent(event);
    },

    /**
     * 앱 재개
     */
    resume: () => {
        const event = new Event('resume');
        window.dispatchEvent(event);
    }
};

/**
 * Toss 동의 상태 Mock
 */
export const mockTossConsent = (agreed = false) => {
    if (agreed) {
        localStorage.setItem('consent_agreed', 'true');
        localStorage.setItem('consent_timestamp', new Date().toISOString());
    } else {
        localStorage.removeItem('consent_agreed');
        localStorage.removeItem('consent_timestamp');
    }
};

/**
 * Toss 플랫폼 감지 Mock
 */
export const mockTossPlatformDetection = () => {
    // CONFIG.PLATFORM이 'TOSS'로 감지되도록 설정
    process.env.VITE_PLATFORM = 'TOSS';

    // User Agent 설정
    Object.defineProperty(window.navigator, 'userAgent', {
        writable: true,
        configurable: true,
        value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_0 like Mac OS X) Toss/1.0'
    });

    // URL 파라미터 설정
    Object.defineProperty(window.location, 'search', {
        writable: true,
        configurable: true,
        value: '?utm_source=toss'
    });
};

/**
 * 모든 Toss Mock 초기화
 */
export const resetTossMocks = () => {
    if (global.window) {
        delete global.window.getUserKeyForGame;
        delete global.window.graniteEvent;
        delete global.window.TossAds;
        delete global.window.TossNavigation;
    }

    localStorage.clear();
    process.env.VITE_PLATFORM = undefined;
};

/**
 * Toss 테스트 헬퍼 - 전체 설정
 */
export const setupTossTest = () => {
    mockTossEnvironment();
    mockGetUserKeyForGame();
    mockGraniteEvent();
    mockTossAds();
    mockTossNavigation();
    mockTossConsent(false); // 기본: 동의 안 함

    return {
        getUserKeyForGame: global.window.getUserKeyForGame,
        graniteEvent: global.window.graniteEvent,
        ads: global.window.TossAds,
        navigation: global.window.TossNavigation
    };
};

/**
 * Toss 테스트 헬퍼 - 정리
 */
export const teardownTossTest = () => {
    resetTossMocks();
};

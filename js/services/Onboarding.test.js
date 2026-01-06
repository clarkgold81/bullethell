/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthManager } from './AuthManager.js';
import { AnalyticsManager } from './AnalyticsManager.js';
import { AnalyticsEvents } from '../config/Constants.js';

// Mocks
vi.mock('../integrations/firebase/FirebaseManager.js', () => ({
    firebaseManager: {
        auth: {
            currentUser: null,
            onAuthStateChanged: vi.fn(() => () => {})
        },
        analytics: {}
    }
}));

vi.mock('../integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        ensureUserInitialized: vi.fn(),
        getUserProfile: vi.fn(),
        getUserByDeviceId: vi.fn()
    }
}));

vi.mock('firebase/app', () => ({
    initializeApp: vi.fn(),
    getApps: vi.fn(() => [])
}));

vi.mock('firebase/auth', () => ({
    getAuth: vi.fn(() => ({})),
    signInAnonymously: vi.fn(() => Promise.resolve({ user: { uid: 'test-uid' } })),
    onAuthStateChanged: vi.fn((auth, cb) => {
        return () => {};
    })
}));

vi.mock('firebase/analytics', () => ({
    getAnalytics: vi.fn(),
    logEvent: vi.fn(),
    setUserProperties: vi.fn()
}));

vi.mock('@apps-in-toss/web-framework', () => ({
    graniteEvent: vi.fn()
}));

// Mock CONFIG
vi.mock('../config/Config.js', () => ({
    default: {
        PLATFORM: 'WEB',
        isDev: true
    }
}));

describe('New User Onboarding Flow', () => {
    let authManager;

    beforeEach(async () => {
        vi.clearAllMocks();
        localStorage.clear();
        authManager = new AuthManager();
    });

    it('신규 유저가 처음 방문했을 때, localStorage에 CONSENT 데이터가 없어야 한다', () => {
        expect(localStorage.getItem('flash_dodge_consent')).toBeNull();
    });

    it('로그인 성공 시 Supabase 유저 초기화가 호출되어야 한다', async () => {
        // AuthManager.login() 내부에서 currentAuth.currentUser를 체크함
        // mock에서 이미 null이므로 별도 할당 없이 진행 (읽기전용 에러 방지)

        const user = await authManager.login();

        expect(user.uid).toBe('test-uid');
        const { signInAnonymously } = await import('firebase/auth');
        expect(signInAnonymously).toHaveBeenCalled();

        const { supabaseManager } = await import('../integrations/supabase/SupabaseManager.js');
        expect(supabaseManager.ensureUserInitialized).toHaveBeenCalledWith('test-uid', null);
    });

    it('이용약관 동의 분석 로그(View, Agree)가 정상 호출되는지 확인한다', () => {
        const logEventSpy = vi.spyOn(AnalyticsManager, 'logEvent');

        // 1. View 로그
        AnalyticsManager.logConsentView();
        expect(logEventSpy).toHaveBeenCalledWith(AnalyticsEvents.CONSENT_VIEW);

        // 2. Agree 로그
        AnalyticsManager.logConsentAgree();
        expect(logEventSpy).toHaveBeenCalledWith(AnalyticsEvents.CONSENT_AGREE);
    });

    it('ConsentPopup.hasConsented()는 로컬 스토리지 상태에 따라 올바른 값을 반환해야 한다', async () => {
        const { default: ConsentPopup } = await import('../ui/popups/ConsentPopup.js');
        // Mocking requirements for ConsentPopup constructor
        document.body.innerHTML = '<div id="consent-modal"></div>';
        const mockPopupManager = {};
        const popup = new ConsentPopup(mockPopupManager);

        expect(popup.hasConsented()).toBe(false);

        localStorage.setItem('flash_dodge_consent', 'true');
        expect(popup.hasConsented()).toBe(true);
    });
});

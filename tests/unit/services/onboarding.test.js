/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthManager } from '../../..js/../js/AuthManager.js';
import { AnalyticsManager } from '../../..js/../js/AnalyticsManager.js';
import { AnalyticsEvents } from '../../..js/config/Constants.js';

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

    it('? ê·œ ? ì?ê°€ ì²˜ìŒ ë°©ë¬¸?ˆì„ ?? localStorage??CONSENT ?°ì´?°ê? ?†ì–´???œë‹¤', () => {
        expect(localStorage.getItem('flash_dodge_consent')).toBeNull();
    });

    it('ë¡œê·¸???±ê³µ ??Supabase ? ì? ì´ˆê¸°?”ê? ?¸ì¶œ?˜ì–´???œë‹¤', async () => {
        // AuthManager.login() ?´ë??ì„œ currentAuth.currentUserë¥?ì²´í¬??
        // mock?ì„œ ?´ë? null?´ë?ë¡?ë³„ë„ ? ë‹¹ ?†ì´ ì§„í–‰ (?½ê¸°?„ìš© ?ëŸ¬ ë°©ì?)

        const user = await authManager.login();

        expect(user.uid).toBe('test-uid');
        const { signInAnonymously } = await import('firebase/auth');
        expect(signInAnonymously).toHaveBeenCalled();

        const { supabaseManager } = await import('../integrations/supabase/SupabaseManager.js');
        expect(supabaseManager.ensureUserInitialized).toHaveBeenCalledWith('test-uid', null);
    });

    it('?´ìš©?½ê? ?™ì˜ ë¶„ì„ ë¡œê·¸(View, Agree)ê°€ ?•ìƒ ?¸ì¶œ?˜ëŠ”ì§€ ?•ì¸?œë‹¤', () => {
        const logEventSpy = vi.spyOn(AnalyticsManager, 'logEvent');

        // 1. View ë¡œê·¸
        AnalyticsManager.logConsentView();
        expect(logEventSpy).toHaveBeenCalledWith(AnalyticsEvents.CONSENT_VIEW);

        // 2. Agree ë¡œê·¸
        AnalyticsManager.logConsentAgree();
        expect(logEventSpy).toHaveBeenCalledWith(AnalyticsEvents.CONSENT_AGREE);
    });

    it('ConsentPopup.hasConsented()??ë¡œì»¬ ?¤í† ë¦¬ì? ?íƒœ???°ë¼ ?¬ë°”ë¥?ê°’ì„ ë°˜í™˜?´ì•¼ ?œë‹¤', async () => {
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

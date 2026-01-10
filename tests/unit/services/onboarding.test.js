/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuthManager } from '@/services/AuthManager.js';
import { AnalyticsManager } from '@/services/AnalyticsManager.js';
import { AnalyticsEvents } from '@/config/Constants.js';
import { supabaseManager } from '@/integrations/supabase/SupabaseManager.js';

vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    },
    default: vi.fn().mockImplementation(() => ({
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    }))
}));

// Mocks
vi.mock('@/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        supabase: {
            auth: {
                getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
                signInAnonymously: vi.fn(),
                onAuthStateChange: vi.fn(() => ({
                    data: { subscription: { unsubscribe: vi.fn() } }
                }))
            }
        },
        ensureUserInitialized: vi.fn().mockResolvedValue({})
    }
}));

vi.mock('@/integrations/firebase/FirebaseManager.js', () => ({
    firebaseManager: {
        analytics: {}
    }
}));

vi.mock('@/config/Config.js', () => ({
    default: {
        PLATFORM: 'WEB',
        isDev: true
    }
}));

vi.mock('@apps-in-toss/web-framework', () => ({
    graniteEvent: vi.fn()
}));

describe('New User Onboarding Flow', () => {
    let authManager;

    beforeEach(async () => {
        vi.clearAllMocks();
        localStorage.clear();
        AuthManager.instance = null;
        authManager = new AuthManager();

        // window.location mock
        vi.stubGlobal('location', { hostname: 'localhost' });
    });

    it('신규 사용자가 처음 방문했을 때 localStorage에 CONSENT 데이터가 없어야 한다', () => {
        expect(localStorage.getItem('flash_dodge_consent')).toBeNull();
    });

    it('로그인 성공 후 Supabase 사용자 초기화가 호출되어야 한다', async () => {
        const mockUser = { id: 'test-user-id' };
        vi.mocked(supabaseManager.supabase.auth.signInAnonymously).mockResolvedValue({
            data: { user: mockUser, session: {} },
            error: null
        });

        const user = await authManager.login();

        expect(user.uid).toBe('test-user-id');
        expect(supabaseManager.supabase.auth.signInAnonymously).toHaveBeenCalled();
        expect(supabaseManager.ensureUserInitialized).toHaveBeenCalled();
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
        const { default: ConsentPopup } = await import('@/ui/popups/ConsentPopup.js');

        document.body.innerHTML = '<div id="consent-modal"></div>';
        const mockPopupManager = {};
        const popup = new ConsentPopup(mockPopupManager);

        expect(popup.hasConsented()).toBe(false);

        localStorage.setItem('flash_dodge_consent', 'true');
        expect(popup.hasConsented()).toBe(true);
    });
});
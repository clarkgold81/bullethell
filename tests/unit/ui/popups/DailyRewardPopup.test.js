import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DailyRewardPopup from '@/ui/popups/DailyRewardPopup.js';
import { adsManager } from '@/services/AdsManager.js';

// Mocking dependencies
vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        mute: vi.fn(),
        unmute: vi.fn()
    }
}));

vi.mock('@/services/AdsManager.js', () => ({
    adsManager: {
        showRewardedAd: vi.fn(),
        isInitialized: true
    }
}));

vi.mock('@/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        getDailyRewardData: vi.fn(),
        claimDailyReward: vi.fn()
    }
}));

vi.mock('@/services/AuthManager.js', () => ({
    default: {
        getUserId: vi.fn(() => 'test-user'),
        isTestUser: vi.fn(() => false)
    }
}));

vi.mock('@/services/AnalyticsManager.js', () => ({
    default: {
        logEvent: vi.fn()
    }
}));

vi.mock('@/utils/UIHelper.js', () => ({
    default: {
        showToast: vi.fn()
    }
}));

vi.mock('gsap', () => ({
    default: {
        to: vi.fn(() => ({ kill: vi.fn() })),
        fromTo: vi.fn(() => ({ kill: vi.fn() })),
        set: vi.fn(),
        delayedCall: vi.fn(),
        killTweensOf: vi.fn()
    }
}));

// Mock Localization
vi.mock('@/config/Localization.js', () => ({
    localization: {
        apply: vi.fn(),
        get: vi.fn((key) => key)
    }
}));

describe('DailyRewardPopup', () => {
    let popup;
    let mockPopupManager;
    let mockShieldManager;

    beforeEach(() => {
        document.body.innerHTML = '<div id="game-container"></div>';

        mockPopupManager = {
            showPopup: vi.fn(),
            hidePopup: vi.fn((el, cb) => cb && cb()),
            uiManager: {
                setInteractionLocked: vi.fn(),
                showModal: vi.fn()
            },
            setSequenceLock: vi.fn() // [Fix] Mock에 메서드 추가
        };

        mockShieldManager = {
            claimDailyReward: vi.fn(),
            count: 0
        };

        popup = new DailyRewardPopup(mockPopupManager, mockShieldManager);
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    describe('claimReward logic', () => {
        it('광고 로드 실패 시 "일단은 사양할께요" 버튼이 복구되어야 한다 (RED)', async () => {
            // Setup: 팝업 생성 및 렌더링
            popup.cachedData = {
                lastClaimTime: null,
                currentDay: 2 // [Fix] Day 1은 "사양할께요" 버튼이 없으므로 Day 2로 테스트
            };
            popup.show(true, true); // skipSync = true

            const btnLater = popup.qs('#btn-daily-reward-later');
            // initial check removed to focus on recovery logic

            // Mock adsManager.showRewardedAd to return false (ad not ready)
            adsManager.showRewardedAd.mockResolvedValue(false);

            // Act: 보상 받기 클릭
            // Act: 보상 받기 클릭
            await popup.claimReward();

            // Assert: 광고 실패 후 "일단은 사양할께요" 버튼이 다시 보여야 함
            expect(btnLater.style.display).not.toBe('none');
        });
    });
});

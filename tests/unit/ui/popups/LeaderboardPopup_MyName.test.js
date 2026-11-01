import { describe, it, expect, vi, beforeEach } from 'vitest';
import LeaderboardPopup from '../../../../js/ui/popups/LeaderboardPopup.js';
import { supabaseManager } from '../../../../js/integrations/supabase/SupabaseManager.js';
import authService from '../../../../js/services/AuthService.js';
import { persistenceService } from '../../../../js/services/PersistenceService.js';
import STORAGE_KEYS from '../../../../js/utils/StorageKeys.js';

// Mock dependencies
vi.mock('../../../../js/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        getLeaderboard: vi.fn(),
        getUserEntry: vi.fn(),
        preloadRankSnapshot: vi.fn().mockResolvedValue([]),
        profile: null
    }
}));

vi.mock('../../../../js/services/AuthService.js', () => ({
    default: {
        getUserId: vi.fn(),
        isTestUser: vi.fn().mockReturnValue(false)
    }
}));

vi.mock('../../../../js/services/PersistenceService.js', () => ({
    persistenceService: {
        getItem: vi.fn(),
        setItem: vi.fn()
    }
}));

vi.mock('../../../../js/services/SoundService.js', () => ({
    soundService: {
        playSFX: vi.fn()
    }
}));

vi.mock('../../../../js/services/AnalyticsService.js', () => ({
    default: {
        logEvent: vi.fn()
    }
}));

describe('LeaderboardPopup - My Name Display', () => {
    let popup;
    let mockPopupManager;

    beforeEach(() => {
        document.body.innerHTML = `
            <div id="leaderboard-modal">
                <div id="log-list-container"></div>
                <div id="my-rank-container"></div>
                <button id="btn-leaderboard-close"></button>
            </div>
        `;

        mockPopupManager = {
            handleNameChangeFlow: vi.fn()
        };

        vi.clearAllMocks();
        popup = new LeaderboardPopup(mockPopupManager);
    });

    it('should display cached player name instead of userId in myRankContainer when user is not in topEntries', async () => {
        const testUserId = 'test-uuid-1234-5678';
        const expectedNickName = 'SuperPlayer';

        authService.getUserId.mockReturnValue(testUserId);
        supabaseManager.getLeaderboard.mockResolvedValue([]);
        supabaseManager.getUserEntry.mockResolvedValue(null); // Fallback scenario
        persistenceService.getItem.mockImplementation((key) => {
            if (key === STORAGE_KEYS.PLAYER_NAME) return expectedNickName;
            return null;
        });

        await popup.fetchLeaderboard({});

        const myNameEl = document.querySelector('#my-rank-container .log-date');
        expect(myNameEl).not.toBeNull();
        expect(myNameEl.textContent).toBe(expectedNickName);
        expect(myNameEl.textContent).not.toBe(testUserId);
    });

    it('should fallback to Player when userEntry has userId as name and no cached name exists', async () => {
        const testUserId = 'test-uuid-9999-0000';

        authService.getUserId.mockReturnValue(testUserId);
        supabaseManager.getLeaderboard.mockResolvedValue([]);
        supabaseManager.getUserEntry.mockResolvedValue({
            id: testUserId,
            name: testUserId, // Malformed name as userId
            score: 100,
            rank: 50,
            isMe: true
        });
        persistenceService.getItem.mockReturnValue(null);
        supabaseManager.profile = null;

        await popup.fetchLeaderboard({});

        const myNameEl = document.querySelector('#my-rank-container .log-date');
        expect(myNameEl).not.toBeNull();
        expect(myNameEl.textContent).toBe('Player');
        expect(myNameEl.textContent).not.toBe(testUserId);
    });

    it('should fallback to Player in createItem if name matches userId', () => {
        const testUserId = 'uuid-danger-1234';
        authService.getUserId.mockReturnValue(testUserId);
        persistenceService.getItem.mockReturnValue(null);
        supabaseManager.profile = null;

        const item = {
            id: testUserId,
            name: testUserId,
            score: 50,
            rank: 10,
            isMe: true
        };

        const el = popup.createItem(item, true);
        const nameEl = el.querySelector('.log-date');
        expect(nameEl.textContent).toBe('Player');
    });
});

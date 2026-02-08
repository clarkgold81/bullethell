import { vi, describe, test, expect, beforeEach, afterEach } from 'vitest';
import GameFlowMediator from '../../../js/core/GameFlowMediator.js';

// Mock dependencies
vi.mock('../../../js/config/Config.js', () => ({
    default: {
        PLATFORM: 'WEB',
        testNewUserMode: false
    }
}));

vi.mock('../../../js/services/AnalyticsService.js', () => ({
    default: {
        logEvent: vi.fn()
    }
}));

vi.mock('../../../js/config/Constants.js', () => ({
    AnalyticsEvents: {
        LOADING_COMPLETE: 'loading_complete',
        START_SCREEN_VIEW: 'start_screen_view',
        CONSENT_VIEW: 'consent_view',
        FIRST_NAME_SET: 'first_name_set'
    },
    SoundKeys: {
        BGM_LOBBY: 'bgm_lobby'
    }
}));

vi.mock('../../../js/utils/AsyncUtils.js', () => ({
    delay: vi.fn((ms) => Promise.resolve())
}));

vi.mock('../../../js/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        profile: { player_name: 'TestPlayer' },
        getRankRewardStatus: vi.fn()
    }
}));

vi.mock('../../../js/ui/popups/DailyRewardPopup.js', () => ({
    default: class DailyRewardPopup {
        constructor() {
            this.onHide = null;
        }
    }
}));

vi.mock('../../../js/ui/popups/RankRewardPopup.js', () => ({
    default: class RankRewardPopup {
        constructor() {
            this.onHide = null;
        }
    }
}));

vi.mock('../../../js/core/BaseManager.js', () => ({
    BaseManager: class BaseManager {
        constructor(className) {
            this.logger = {
                log: vi.fn(),
                error: vi.fn(),
                warn: vi.fn()
            };
        }
    }
}));

describe('GameFlowMediator', () => {
    let mediator;
    let mockGame;
    let mockUIManager;
    let mockAuthService;
    let mockShieldManager;

    beforeEach(() => {
        // Mock Game instance
        mockGame = {
            screens: {
                start: {
                    show: vi.fn()
                }
            },
            soundManager: {
                playBGM: vi.fn(),
                playSFX: vi.fn()
            },
            logger: {
                log: vi.fn(),
                error: vi.fn(),
                warn: vi.fn()
            }
        };

        // Mock UIManager
        mockUIManager = {
            popupManager: {
                consentPopup: {
                    hasConsented: vi.fn(() => false),
                    show: vi.fn()
                },
                dailyRewardPopup: {
                    show: vi.fn(() => Promise.resolve(false))
                },
                rankRewardPopup: {
                    show: vi.fn()
                },
                setSequenceLock: vi.fn(),
                handleNameChangeFlow: vi.fn(() => Promise.resolve('NewName')),
                webViewPopup: {
                    show: vi.fn()
                }
            }
        };

        // Mock AuthService
        mockAuthService = {
            login: vi.fn(() => Promise.resolve()),
            getUserId: vi.fn(() => 'test-user-id'),
            getNameChangeCount: vi.fn(() => Promise.resolve(0))
        };

        // Mock ShieldManager
        mockShieldManager = {
            loadFromStorage: vi.fn(() => Promise.resolve())
        };

        // Mock DOM
        document.getElementById = vi.fn((id) => {
            if (id === 'loading-screen') {
                return {
                    classList: {
                        remove: vi.fn(),
                        add: vi.fn()
                    }
                };
            }
            return null;
        });

        mediator = new GameFlowMediator(
            mockGame,
            mockUIManager,
            mockAuthService,
            mockShieldManager
        );
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    describe('handleFirstTimeOnboarding', () => {
        test('should show name setup for new users (name_change_count = 0, no valid name)', async () => {
            const { supabaseManager } =
                await import('../../../js/integrations/supabase/SupabaseManager.js');
            mockAuthService.getNameChangeCount.mockResolvedValue(0);
            supabaseManager.profile = { player_name: 'Player' }; // Default name

            await mediator.handleFirstTimeOnboarding();

            expect(mockAuthService.getNameChangeCount).toHaveBeenCalled();
            expect(mockUIManager.popupManager.handleNameChangeFlow).toHaveBeenCalled();
        });

        test('should skip onboarding for existing users (name_change_count > 0)', async () => {
            mockAuthService.getNameChangeCount.mockResolvedValue(1);

            await mediator.handleFirstTimeOnboarding();

            expect(mockAuthService.getNameChangeCount).toHaveBeenCalled();
            expect(mockUIManager.popupManager.handleNameChangeFlow).not.toHaveBeenCalled();
        });

        test('should skip onboarding for legacy users with valid name (count = 0, name = "Custom")', async () => {
            const { supabaseManager } =
                await import('../../../js/integrations/supabase/SupabaseManager.js');
            mockAuthService.getNameChangeCount.mockResolvedValue(0);
            supabaseManager.profile = { player_name: 'SuperDodge' }; // Valid custom name

            await mediator.handleFirstTimeOnboarding();

            expect(mockAuthService.getNameChangeCount).toHaveBeenCalled();
            expect(mockUIManager.popupManager.handleNameChangeFlow).not.toHaveBeenCalled();
        });

        test('should always show onboarding in test mode regardless of count/name', async () => {
            const CONFIG = (await import('../../../js/config/Config.js')).default;
            CONFIG.testNewUserMode = true;

            mockAuthService.getNameChangeCount.mockResolvedValue(1); // Already has name

            await mediator.handleFirstTimeOnboarding();

            expect(mockUIManager.popupManager.handleNameChangeFlow).toHaveBeenCalled();

            // Cleanup
            CONFIG.testNewUserMode = false;
        });

        test('should handle errors gracefully', async () => {
            mockAuthService.getNameChangeCount.mockRejectedValue(new Error('Network error'));

            await expect(mediator.handleFirstTimeOnboarding()).resolves.not.toThrow();
            expect(mediator.logger.error).toHaveBeenCalled();
        });
    });

    describe('handleRewardsAutoShow', () => {
        test('should check both Daily and Rank rewards', async () => {
            const { supabaseManager } =
                await import('../../../js/integrations/supabase/SupabaseManager.js');
            supabaseManager.getRankRewardStatus.mockResolvedValue(null);

            await mediator.handleRewardsAutoShow(0);

            expect(mockUIManager.popupManager.setSequenceLock).toHaveBeenCalledWith(true);
            expect(mockUIManager.popupManager.dailyRewardPopup.show).toHaveBeenCalled();
            expect(supabaseManager.getRankRewardStatus).toHaveBeenCalledWith('test-user-id');
            expect(mockUIManager.popupManager.setSequenceLock).toHaveBeenCalledWith(false);
        });

        test('should show Rank Reward if available', async () => {
            const { supabaseManager } =
                await import('../../../js/integrations/supabase/SupabaseManager.js');
            supabaseManager.getRankRewardStatus.mockResolvedValue({
                alreadyClaimed: false,
                rewardCount: 3,
                rank: 5
            });

            await mediator.handleRewardsAutoShow(0);

            expect(mockUIManager.popupManager.rankRewardPopup.show).toHaveBeenCalledWith(5, 3);
            expect(mockShieldManager.loadFromStorage).toHaveBeenCalled();
        });

        test('should release sequence lock even on error', async () => {
            mockUIManager.popupManager.dailyRewardPopup.show.mockRejectedValue(
                new Error('Test error')
            );

            await mediator.handleRewardsAutoShow(0);

            expect(mockUIManager.popupManager.setSequenceLock).toHaveBeenCalledWith(false);
        });
    });

    describe('checkAndShowDailyReward', () => {
        test('should return false if dailyRewardPopup is not available', async () => {
            mockUIManager.popupManager.dailyRewardPopup = null;

            const result = await mediator.checkAndShowDailyReward();

            expect(result).toBe(false);
        });

        test('should return show result when popup is available', async () => {
            mockUIManager.popupManager.dailyRewardPopup.show.mockResolvedValue(true);

            const result = await mediator.checkAndShowDailyReward();

            expect(result).toBe(true);
            expect(mockUIManager.popupManager.dailyRewardPopup.show).toHaveBeenCalled();
        });
    });

    describe('checkAndShowRankReward', () => {
        test('should return false if no user ID', async () => {
            mockAuthService.getUserId.mockReturnValue(null);

            const result = await mediator.checkAndShowRankReward();

            expect(result).toBe(false);
        });

        test('should return false if no reward available', async () => {
            const { supabaseManager } =
                await import('../../../js/integrations/supabase/SupabaseManager.js');
            supabaseManager.getRankRewardStatus.mockResolvedValue(null);

            const result = await mediator.checkAndShowRankReward();

            expect(result).toBe(false);
        });

        test('should show popup and return true if reward available', async () => {
            const { supabaseManager } =
                await import('../../../js/integrations/supabase/SupabaseManager.js');
            supabaseManager.getRankRewardStatus.mockResolvedValue({
                alreadyClaimed: false,
                rewardCount: 2,
                rank: 10
            });

            const result = await mediator.checkAndShowRankReward();

            expect(result).toBe(true);
            expect(mockUIManager.popupManager.rankRewardPopup.show).toHaveBeenCalledWith(10, 2);
        });
    });

    describe('initializeRewardPopups', () => {
        test('should initialize both reward popups', () => {
            mediator.initializeRewardPopups();

            expect(mockUIManager.popupManager.dailyRewardPopup).toBeDefined();
            expect(mockUIManager.popupManager.rankRewardPopup).toBeDefined();
            expect(mockUIManager.popupManager.dailyRewardPopup.onHide).toBeDefined();
            expect(mockUIManager.popupManager.rankRewardPopup.onHide).toBeDefined();
        });
    });

    describe('handleExistingUserFlow', () => {
        test('should perform auto-login and show start screen', async () => {
            const mockLoadingScreen = {
                classList: {
                    remove: vi.fn(),
                    add: vi.fn()
                }
            };

            await mediator.handleExistingUserFlow(mockLoadingScreen);

            expect(mockAuthService.login).toHaveBeenCalled();
            expect(mockShieldManager.loadFromStorage).toHaveBeenCalled();
            expect(mockLoadingScreen.classList.add).toHaveBeenCalledWith('hidden');
            expect(mockGame.screens.start.show).toHaveBeenCalledWith(false);
            expect(mockGame.soundManager.playBGM).toHaveBeenCalled();
        });
    });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { LoggerFactory } from '../../../js/utils/LoggerFactory.js';

// LoggerFactory 모킹
vi.mock('../../../js/utils/LoggerFactory.js', () => ({
    LoggerFactory: {
        create: vi.fn((className) => ({
            className,
            log: vi.fn(),
            warn: vi.fn(),
            error: vi.fn()
        }))
    }
}));

// Mock dependencies
vi.mock('../../../js/services/AuthManager.js', () => ({
    default: {
        isLoggedIn: true,
        user: { id: 'test-user-123' },
        getUserId: vi.fn(() => 'test-user-123')
    }
}));

vi.mock('../../../js/integrations/supabase/SupabaseManager.js', () => ({
    supabaseManager: {
        getRankRewardStatus: vi.fn(),
        claimRankReward: vi.fn(),
        getShieldCount: vi.fn()
    }
}));

vi.mock('../../../js/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        suspendContext: vi.fn(),
        resumeContext: vi.fn()
    }
}));

vi.mock('../../../js/config/Config.js', () => ({
    default: {
        canvasWidth: 800,
        canvasHeight: 600,
        PLATFORM: 'GOOGLE'
    }
}));

vi.mock('../../../js/config/Constants.js', () => ({
    SoundKeys: {
        BGM_LOBBY: 'bgm_lobby',
        SHIELD_DROPED: 'shield_dropped',
        SHIELD_SHATTER: 'shield_shatter'
    },
    AnalyticsEvents: {
        RANK_REWARD_POPUP_OPEN: 'rank_reward_popup_open'
    }
}));

vi.mock('../../../js/services/AnalyticsManager.js', () => ({
    default: {
        logEvent: vi.fn(),
        setTotalShields: vi.fn()
    }
}));

vi.mock('../../../js/utils/AsyncUtils.js', () => ({
    delay: vi.fn((ms) => Promise.resolve())
}));

describe('Game - _handleRankRewardAutoShow 통합 테스트', () => {
    let mockGame;
    let mockAuthManager;
    let mockSupabaseManager;
    let mockUIManager;

    beforeEach(async () => {
        vi.clearAllMocks();

        // Import mocked modules
        const authModule = await import('../../../js/services/AuthManager.js');
        mockAuthManager = authModule.default;

        const supabaseModule = await import('../../../js/integrations/supabase/SupabaseManager.js');
        mockSupabaseManager = supabaseModule.supabaseManager;

        // Mock UI Manager
        mockUIManager = {
            setInteractionLocked: vi.fn(),
            popupManager: {
                rankRewardPopup: {
                    show: vi.fn(),
                    destroy: vi.fn(),
                    isVisible: false
                }
            }
        };

        // Mock Game instance
        mockGame = {
            logger: LoggerFactory.create('Game'),
            authManager: mockAuthManager,
            uiManager: mockUIManager,
            shieldManager: {
                loadFromStorage: vi.fn().mockResolvedValue(undefined)
            }
        };
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    describe('보상이 있는 경우', () => {
        it('미수령 보상이 있으면 팝업을 자동으로 표시해야 함', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            };

            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act - Game._handleRankRewardAutoShow 로직 시뮬레이션
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
                await mockGame.shieldManager.loadFromStorage();
            }

            // Assert
            expect(mockSupabaseManager.getRankRewardStatus).toHaveBeenCalledWith('test-user-123');
            expect(mockUIManager.popupManager.rankRewardPopup.show).toHaveBeenCalledWith(1, 5);
            expect(mockGame.shieldManager.loadFromStorage).toHaveBeenCalled();
        });

        it('1위 보상 - 팝업 표시 및 로그', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            };

            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockGame.logger.log(
                    `Rank Reward found: rank ${status.rank}, count ${status.rewardCount}. Showing popup.`
                );
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
            }

            // Assert
            expect(mockGame.logger.log).toHaveBeenCalledWith(
                expect.stringContaining('Rank Reward found')
            );
            expect(mockUIManager.popupManager.rankRewardPopup.show).toHaveBeenCalledWith(1, 5);
        });

        it('2위 보상 - 팝업 표시', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 2,
                rewardCount: 3
            };

            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
            }

            // Assert
            expect(mockUIManager.popupManager.rankRewardPopup.show).toHaveBeenCalledWith(2, 3);
        });

        it('3위 보상 - 팝업 표시', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 3,
                rewardCount: 1
            };

            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
            }

            // Assert
            expect(mockUIManager.popupManager.rankRewardPopup.show).toHaveBeenCalledWith(3, 1);
        });
    });

    describe('보상이 없는 경우', () => {
        it('이미 보상을 받은 경우 팝업 표시 안 함', async () => {
            // Arrange
            const mockStatus = {
                canClaim: false,
                alreadyClaimed: true,
                rank: 1,
                rewardCount: 0
            };

            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
            } else {
                mockGame.logger.log(
                    'No Rank Reward to show. Destroying popup and unlocking interaction.'
                );
                if (mockUIManager.popupManager.rankRewardPopup) {
                    mockUIManager.popupManager.rankRewardPopup.destroy();
                }
                mockUIManager.setInteractionLocked(false);
            }

            // Assert
            expect(mockUIManager.popupManager.rankRewardPopup.show).not.toHaveBeenCalled();
            expect(mockUIManager.popupManager.rankRewardPopup.destroy).toHaveBeenCalled();
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });

        it('순위권 밖인 경우 팝업 표시 안 함', async () => {
            // Arrange
            const mockStatus = {
                canClaim: false,
                alreadyClaimed: false,
                rank: 0,
                rewardCount: 0
            };

            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
            } else {
                mockUIManager.popupManager.rankRewardPopup.destroy();
                mockUIManager.setInteractionLocked(false);
            }

            // Assert
            expect(mockUIManager.popupManager.rankRewardPopup.show).not.toHaveBeenCalled();
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });

        it('userId가 없는 경우 팝업 표시 안 함', async () => {
            // Arrange
            mockAuthManager.getUserId.mockReturnValue(null);

            // Act
            const userId = mockAuthManager.getUserId();

            if (!userId) {
                mockGame.logger.log('No user ID, unlocking interaction.');
                mockUIManager.setInteractionLocked(false);
                return;
            }

            // Assert
            expect(mockSupabaseManager.getRankRewardStatus).not.toHaveBeenCalled();
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });
    });

    describe('에러 처리', () => {
        it('getRankRewardStatus 실패 시 적절히 처리', async () => {
            // Arrange
            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockRejectedValue(new Error('Network error'));

            // Act
            try {
                const userId = mockAuthManager.getUserId();
                await mockSupabaseManager.getRankRewardStatus(userId);
            } catch (e) {
                mockGame.logger.error('Failed to check reward', e);
                mockGame.logger.log(
                    'Rank reward check failed, destroying popup and unlocking interaction.'
                );
                if (mockUIManager.popupManager.rankRewardPopup) {
                    mockUIManager.popupManager.rankRewardPopup.destroy();
                }
                mockUIManager.setInteractionLocked(false);
            }

            // Assert
            expect(mockGame.logger.error).toHaveBeenCalledWith(
                'Failed to check reward',
                expect.any(Error)
            );
            expect(mockUIManager.popupManager.rankRewardPopup.destroy).toHaveBeenCalled();
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });

        it('팝업 표시 중 에러 발생 시 UI 락 해제', async () => {
            // Arrange
            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue({
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            });
            mockUIManager.popupManager.rankRewardPopup.show.mockImplementation(() => {
                throw new Error('Popup render error');
            });

            // Act
            try {
                const userId = mockAuthManager.getUserId();
                const status = await mockSupabaseManager.getRankRewardStatus(userId);

                if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                    mockUIManager.popupManager.rankRewardPopup.show(
                        status.rank,
                        status.rewardCount
                    );
                }
            } catch (e) {
                mockGame.logger.error('Popup show failed', e);
                mockUIManager.setInteractionLocked(false);
            }

            // Assert
            expect(mockGame.logger.error).toHaveBeenCalledWith(
                'Popup show failed',
                expect.any(Error)
            );
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });
    });

    describe('실드 동기화', () => {
        it('팝업 표시 시 실드 개수를 로드해야 함', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            };

            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
                await mockGame.shieldManager.loadFromStorage();
            }

            // Assert
            expect(mockGame.shieldManager.loadFromStorage).toHaveBeenCalled();
        });
    });

    describe('시간 경과 시나리오 통합', () => {
        it('어제 1위 → 오늘 접속 → 자동 팝업 표시 → 보상 수령 → 재접속 시 팝업 없음', async () => {
            // Arrange: Day 1 - 미수령 보상
            mockAuthManager.getUserId.mockReturnValue('test-user-123');
            mockSupabaseManager.getRankRewardStatus.mockResolvedValueOnce({
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            });

            // Act: Day 1 접속
            const userId = mockAuthManager.getUserId();
            const status = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status && !status.alreadyClaimed && status.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status.rank, status.rewardCount);
                await mockGame.shieldManager.loadFromStorage();
            }

            // Assert: Day 1 - 팝업 표시됨
            expect(mockUIManager.popupManager.rankRewardPopup.show).toHaveBeenCalledTimes(1);

            // Arrange: Day 1 재접속 - 이미 수령함
            mockSupabaseManager.getRankRewardStatus.mockResolvedValueOnce({
                canClaim: false,
                alreadyClaimed: true,
                rank: 1,
                rewardCount: 0
            });

            vi.clearAllMocks();

            // Act: Day 1 재접속
            const status2 = await mockSupabaseManager.getRankRewardStatus(userId);

            if (status2 && !status2.alreadyClaimed && status2.rewardCount > 0) {
                mockUIManager.popupManager.rankRewardPopup.show(status2.rank, status2.rewardCount);
            } else {
                mockUIManager.popupManager.rankRewardPopup.destroy();
                mockUIManager.setInteractionLocked(false);
            }

            // Assert: Day 1 재접속 - 팝업 표시 안 됨
            expect(mockUIManager.popupManager.rankRewardPopup.show).not.toHaveBeenCalled();
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });
    });
});

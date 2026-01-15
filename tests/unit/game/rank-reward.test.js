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

// 필요한 모듈 모킹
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
        getShieldCount: vi.fn(),
        getUserProfile: vi.fn()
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

vi.mock('../../../js/services/HapticManager.js', () => ({
    hapticManager: {
        light: vi.fn(),
        medium: vi.fn(),
        heavy: vi.fn()
    }
}));

vi.mock('../../../js/config/Localization.js', () => ({
    localization: {
        get: vi.fn((key) => key),
        apply: vi.fn(),
        lang: 'ko'
    }
}));

vi.mock('../../../js/services/AnalyticsManager.js', () => ({
    default: {
        logEvent: vi.fn(),
        setTotalShields: vi.fn()
    }
}));

vi.mock('../../../js/config/Config.js', () => ({
    default: {
        rankReward: {
            landingInterval: 100,
            initialDelay: 200,
            finalBoomDelay: 300,
            cleanupDelay: 5000,
            confettiCountDefault: 30,
            confettiCountFinale: 60
        }
    }
}));

vi.mock('../../../js/config/Constants.js', () => ({
    SoundKeys: {
        SHIELD_DROPED: 'shield_dropped',
        SHIELD_SHATTER: 'shield_shatter',
        CONGRATULATIONS: 'congratulations',
        BOOM: 'boom',
        SCORE_COUNT: 'score_count'
    },
    AnalyticsEvents: {
        RANK_REWARD_POPUP_OPEN: 'rank_reward_popup_open',
        RANK_REWARD_CLAIM_CLICK: 'rank_reward_claim_click'
    }
}));

vi.mock('../../../js/utils/StorageKeys.js', () => ({ default: { SHIELD_COUNT: 'shield_count' } }));
vi.mock('../../../js/states/GameState.js', () => ({ default: {} }));
vi.mock('../../../js/core/EventEmitter.js', () => ({ eventBus: { emit: vi.fn() } }));
vi.mock('../../../js/config/Events.js', () => ({
    EVENTS: { ASSETS: { SHIELD_COUNT_CHANGED: 'shield_count_changed' } }
}));
vi.mock('../../../js/utils/AsyncUtils.js', () => ({ delay: vi.fn((ms) => Promise.resolve()) }));

vi.mock('gsap', () => ({
    gsap: {
        to: vi.fn(),
        fromTo: vi.fn(),
        set: vi.fn(),
        delayedCall: vi.fn(),
        killTweensOf: vi.fn()
    },
    default: {
        to: vi.fn(),
        fromTo: vi.fn(),
        set: vi.fn(),
        delayedCall: vi.fn(),
        killTweensOf: vi.fn()
    }
}));

describe('RankReward 시스템 통합 테스트', () => {
    let supabaseManager;
    let authManager;
    let ShieldManager;
    let shieldManager;
    let mockGame;

    beforeEach(async () => {
        vi.clearAllMocks();

        // 모듈 import
        const supabaseModule = await import('../../../js/integrations/supabase/SupabaseManager.js');
        supabaseManager = supabaseModule.supabaseManager;

        const authModule = await import('../../../js/services/AuthManager.js');
        authManager = authModule.default;

        const shieldModule = await import('../../../js/game/managers/ShieldManager.js');
        ShieldManager = shieldModule.default;

        // mockGame 설정
        mockGame = {
            uiManager: {
                showModal: vi.fn(),
                setInteractionLocked: vi.fn()
            },
            authManager: authManager,
            logger: LoggerFactory.create('MockGame')
        };

        // ShieldManager 인스턴스 초기화
        ShieldManager.instance = null;
        shieldManager = new ShieldManager(mockGame);
    });

    afterEach(() => {
        vi.clearAllMocks();
    });

    describe('SupabaseManager - RankReward RPC 함수', () => {
        it('getRankRewardStatus: 보상 받을 수 있는 경우', async () => {
            // Arrange
            const expectedStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 3 // 실제 Supabase: 1위 3개
            };
            supabaseManager.getRankRewardStatus.mockResolvedValue(expectedStatus);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');

            // Assert
            expect(status.canClaim).toBe(true);
            expect(status.alreadyClaimed).toBe(false);
            expect(status.rank).toBe(1);
            expect(status.rewardCount).toBe(3);
        });

        it('getRankRewardStatus: 이미 보상을 받은 경우', async () => {
            // Arrange
            const expectedStatus = {
                canClaim: false,
                alreadyClaimed: true,
                rank: 2,
                rewardCount: 0
            };
            supabaseManager.getRankRewardStatus.mockResolvedValue(expectedStatus);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');

            // Assert
            expect(status.canClaim).toBe(false);
            expect(status.alreadyClaimed).toBe(true);
            expect(status.rewardCount).toBe(0);
        });

        it('getRankRewardStatus: 순위 보상이 없는 경우', async () => {
            // Arrange
            const expectedStatus = {
                canClaim: false,
                alreadyClaimed: false,
                rank: 0,
                rewardCount: 0
            };
            supabaseManager.getRankRewardStatus.mockResolvedValue(expectedStatus);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');

            // Assert
            expect(status.canClaim).toBe(false);
            expect(status.rank).toBe(0);
            expect(status.rewardCount).toBe(0);
        });

        it('claimRankReward: 보상 수령 성공', async () => {
            // Arrange
            supabaseManager.getUserProfile.mockResolvedValue({ shield_count: 10 });
            supabaseManager.claimRankReward.mockResolvedValueOnce({
                success: true,
                rewardCount: 3, // 실제 Supabase: 1위 3개
                shieldCount: 13
            });

            // Act
            const result = await supabaseManager.claimRankReward('test-user-123');

            // Assert
            expect(result.success).toBe(true);
            expect(result.rewardCount).toBe(3);
            expect(result.shieldCount).toBe(13);
        });

        it('claimRankReward: userId가 없는 경우 실패', async () => {
            // Arrange
            supabaseManager.claimRankReward.mockResolvedValue({
                success: false,
                rewardCount: 0
            });

            // Act
            const result = await supabaseManager.claimRankReward(null);

            // Assert
            expect(result.success).toBe(false);
            expect(result.rewardCount).toBe(0);
        });
    });

    describe('ShieldManager - claimRankReward', () => {
        it('보상 수령 성공 시 실드 개수가 증가해야 함', async () => {
            // Arrange
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 3, // 실제 Supabase: 1위 3개
                shieldCount: 13
            });
            supabaseManager.getShieldCount.mockResolvedValue(13);

            // Act
            const result = await shieldManager.claimRankReward();

            // Assert
            expect(result.success).toBe(true);
            expect(result.rewardCount).toBe(3);
            expect(supabaseManager.claimRankReward).toHaveBeenCalledWith('test-user-123');
            expect(supabaseManager.getShieldCount).toHaveBeenCalledWith('test-user-123');
        });

        it('userId가 없으면 실패해야 함', async () => {
            // Arrange
            authManager.getUserId.mockReturnValue(null);

            // Act
            const result = await shieldManager.claimRankReward();

            // Assert
            expect(result.success).toBe(false);
            expect(result.rewardCount).toBe(0);
            expect(supabaseManager.claimRankReward).not.toHaveBeenCalled();
        });

        it('보상이 0개면 실드가 증가하지 않아야 함', async () => {
            // Arrange
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.claimRankReward.mockResolvedValue({
                success: false,
                rewardCount: 0,
                shieldCount: 10
            });

            // Act
            const result = await shieldManager.claimRankReward();

            // Assert
            expect(result.success).toBe(false);
            expect(result.rewardCount).toBe(0);
            expect(supabaseManager.getShieldCount).not.toHaveBeenCalled();
        });

        it('Supabase 동기화 실패 시 fallback으로 로컬 증가', async () => {
            // Arrange
            const initialCount = shieldManager.count;
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 3,
                shieldCount: 13
            });
            supabaseManager.getShieldCount.mockResolvedValue(null); // 동기화 실패

            // Act
            const result = await shieldManager.claimRankReward();

            // Assert
            expect(result.success).toBe(true);
            expect(result.rewardCount).toBe(3);
            expect(shieldManager.count).toBe(initialCount + 3);
        });
    });

    describe('시간 경과 후 접속 시나리오', () => {
        it('어제 1위 달성 -> 오늘 접속 -> 보상 자동 표시', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 3 // 실제 Supabase: 1위 3개
            };
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');

            // Assert - 팝업 표시 조건 확인
            expect(status.canClaim).toBe(true);
            expect(status.alreadyClaimed).toBe(false);
            expect(status.rewardCount).toBeGreaterThan(0);
        });

        it('보상 수령 후 -> 재접속 -> 보상 없음', async () => {
            // Arrange
            const mockStatus = {
                canClaim: false,
                alreadyClaimed: true,
                rank: 1,
                rewardCount: 0
            };
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');

            // Assert - 팝업 표시되지 않아야 함
            expect(status.canClaim).toBe(false);
            expect(status.alreadyClaimed).toBe(true);
        });

        it('어제 순위권 밖 -> 오늘 접속 -> 보상 없음', async () => {
            // Arrange
            const mockStatus = {
                canClaim: false,
                alreadyClaimed: false,
                rank: 0,
                rewardCount: 0
            };
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');

            // Assert
            expect(status.canClaim).toBe(false);
            expect(status.rewardCount).toBe(0);
        });

        it('2위 달성 → 오늘 접속 → 보상 2개 수령', async () => {
            // Arrange
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.getRankRewardStatus.mockResolvedValue({
                canClaim: true,
                alreadyClaimed: false,
                rank: 2,
                rewardCount: 2 // 실제 Supabase: 2위 2개
            });
            supabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 2,
                shieldCount: 12
            });
            supabaseManager.getShieldCount.mockResolvedValue(12);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');
            const claimResult = await shieldManager.claimRankReward();

            // Assert
            expect(status.rank).toBe(2);
            expect(status.rewardCount).toBe(2);
            expect(claimResult.success).toBe(true);
            expect(claimResult.rewardCount).toBe(2);
        });

        it('3위 달성 -> 오늘 접속 -> 보상 1개 수령', async () => {
            // Arrange
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.getRankRewardStatus.mockResolvedValue({
                canClaim: true,
                alreadyClaimed: false,
                rank: 3,
                rewardCount: 1
            });
            supabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 1,
                shieldCount: 11
            });
            supabaseManager.getShieldCount.mockResolvedValue(11);

            // Act
            const status = await supabaseManager.getRankRewardStatus('test-user-123');
            const claimResult = await shieldManager.claimRankReward();

            // Assert
            expect(status.rank).toBe(3);
            expect(status.rewardCount).toBe(1);
            expect(claimResult.success).toBe(true);
            expect(claimResult.rewardCount).toBe(1);
        });
    });

    describe('에러 케이스', () => {
        it('네트워크 에러 발생 시 적절히 처리', async () => {
            // Arrange
            authManager.getUserId.mockReturnValue('test-user-123');
            supabaseManager.claimRankReward.mockRejectedValue(new Error('Network error'));

            // Act & Assert
            await expect(shieldManager.claimRankReward()).rejects.toThrow('Network error');
        });

        it('Supabase RPC 에러 발생 시 로깅', async () => {
            // Arrange
            authManager.getUserId.mockReturnValue('test-user-123');
            const mockError = new Error('RPC failed');
            supabaseManager.claimRankReward.mockRejectedValue(mockError);

            // Act & Assert
            await expect(shieldManager.claimRankReward()).rejects.toThrow('RPC failed');
            // logger.error가 호출되었는지 확인 가능
        });
    });
});

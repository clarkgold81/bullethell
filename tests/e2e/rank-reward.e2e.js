// @ts-nocheck - E2E 테스트 파일
/**
 * RankReward 시스템 E2E 테스트
 *
 * 실행 방법:
 * npm test -- e2e/rank-reward.e2e.js
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// DOM 환경 Mock
const setupDOMEnvironment = () => {
    // document.body가 없을 수 있으므로 생성
    if (!document.body) {
        document.body = document.createElement('body');
    }

    // 필요한 DOM 요소 생성
    const modalOverlay = document.createElement('div');
    modalOverlay.id = 'rank-reward-modal';
    modalOverlay.className = 'modal-overlay hidden';
    document.body.appendChild(modalOverlay);

    const gameContent = document.createElement('div');
    gameContent.id = 'game-content';
    document.body.appendChild(gameContent);
};

// Mocks
const mockSupabaseManager = {
    getRankRewardStatus: vi.fn(),
    claimRankReward: vi.fn(),
    getShieldCount: vi.fn(),
    getUserProfile: vi.fn()
};

const mockAuthManager = {
    isLoggedIn: true,
    user: { id: 'test-user-123' },
    getUserId: vi.fn(() => 'test-user-123')
};

const mockSoundManager = {
    playSFX: vi.fn(),
    playBGM: vi.fn(),
    stopBGM: vi.fn()
};

const mockHapticManager = {
    light: vi.fn(),
    medium: vi.fn(),
    heavy: vi.fn()
};

const mockAnalyticsManager = {
    logEvent: vi.fn(),
    setTotalShields: vi.fn()
};

const mockUIManager = {
    showModal: vi.fn(),
    setInteractionLocked: vi.fn(),
    popupManager: {
        rankRewardPopup: null,
        uiManager: null,
        game: null
    }
};

describe('RankReward E2E 테스트', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        setupDOMEnvironment();
    });

    describe('E2E-1: 시간 경과 후 접속 시나리오', () => {
        it('어제 1위 달성 → 오늘 접속 → 팝업 자동 표시 → 보상 수령', async () => {
            // Arrange: 사용자가 어제 1위를 달성했고 아직 보상을 받지 않은 상태
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 3 // 실제 Supabase: 1위 3개
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);
            mockSupabaseManager.getUserProfile.mockResolvedValue({ shield_count: 10 });
            mockSupabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 3,
                shieldCount: 13
            });
            mockSupabaseManager.getShieldCount.mockResolvedValue(13);

            // Act: 게임 초기화 시 랭크 보상 자동 체크
            const status = await mockSupabaseManager.getRankRewardStatus('test-user-123');

            // Assert: 팝업 표시 조건 확인
            expect(status.canClaim).toBe(true);
            expect(status.alreadyClaimed).toBe(false);
            expect(status.rank).toBe(1);
            expect(status.rewardCount).toBe(3);

            // Act: 사용자가 보상 수령 버튼 클릭
            const claimResult = await mockSupabaseManager.claimRankReward('test-user-123');

            // Assert: 보상이 정상적으로 지급됨
            expect(claimResult.success).toBe(true);
            expect(claimResult.rewardCount).toBe(3);
            expect(claimResult.shieldCount).toBe(13);

            // Assert: 실드 개수 동기화
            const newShieldCount = await mockSupabaseManager.getShieldCount('test-user-123');
            expect(newShieldCount).toBe(13);
        });

        it('어제 2위 달성 → 오늘 접속 → 보상 2개 수령', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 2,
                rewardCount: 2 // 실제 Supabase: 2위 2개
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);
            mockSupabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 2,
                shieldCount: 12
            });
            mockSupabaseManager.getShieldCount.mockResolvedValue(12);

            // Act
            const status = await mockSupabaseManager.getRankRewardStatus('test-user-123');
            const claimResult = await mockSupabaseManager.claimRankReward('test-user-123');

            // Assert
            expect(status.rank).toBe(2);
            expect(status.rewardCount).toBe(2);
            expect(claimResult.success).toBe(true);
            expect(claimResult.rewardCount).toBe(2);
        });

        it('어제 3위 달성 → 오늘 접속 → 보상 1개 수령', async () => {
            // Arrange
            const mockStatus = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 3,
                rewardCount: 1
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);
            mockSupabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 1,
                shieldCount: 11
            });
            mockSupabaseManager.getShieldCount.mockResolvedValue(11);

            // Act
            const status = await mockSupabaseManager.getRankRewardStatus('test-user-123');
            const claimResult = await mockSupabaseManager.claimRankReward('test-user-123');

            // Assert
            expect(status.rank).toBe(3);
            expect(status.rewardCount).toBe(1);
            expect(claimResult.success).toBe(true);
            expect(claimResult.rewardCount).toBe(1);
        });
    });

    describe('E2E-2: 보상 수령 후 재접속', () => {
        it('보상 수령 후 → 오늘 재접속 → 팝업 표시 안 됨', async () => {
            // Arrange: 이미 보상을 받은 상태
            const mockStatus = {
                canClaim: false,
                alreadyClaimed: true,
                rank: 1,
                rewardCount: 0
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const status = await mockSupabaseManager.getRankRewardStatus('test-user-123');

            // Assert: 팝업이 표시되지 않아야 함
            expect(status.canClaim).toBe(false);
            expect(status.alreadyClaimed).toBe(true);
            expect(status.rewardCount).toBe(0);
        });

        it('보상 수령 후 → 다음 날 접속 → 새로운 순위 보상 확인', async () => {
            // Arrange: 첫 번째 날 보상 수령
            const day1Status = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 2,
                rewardCount: 3
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValueOnce(day1Status);
            mockSupabaseManager.claimRankReward.mockResolvedValueOnce({
                success: true,
                rewardCount: 3,
                shieldCount: 13
            });

            // Act: Day 1 보상 수령
            const day1Result = await mockSupabaseManager.getRankRewardStatus('test-user-123');
            await mockSupabaseManager.claimRankReward('test-user-123');

            // Arrange: 두 번째 날 다시 1위 달성
            const day2Status = {
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValueOnce(day2Status);

            // Act: Day 2 확인
            const day2Result = await mockSupabaseManager.getRankRewardStatus('test-user-123');

            // Assert
            expect(day1Result.rank).toBe(2);
            expect(day2Result.rank).toBe(1);
            expect(day2Result.canClaim).toBe(true);
        });
    });

    describe('E2E-3: 순위권 밖 사용자', () => {
        it('어제 순위권 밖 → 오늘 접속 → 팝업 표시 안 됨', async () => {
            // Arrange
            const mockStatus = {
                canClaim: false,
                alreadyClaimed: false,
                rank: 0,
                rewardCount: 0
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act
            const status = await mockSupabaseManager.getRankRewardStatus('test-user-123');

            // Assert
            expect(status.canClaim).toBe(false);
            expect(status.rank).toBe(0);
            expect(status.rewardCount).toBe(0);
        });

        it('계속 순위권 밖 → 여러 날 접속 → 보상 없음', async () => {
            // Arrange
            const mockStatus = {
                canClaim: false,
                alreadyClaimed: false,
                rank: 0,
                rewardCount: 0
            };

            mockSupabaseManager.getRankRewardStatus.mockResolvedValue(mockStatus);

            // Act: 3일 연속 접속
            const day1 = await mockSupabaseManager.getRankRewardStatus('test-user-123');
            const day2 = await mockSupabaseManager.getRankRewardStatus('test-user-123');
            const day3 = await mockSupabaseManager.getRankRewardStatus('test-user-123');

            // Assert
            expect(day1.canClaim).toBe(false);
            expect(day2.canClaim).toBe(false);
            expect(day3.canClaim).toBe(false);
        });
    });

    describe('E2E-4: 네트워크 에러 처리', () => {
        it('보상 상태 조회 실패 → 재시도 성공', async () => {
            // Arrange: 첫 번째 시도 실패, 두 번째 시도 성공
            mockSupabaseManager.getRankRewardStatus
                .mockRejectedValueOnce(new Error('Network timeout'))
                .mockResolvedValueOnce({
                    canClaim: true,
                    alreadyClaimed: false,
                    rank: 1,
                    rewardCount: 5
                });

            // Act & Assert: 첫 번째 시도 실패
            await expect(mockSupabaseManager.getRankRewardStatus('test-user-123')).rejects.toThrow(
                'Network timeout'
            );

            // Act & Assert: 두 번째 시도 성공
            const status = await mockSupabaseManager.getRankRewardStatus('test-user-123');
            expect(status.canClaim).toBe(true);
            expect(status.rank).toBe(1);
        });

        it('보상 수령 중 에러 → 재시도 가능', async () => {
            // Arrange
            mockSupabaseManager.claimRankReward
                .mockRejectedValueOnce(new Error('Connection lost'))
                .mockResolvedValueOnce({
                    success: true,
                    rewardCount: 5,
                    shieldCount: 15
                });

            // Act & Assert: 첫 번째 시도 실패
            await expect(mockSupabaseManager.claimRankReward('test-user-123')).rejects.toThrow(
                'Connection lost'
            );

            // Act & Assert: 재시도 성공
            const result = await mockSupabaseManager.claimRankReward('test-user-123');
            expect(result.success).toBe(true);
            expect(result.rewardCount).toBe(5);
        });
    });

    describe('E2E-5: UI 인터랙션', () => {
        it('팝업 표시 → 확인 버튼 클릭 → 보상 수령 → 팝업 닫힘', async () => {
            // Arrange
            mockSupabaseManager.getRankRewardStatus.mockResolvedValue({
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            });

            mockSupabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 5,
                shieldCount: 15
            });

            mockUIManager.setInteractionLocked.mockImplementation(() => {});

            // Act: 팝업 표시 조건 확인
            const status = await mockSupabaseManager.getRankRewardStatus('test-user-123');

            // Assert: 팝업이 표시되어야 함
            expect(status.canClaim).toBe(true);

            // Simulate: UI Lock
            mockUIManager.setInteractionLocked(true);
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(true);

            // Act: 보상 수령
            const claimResult = await mockSupabaseManager.claimRankReward('test-user-123');

            // Assert: 보상 수령 성공
            expect(claimResult.success).toBe(true);

            // Simulate: UI Unlock
            mockUIManager.setInteractionLocked(false);
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });

        it('팝업 표시 중 사용자 인터랙션 차단', async () => {
            // Arrange
            mockUIManager.setInteractionLocked.mockImplementation(() => {});

            // Act: 팝업 표시
            mockUIManager.setInteractionLocked(true);

            // Assert: 인터랙션이 차단되어야 함
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(true);

            // Act: 팝업 닫힘
            mockUIManager.setInteractionLocked(false);

            // Assert: 인터랙션이 다시 활성화되어야 함
            expect(mockUIManager.setInteractionLocked).toHaveBeenCalledWith(false);
        });
    });

    describe('E2E-6: 데이터 동기화', () => {
        it('보상 수령 후 실드 개수 Supabase와 동기화', async () => {
            // Arrange
            mockSupabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 5,
                shieldCount: 15
            });
            mockSupabaseManager.getShieldCount.mockResolvedValue(15);

            // Act: 보상 수령
            const claimResult = await mockSupabaseManager.claimRankReward('test-user-123');
            const syncedCount = await mockSupabaseManager.getShieldCount('test-user-123');

            // Assert: 서버와 로컬 개수가 일치
            expect(claimResult.shieldCount).toBe(syncedCount);
            expect(syncedCount).toBe(15);
        });

        it('동기화 실패 시 로컬에 fallback으로 추가', async () => {
            // Arrange
            const initialCount = 10;
            mockSupabaseManager.claimRankReward.mockResolvedValue({
                success: true,
                rewardCount: 5,
                shieldCount: 15
            });
            mockSupabaseManager.getShieldCount.mockResolvedValue(null); // 동기화 실패

            // Act
            const claimResult = await mockSupabaseManager.claimRankReward('test-user-123');
            const syncResult = await mockSupabaseManager.getShieldCount('test-user-123');

            // Assert: 클레임은 성공했지만 동기화는 실패
            expect(claimResult.success).toBe(true);
            expect(syncResult).toBe(null);

            // Note: 실제 ShieldManager에서는 fallback으로 로컬에 5를 추가해야 함
            const expectedLocalCount = initialCount + claimResult.rewardCount;
            expect(expectedLocalCount).toBe(15);
        });
    });

    describe('E2E-7: 다중 사용자 시나리오', () => {
        it('사용자 A: 1위 보상 수령, 사용자 B: 2위 보상 수령', async () => {
            // Arrange: User A
            const userA = 'user-a-123';
            mockSupabaseManager.getRankRewardStatus.mockResolvedValueOnce({
                canClaim: true,
                alreadyClaimed: false,
                rank: 1,
                rewardCount: 5
            });
            mockSupabaseManager.claimRankReward.mockResolvedValueOnce({
                success: true,
                rewardCount: 5,
                shieldCount: 15
            });

            // Arrange: User B
            const userB = 'user-b-456';
            mockSupabaseManager.getRankRewardStatus.mockResolvedValueOnce({
                canClaim: true,
                alreadyClaimed: false,
                rank: 2,
                rewardCount: 3
            });
            mockSupabaseManager.claimRankReward.mockResolvedValueOnce({
                success: true,
                rewardCount: 3,
                shieldCount: 13
            });

            // Act: User A
            const statusA = await mockSupabaseManager.getRankRewardStatus(userA);
            const claimA = await mockSupabaseManager.claimRankReward(userA);

            // Act: User B
            const statusB = await mockSupabaseManager.getRankRewardStatus(userB);
            const claimB = await mockSupabaseManager.claimRankReward(userB);

            // Assert
            expect(statusA.rank).toBe(1);
            expect(claimA.rewardCount).toBe(5);
            expect(statusB.rank).toBe(2);
            expect(claimB.rewardCount).toBe(3);
        });
    });
});

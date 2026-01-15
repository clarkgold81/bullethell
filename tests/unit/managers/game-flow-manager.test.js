import { describe, test, expect, beforeEach, vi } from 'vitest';
import GameFlowManager from '@/game/managers/GameFlowManager.js';
import GameState from '@/states/GameState.js';

vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        fadeOutBGM: vi.fn(),
        stopAllSFX: vi.fn(),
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

/**
 * GameFlowManager 테스트 모듈
 */
describe('GameFlowManager', () => {
    let mockGame;
    let manager;

    beforeEach(() => {
        // Mock Game Object
        mockGame = {
            stateManager: {
                changeState: vi.fn()
            },
            uiManager: {
                setGameUI: vi.fn(),
                setInteractionLocked: vi.fn(),
                popupManager: {
                    setSequenceLock: vi.fn()
                }
            },
            soundManager: {
                playBGM: vi.fn(),
                playSFX: vi.fn(),
                stopAllSFX: vi.fn()
            },
            adsManager: {
                showRewardedAd: vi.fn()
            },
            camera: {
                startZoomSequence: vi.fn()
            },
            screens: {
                gameover: {
                    hide: vi.fn(),
                    onReviveFailed: vi.fn()
                }
            },
            bulletManager: {
                reset: vi.fn()
            },
            bulletSpawner: {
                timer: 0,
                totalElapsed: 0,
                reset: vi.fn()
            },
            effectManager: {
                reset: vi.fn(),
                createImplosion: vi.fn().mockResolvedValue()
            },
            player: {
                x: 100,
                y: 100,
                targetX: 0,
                targetY: 0,
                setInvincible: vi.fn(),
                renderer: {
                    isPixi: true,
                    setVisible: vi.fn()
                }
            },
            startTime: 1000,
            deathTime: 0,
            hasRevived: false
        };

        manager = new GameFlowManager(mockGame);

        // Mock performance.now
        vi.stubGlobal('performance', {
            now: vi.fn(() => 0)
        });
    });

    describe('resumeGameAfterRevive', () => {
        test('일정시간 부활시간(startTime) 보정 및 경과 시간 확인', () => {
            // Given: 1000ms에 시작해서 5000ms에 사망 (4초 생존)
            mockGame.startTime = 1000;
            mockGame.deathTime = 5000;

            // 현재 시간을 10000ms (5초간 정지 후 부활)
            vi.mocked(performance.now).mockReturnValue(10000);

            // When
            manager.resumeGameAfterRevive();

            // Then: pauseDuration = 10000 - 5000 = 5000
            // Adjusted startTime = 1000 + 5000 = 6000
            expect(mockGame.startTime).toBe(6000);

            // 보정된 시작 시간(6000) 기준으로 현재(10000)까지 경과 시간은 사망 직전과 동일한 4초(4000ms)여야 함
            const elapsedAfterAdjust = 10000 - mockGame.startTime;
            expect(elapsedAfterAdjust).toBe(4000);
        });

        test('부활 시 상태가 PLAYING으로 변경되어야 함', () => {
            manager.resumeGameAfterRevive();
            expect(mockGame.stateManager.changeState).toHaveBeenCalledWith(GameState.PLAYING);
        });

        test('부활 시 무적 상태가 설정되어야 함', () => {
            manager.resumeGameAfterRevive();
            expect(mockGame.player.setInvincible).toHaveBeenCalledWith(true, expect.any(Number));
        });

        test('BulletSpawner의 totalElapsed가 pauseDuration만큼 보정되어야 함', () => {
            // Given
            mockGame.deathTime = 5000;
            mockGame.bulletSpawner.totalElapsed = 4; // 4초
            vi.mocked(performance.now).mockReturnValue(10000); // 5초 정지

            // When
            manager.resumeGameAfterRevive();

            // Then: 5초 정지 = 5000ms -> totalElapsed += 5
            expect(mockGame.bulletSpawner.totalElapsed).toBe(9);
        });
    });

    describe('handleRevive - 광고 후 부활 처리', () => {
        test('광고가 성공하면 부활 처리가 되어야 한다', async () => {
            // Given: 광고가 성공함
            mockGame.adsManager.showRewardedAd.mockResolvedValue(true);
            mockGame.hasRevived = false;

            // When: 부활 처리
            await manager.handleRevive();

            // Then: hasRevived가 true로 설정되어야 함
            expect(mockGame.hasRevived).toBe(true);
            expect(mockGame.screens.gameover.hide).toHaveBeenCalled();
            expect(mockGame.bulletManager.reset).toHaveBeenCalled();
            expect(mockGame.bulletSpawner.reset).toHaveBeenCalled();
            expect(mockGame.effectManager.reset).toHaveBeenCalled();
            expect(mockGame.stateManager.changeState).toHaveBeenCalledWith(GameState.PLAYING);
        });

        test('광고가 실패하면 부활 처리가 되지 않아야 한다', async () => {
            // Given: 광고가 실패함
            mockGame.adsManager.showRewardedAd.mockResolvedValue(false);
            mockGame.hasRevived = false;

            // When: 부활 처리
            await manager.handleRevive();

            // Then: hasRevived가 false로 유지되어야 함
            expect(mockGame.hasRevived).toBe(false);
            expect(mockGame.screens.gameover.hide).not.toHaveBeenCalled();
            expect(mockGame.screens.gameover.onReviveFailed).toHaveBeenCalled();
        });

        test('이미 부활한 경우 추가 부활이 불가능해야 한다', async () => {
            // Given: 이미 부활함
            mockGame.hasRevived = true;
            mockGame.adsManager.showRewardedAd.mockResolvedValue(true);

            // When: 부활 시도
            await manager.handleRevive();

            // Then: 광고가 표시되지 않아야 함
            expect(mockGame.adsManager.showRewardedAd).not.toHaveBeenCalled();
        });

        test('부활 처리 중 중복 호출이 차단되어야 한다', async () => {
            // Given: 광고가 느리게 응답함
            let resolveAd;
            mockGame.adsManager.showRewardedAd.mockReturnValue(
                new Promise((resolve) => {
                    resolveAd = resolve;
                })
            );
            mockGame.hasRevived = false;

            // When: 부활을 두 번 호출
            const promise1 = manager.handleRevive();
            const promise2 = manager.handleRevive();

            // Then: 두 번째 호출은 즉시 반환되어야 함
            await promise2;
            expect(mockGame.adsManager.showRewardedAd).toHaveBeenCalledTimes(1);

            // 첫 번째 호출 완료
            resolveAd(true);
            await promise1;
        });
    });
});

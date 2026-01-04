import { describe, test, expect, beforeEach, vi } from 'vitest';
import GameFlowManager from './GameFlowManager.js';
import GameState from '../../states/GameState.js';

/**
 * GameFlowManager 유닛 테스트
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
                setInteractionLocked: vi.fn()
            },
            soundManager: {
                playBGM: vi.fn(),
                playSFX: vi.fn()
            },
            player: {
                x: 100,
                y: 100,
                targetX: 0,
                targetY: 0,
                setInvincible: vi.fn()
            },
            bulletSpawner: {
                timer: 0,
                totalElapsed: 0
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
        test('부활 후 startTime이 정지된 시간만큼 정확하게 조정되어야 한다', () => {
            // Given: 1000ms에 시작해서 5000ms에 죽음 (4초 플레이)
            mockGame.startTime = 1000;
            mockGame.deathTime = 5000;

            // 현재 시간은 10000ms (5초간 정지됨)
            vi.mocked(performance.now).mockReturnValue(10000);

            // When
            manager.resumeGameAfterRevive();

            // Then: pauseDuration = 10000 - 5000 = 5000
            // Adjusted startTime = 1000 + 5000 = 6000
            expect(mockGame.startTime).toBe(6000);

            // 검증: 현재 시간(10000) - 새로운 시작 시간(6000) = 이전 플레이 시간(4000)이 유지되어야 함
            const elapsedAfterAdjust = 10000 - mockGame.startTime;
            expect(elapsedAfterAdjust).toBe(4000);
        });

        test('부활 후 상태가 PLAYING으로 변경되어야 한다', () => {
            manager.resumeGameAfterRevive();
            expect(mockGame.stateManager.changeState).toHaveBeenCalledWith(GameState.PLAYING);
        });

        test('부활 후 무적 상태가 적용되어야 한다', () => {
            manager.resumeGameAfterRevive();
            expect(mockGame.player.setInvincible).toHaveBeenCalledWith(true, expect.any(Number));
        });

        test('BulletSpawner의 totalElapsed도 pauseDuration만큼 증가해야 한다', () => {
            // Given
            mockGame.deathTime = 5000;
            mockGame.bulletSpawner.totalElapsed = 4; // 4초
            vi.mocked(performance.now).mockReturnValue(10000); // 5초 정지

            // When
            manager.resumeGameAfterRevive();

            // Then: 5초 = 5000ms -> totalElapsed += 5
            expect(mockGame.bulletSpawner.totalElapsed).toBe(9);
        });
    });
});

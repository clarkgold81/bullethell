import { describe, test, expect, beforeEach, vi } from 'vitest';
import GameFlowManager from '@/game/managers/GameFlowManager.js';
import GameState from '@/states/GameState.js';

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
                setInvincible: vi.fn(),
                renderer: {
                    isPixi: true,
                    setVisible: vi.fn()
                }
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
});
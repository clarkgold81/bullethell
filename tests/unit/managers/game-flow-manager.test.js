import { describe, test, expect, beforeEach, vi } from 'vitest';
import GameFlowManager from '@/managers/GameFlowManager.js';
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

describe('GameFlowManager', () => {
    let mockGame;
    let manager;

    beforeEach(() => {
        mockGame = {
            stateManager: {
                changeState: vi.fn()
            },
            uiManager: {
                setGameUI: vi.fn(),
                setDevMode: vi.fn(),
                popupManager: {
                    setSequenceLock: vi.fn(),
                    leaderboardPopup: { invalidateCache: vi.fn() }
                }
            },
            soundManager: {
                playBGM: vi.fn(),
                playSFX: vi.fn(),
                fadeOutBGM: vi.fn(),
                stopAllSFX: vi.fn()
            },
            camera: {
                startZoomSequence: vi.fn()
            },
            screens: {
                gameover: {
                    show: vi.fn(),
                    showNewRecordBadge: vi.fn()
                }
            },
            effectManager: {
                createExplosion: vi.fn(),
                shakeScreen: vi.fn()
            },
            player: {
                x: 100,
                y: 100,
                targetX: 0,
                targetY: 0
            },
            startTime: 1000,
            deathTime: 5000,
            score: 0
        };

        manager = new GameFlowManager(mockGame);

        vi.stubGlobal('performance', {
            now: vi.fn(() => 5000)
        });
    });

    describe('handleGameOver', () => {
        test('게임 오버 상태로 변경 및 이펙트/카메라 연출 실행', () => {
            manager.handleGameOver();
            expect(mockGame.stateManager.changeState).toHaveBeenCalledWith(GameState.GAME_OVER);
            expect(mockGame.camera.startZoomSequence).toHaveBeenCalledWith('gameover', 100, 100);
            expect(mockGame.effectManager.createExplosion).toHaveBeenCalled();
            expect(mockGame.effectManager.shakeScreen).toHaveBeenCalled();
            expect(mockGame.soundManager.fadeOutBGM).toHaveBeenCalled();
        });
    });

    describe('showGameOverScreen', () => {
        test('게임 오버 화면 표시 및 최종 점수 계산', async () => {
            await manager.showGameOverScreen();
            expect(mockGame.screens.gameover.show).toHaveBeenCalledWith(
                expect.objectContaining({
                    points: expect.any(Number),
                    time: '4.00'
                })
            );
        });
    });
});

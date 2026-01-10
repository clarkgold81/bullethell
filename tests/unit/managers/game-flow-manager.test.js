import { describe, test, expect, beforeEach, vi } from 'vitest';
import GameFlowManager from '../../..js/../js/GameFlowManager.js';
import GameState from '../../..js/../states/GameState.js';

/**
 * GameFlowManager ? ë‹› ?ŒìŠ¤??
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
        test('ë¶€????startTime???•ì????œê°„ë§Œí¼ ?•í™•?˜ê²Œ ì¡°ì •?˜ì–´???œë‹¤', () => {
            // Given: 1000ms???œìž‘?´ì„œ 5000ms??ì£½ìŒ (4ì´??Œë ˆ??
            mockGame.startTime = 1000;
            mockGame.deathTime = 5000;

            // ?„ìž¬ ?œê°„?€ 10000ms (5ì´ˆê°„ ?•ì???
            vi.mocked(performance.now).mockReturnValue(10000);

            // When
            manager.resumeGameAfterRevive();

            // Then: pauseDuration = 10000 - 5000 = 5000
            // Adjusted startTime = 1000 + 5000 = 6000
            expect(mockGame.startTime).toBe(6000);

            // ê²€ì¦? ?„ìž¬ ?œê°„(10000) - ?ˆë¡œ???œìž‘ ?œê°„(6000) = ?´ì „ ?Œë ˆ???œê°„(4000)??? ì??˜ì–´????
            const elapsedAfterAdjust = 10000 - mockGame.startTime;
            expect(elapsedAfterAdjust).toBe(4000);
        });

        test('ë¶€?????íƒœê°€ PLAYING?¼ë¡œ ë³€ê²½ë˜?´ì•¼ ?œë‹¤', () => {
            manager.resumeGameAfterRevive();
            expect(mockGame.stateManager.changeState).toHaveBeenCalledWith(GameState.PLAYING);
        });

        test('ë¶€????ë¬´ì  ?íƒœê°€ ?ìš©?˜ì–´???œë‹¤', () => {
            manager.resumeGameAfterRevive();
            expect(mockGame.player.setInvincible).toHaveBeenCalledWith(true, expect.any(Number));
        });

        test('BulletSpawner??totalElapsed??pauseDurationë§Œí¼ ì¦ê??´ì•¼ ?œë‹¤', () => {
            // Given
            mockGame.deathTime = 5000;
            mockGame.bulletSpawner.totalElapsed = 4; // 4ì´?
            vi.mocked(performance.now).mockReturnValue(10000); // 5ì´??•ì?

            // When
            manager.resumeGameAfterRevive();

            // Then: 5ì´?= 5000ms -> totalElapsed += 5
            expect(mockGame.bulletSpawner.totalElapsed).toBe(9);
        });
    });
});

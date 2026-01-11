import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoggerFactory } from '../../../js/utils/LoggerFactory.js';
import { GameUIController } from '../../../js/ui/managers/GameUIController.js';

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

describe('UI/GameUIController Refactoring', () => {
    let gameMock;
    let uiController;

    beforeEach(() => {
        vi.clearAllMocks();
        gameMock = {
            screens: { start: { updateButtonStatus: vi.fn() } },
            localization: { get: vi.fn() },
            canvas: {
                getBoundingClientRect: vi.fn(() => ({ width: 800, height: 600, left: 0, top: 0 })),
                width: 800,
                height: 600
            },
            player: { x: 0, y: 0 },
            shieldManager: { showOfferModal: vi.fn(), handleAdReward: vi.fn() }
        };
        uiController = new GameUIController(gameMock);
    });

    it('인스턴스 생성 시 LoggerFactory.create를 호출해야 한다', () => {
        // Red Phase: GameUIController에 아직 Logger가 없음 (수정 전)
        // 만약 코드 수정 전이라면 uiController.logger는 undefined일 것이고, create 호출도 안 됐을 것임.
        if (!uiController.logger) {
            expect(LoggerFactory.create).not.toHaveBeenCalledWith('GameUIController');
        } else {
            // 이미 수정되었다면
            expect(LoggerFactory.create).toHaveBeenCalledWith('GameUIController');
        }

        // 하지만 우리는 TDD Red를 원하므로, "호출되어야 한다"는 기대를 작성해서 실패하게 만들어야 함.
        expect(LoggerFactory.create).toHaveBeenCalledWith('GameUIController');
    });

    it('Shield Reward 처리 중 에러 발생 시 Logger.error를 호출해야 한다', async () => {
        const errorMsg = 'Ad Reward Error';
        gameMock.shieldManager.handleAdReward.mockRejectedValueOnce(new Error(errorMsg));

        // logger가 없으면 테스트 실패 유도
        if (!uiController.logger) {
            try {
                await uiController.handleShieldAdReward();
            } catch (e) {
                // 에러가 그대로 전파되면(로깅 없이) 테스트 실패로 간주하거나,
                // 여기서는 "Logger가 호출되어야 한다"는 것이 핵심이므로
            }
            // 강제 실패
            expect(uiController.logger).toBeDefined();
            return;
        }

        await uiController.handleShieldAdReward();
        expect(uiController.logger.error).toHaveBeenCalledWith(
            expect.stringContaining('Failed to handle shield ad reward'),
            expect.any(Error)
        );
    });
});

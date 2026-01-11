import { describe, it, expect, vi, beforeEach } from 'vitest';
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

// Config 모킹
vi.mock('../../../js/config/Config.js', () => ({
    default: {
        canvasWidth: 800,
        canvasHeight: 600,
        gameplay: { playerStartYOffset: 100, playerLerp: 0.1 }
    }
}));

// PlayerRenderer 모킹
vi.mock('../../../js/entities/PlayerRenderer.js', () => ({
    default: class MockPlayerRenderer {
        setVisible(v) {}
    }
}));

describe('Entities/Player Refactoring', () => {
    let Player;
    let player;

    beforeEach(async () => {
        vi.clearAllMocks();
        const module = await import('../../../js/entities/Player.js');
        Player = module.default;
        player = new Player();
    });

    it('인스턴스 생성 시 Logger가 생성되어야 한다', () => {
        // Red Phase: 아직 Player.js에 Logger가 없음
        // 구현 전이므로 logger가 undefined일 것임.
        if (!player.logger) {
            expect(LoggerFactory.create).not.toHaveBeenCalledWith('Player');
        } else {
            expect(LoggerFactory.create).toHaveBeenCalledWith('Player');
        }

        // 최종적으로는 호출되어야 함을 확인해야 함 (실패 유도)
        expect(LoggerFactory.create).toHaveBeenCalledWith('Player');
    });
});

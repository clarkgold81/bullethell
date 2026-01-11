import { describe, it, expect, vi, beforeEach } from 'vitest';
import GameStateManager from '../../../js/states/GameStateManager.js';
import { BaseManager } from '../../../js/core/BaseManager.js';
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

// BaseManager import가 실제로 모킹된 LoggerFactory를 사용하는지 확인하기 위해
// BaseManager 모킹이 필요할 수 있으나, 여기서는 동적 import가 아닌 static import이므로
// 실제 BaseManager 코드가 로드됨. BaseManager 내부에서 LoggerFactory를 import하므로
// 위 mock이 적용되어야 함.

// 하지만 BaseManager 자체가 이미 ES Module이므로, 이를 상속받는 클래스를 테스트할 때
// BaseManager의 동작(싱글톤 등)이 방해가 될 수 있음.
// 여기서는 단순히 Logger 생성 여부와 메서드 호출 시 로그 찍히는지를 봅니다.

describe('States/GameStateManager Refactoring', () => {
    let gameStateManager;
    let mockGame;

    beforeEach(() => {
        vi.clearAllMocks();
        mockGame = { state: null };

        // BaseManager 상속 여부 확인을 위해 프로토타입 체인 검사가 유용할 수 있음
        // 하지만 여기선 동작 위주로 테스트

        // GameStateManager가 BaseManager를 상속받게 되면 super() 호출 필수.
        // 현재 코드는 아직 상속 전이므로 new GameStateManager(mockGame)만 호출.
        gameStateManager = new GameStateManager(mockGame);
    });

    it('인스턴스 생성 시 Logger가 생성되어야 한다 (리팩토링 후)', () => {
        // Red Phase: 현재는 Logger 없음
        if (!gameStateManager.logger) {
            // 실패 유도: logger가 없으면 실패
            expect(gameStateManager.logger).toBeDefined();
        } else {
            expect(LoggerFactory.create).toHaveBeenCalledWith('GameStateManager');
        }

        expect(gameStateManager.logger).toBeDefined();
    });
});

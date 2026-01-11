import { describe, it, expect, vi, beforeEach } from 'vitest';
import { bootstrapper } from '../../../js/core/Bootstrapper.js';
import { Logger } from '../../../js/utils/Logger.js';
import CONFIG from '../../../js/config/Config.js';

// ---- Mocks ----
vi.mock('../../../js/config/Config.js', () => ({
    default: {
        isDev: true,
        version: '1.0.0'
    }
}));
vi.mock('../../../js/services/PlatformManager.js', () => ({
    platformManager: { updateBannerHeightUI: vi.fn() }
}));
vi.mock('../../../js/services/AuthManager.js', () => ({
    default: { login: vi.fn().mockResolvedValue() }
}));
vi.mock('../../../js/utils/AsyncUtils.js', () => ({ delay: vi.fn().mockResolvedValue() }));
vi.mock('../../../js/utils/dev/TestManager.js', () => ({ default: class MockTestManager {} }));

describe('Core/Bootstrapper Refactoring', () => {
    let gameMock;

    beforeEach(() => {
        vi.clearAllMocks();
        // Bootstrapper는 싱글톤 인스턴스로 export 되므로 상태 초기화 필요
        bootstrapper.isInitialized = false;

        gameMock = {
            soundManager: { loadSounds: vi.fn().mockResolvedValue() }
        };

        // Document fonts mock
        Object.defineProperty(document, 'fonts', {
            value: { ready: Promise.resolve() },
            writable: true
        });
    });

    it('Bootstrapper 인스턴스는 logger 속성을 가져야 한다', () => {
        // Red Phase: 리팩토링 전이라 없음
        expect(bootstrapper.logger).toBeDefined();
        expect(bootstrapper.logger).toBeInstanceOf(Logger);
        expect(bootstrapper.logger.className).toBe('Bootstrapper');
    });

    it('boot 호출 시 Logger.log가 호출되어야 한다', async () => {
        // Logger가 없다면 테스트 실패 (Red)
        if (!bootstrapper.logger) {
            // 강제로 실패 유도
            expect(bootstrapper.logger).toBeDefined();
            return;
        }

        const logSpy = vi.spyOn(bootstrapper.logger, 'log');

        await bootstrapper.boot(gameMock);

        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Boot completed'));
    });

    it('boot 실패 시 Logger.error가 호출되어야 한다', async () => {
        // 임의의 치명적 에러 발생 가정 (하지만 현재 boot 로직상 catch 블록으로 떨어지려면 promise.all 에서 에러가 나거나 동기 에러여야 함)
        // platformManager가 에러를 던지도록 모킹
        const { platformManager } = await import('../../../js/services/PlatformManager.js');
        vi.mocked(platformManager.updateBannerHeightUI).mockImplementationOnce(() => {
            throw new Error('Test Error');
        });

        if (!bootstrapper.logger) {
            expect(bootstrapper.logger).toBeDefined();
            return;
        }

        const errorSpy = vi.spyOn(bootstrapper.logger, 'error');

        await expect(bootstrapper.boot(gameMock)).rejects.toThrow();
        expect(errorSpy).toHaveBeenCalledWith(
            expect.stringContaining('Critical boot failure'),
            expect.any(Object)
        );
    });
});

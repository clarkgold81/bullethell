import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ErrorBoundary from './ErrorBoundary.js';

describe('ErrorBoundary', () => {
    let errorBoundary;
    let mockGame;

    beforeEach(() => {
        // Mock Game
        mockGame = {
            destroy: vi.fn(),
            uiManager: {
                popupManager: {
                    systemPopup: {
                        show: vi.fn()
                    }
                }
            }
        };

        errorBoundary = new ErrorBoundary(mockGame);

        // Console mock to prevent noise
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(window, 'alert').mockImplementation(() => {});
    });

    afterEach(() => {
        if (errorBoundary) {
            errorBoundary.destroy();
        }
        vi.restoreAllMocks();
    });

    it('전역 에러가 발생하면 처리되어야 한다', () => {
        const error = new Error('Test Error');
        const event = new ErrorEvent('error', { error });

        // 초기화 (이전 테스트나 환경 에러 방지)
        errorBoundary.errorCount = 0;

        window.dispatchEvent(event);

        expect(errorBoundary.errorCount).toBeGreaterThanOrEqual(1);
        expect(errorBoundary.lastError).toBe(error);
    });

    it('동일한 에러 메시지는 짧은 시간 내에 중복 처리되지 않아야 한다 (디바운스)', () => {
        const error = new Error('Repeated Error');

        errorBoundary.handleError(error);
        errorBoundary.handleError(error);
        errorBoundary.handleError(error);

        expect(errorBoundary.errorCount).toBe(1);
    });

    it('에러가 단시간에 폭주하면 치명적 상태로 간주하고 게임을 정지해야 한다', () => {
        // 서로 다른 에러 메시지로 폭주 유도 (디바운스 우회)
        for (let i = 0; i < 15; i++) {
            errorBoundary.handleError(new Error(`Error ${i}`));
        }

        expect(errorBoundary.isFatal).toBe(true);
        expect(mockGame.destroy).toHaveBeenCalled();
    });

    it('unhandledrejection 이벤트도 캡처해야 한다', () => {
        const reason = 'Promise Rejected';
        const event = new PromiseRejectionEvent('unhandledrejection', {
            promise: Promise.resolve(),
            reason
        });

        window.dispatchEvent(event);

        expect(errorBoundary.errorCount).toBe(1);
        // Error 객체가 아닌 경우 문자열로 변환되어 저장됨
        expect(errorBoundary.lastError).toContain(reason);
    });
});

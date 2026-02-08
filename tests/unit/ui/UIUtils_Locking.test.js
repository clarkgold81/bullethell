import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UIUtils } from '../../../js/ui/utils/UIUtils.js';

describe('UIUtils (Button Locking)', () => {
    let uiUtils;
    let mockElement;

    beforeEach(() => {
        uiUtils = new LoggerAwareUIUtils();
        mockElement = {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            style: {
                pointerEvents: ''
            }
        };
    });

    // Logger를 무시하거나 모킹한 서브클래스 사용
    class LoggerAwareUIUtils extends UIUtils {
        constructor() {
            super();
            this.logger = {
                log: vi.fn(),
                error: vi.fn(),
                warn: vi.fn()
            };
        }
    }

    it('should lock element during async callback', async () => {
        let resolveCallback;
        const asyncPromise = new Promise((resolve) => {
            resolveCallback = resolve;
        });

        const callback = vi.fn().mockReturnValue(asyncPromise);
        uiUtils.bindFastClick(mockElement, callback);

        // Get the handler registered to mousedown
        const handler = mockElement.addEventListener.mock.calls.find(
            (call) => call[0] === 'mousedown'
        )[1];

        // First click
        const promise1 = handler({ type: 'mousedown' });

        expect(callback).toHaveBeenCalledTimes(1);
        expect(mockElement._isInteracting).toBe(true);
        expect(mockElement.style.pointerEvents).toBe('none');

        // Second click while first is still pending
        await handler({ type: 'mousedown' });
        expect(callback).toHaveBeenCalledTimes(1);

        // Resolve first click
        resolveCallback();
        await promise1;

        expect(mockElement._isInteracting).toBe(false);
        expect(mockElement.style.pointerEvents).toBe('');
    });

    it('should apply 300ms deadtime for sync callback', async () => {
        // NOTE: Using real timers here because Vitest fake timers sometimes hang with async/await
        const callback = vi.fn();
        uiUtils.bindFastClick(mockElement, callback);

        const handler = mockElement.addEventListener.mock.calls.find(
            (call) => call[0] === 'mousedown'
        )[1];

        // First click
        const promise1 = handler({ type: 'mousedown' });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(mockElement._isInteracting).toBe(true);

        // Immediate second click (should be blocked)
        await handler({ type: 'mousedown' });
        expect(callback).toHaveBeenCalledTimes(1);

        // Wait for it to unlock
        await promise1;
        expect(mockElement._isInteracting).toBe(false);

        // Third click
        await handler({ type: 'mousedown' });
        expect(callback).toHaveBeenCalledTimes(2);
    }, 2000); // 2s timeout

    it('should stay locked during long server calls', async () => {
        let resolveServer;
        const serverPromise = new Promise((resolve) => {
            resolveServer = resolve;
        });

        const callback = vi.fn().mockReturnValue(serverPromise);
        uiUtils.bindFastClick(mockElement, callback);

        const handler = mockElement.addEventListener.mock.calls.find(
            (call) => call[0] === 'mousedown'
        )[1];

        // Start server call
        const p = handler({ type: 'mousedown' });
        expect(mockElement._isInteracting).toBe(true);

        // Click multiple times
        await handler({ type: 'mousedown' });
        await handler({ type: 'mousedown' });
        expect(callback).toHaveBeenCalledTimes(1);

        resolveServer();
        await p;
        expect(mockElement._isInteracting).toBe(false);
    });

    it('should handle ad display scenario (async/await)', async () => {
        const callback = async () => {
            await new Promise((r) => setTimeout(r, 1000));
            return 'Ad Finished';
        };

        vi.useFakeTimers();
        uiUtils.bindFastClick(mockElement, callback);
        const handler = mockElement.addEventListener.mock.calls.find(
            (call) => call[0] === 'mousedown'
        )[1];

        const p = handler({ type: 'mousedown' });
        expect(mockElement._isInteracting).toBe(true);

        vi.advanceTimersByTime(1000);
        await p;
        expect(mockElement._isInteracting).toBe(false);
        vi.useRealTimers();
    });

    it('should handle errors in callback and still unlock', async () => {
        const callback = vi.fn().mockImplementation(() => {
            throw new Error('Test Error');
        });
        uiUtils.bindFastClick(mockElement, callback);

        const handler = mockElement.addEventListener.mock.calls.find(
            (call) => call[0] === 'mousedown'
        )[1];

        await handler({ type: 'mousedown' });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(mockElement._isInteracting).toBe(false);
    });
});

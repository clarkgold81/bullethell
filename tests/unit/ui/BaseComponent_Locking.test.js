import { describe, it, expect, vi, beforeEach } from 'vitest';
import BaseComponent from '../../../js/ui/BaseComponent.js';

class TestComponent extends BaseComponent {
    constructor() {
        super('test-element');
        this.element = {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            style: { pointerEvents: '' }
        };
    }
}

describe('BaseComponent (Event Locking)', () => {
    let component;
    let mockElement;

    beforeEach(() => {
        component = new TestComponent();
        mockElement = component.element;
    });

    it('should lock element during click event handler', async () => {
        let resolveCallback;
        const promise = new Promise((resolve) => {
            resolveCallback = resolve;
        });
        const handler = vi.fn().mockReturnValue(promise);

        component.addListener(mockElement, 'click', handler);

        // Get the actual wrapper handler
        const wrapperHandler = mockElement.addEventListener.mock.calls.find(
            (c) => c[0] === 'click'
        )[1];

        // Trigger first click
        const p1 = wrapperHandler({ type: 'click' });
        expect(handler).toHaveBeenCalledTimes(1);
        expect(mockElement._isInteracting).toBe(true);
        expect(mockElement.style.pointerEvents).toBe('none');

        // Trigger second click
        await wrapperHandler({ type: 'click' });
        expect(handler).toHaveBeenCalledTimes(1); // Blocked

        // Resolve first call
        resolveCallback();
        await p1;

        expect(mockElement._isInteracting).toBe(false);
        expect(mockElement.style.pointerEvents).toBe('');

        // Trigger third click
        await wrapperHandler({ type: 'click' });
        expect(handler).toHaveBeenCalledTimes(2);
    });

    it('should simulate ad/server call duration', async () => {
        vi.useFakeTimers();
        const handler = async () => {
            await new Promise((r) => setTimeout(r, 2000)); // Simulate 2s delay
            return 'Done';
        };
        const spy = vi.fn(handler);

        component.addListener(mockElement, 'click', spy);
        const wrapper = mockElement.addEventListener.mock.calls.find((c) => c[0] === 'click')[1];

        const p = wrapper({ type: 'click' });
        expect(mockElement._isInteracting).toBe(true);

        // Advance time during "Ad"
        vi.advanceTimersByTime(1000);
        await wrapper({ type: 'click' });
        expect(spy).toHaveBeenCalledTimes(1);

        // Finish "Ad"
        vi.advanceTimersByTime(1000);
        await p;

        expect(mockElement._isInteracting).toBe(false);
        vi.useRealTimers();
    });

    it('should handle non-object targets safely', () => {
        const windowMock = {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
        };
        const handler = vi.fn();
        component.addListener(windowMock, 'click', handler);

        const wrapper = windowMock.addEventListener.mock.calls[0][1];
        wrapper({ type: 'click' });
        expect(handler).toHaveBeenCalledTimes(1);
        // windowMock shouldn't have style but we should handle it without crashing
        expect(windowMock._isInteracting).toBe(true);
    });
});

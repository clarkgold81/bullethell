import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UIUtils } from '../../../js/ui/utils/UIUtils.js';

describe('UIUtils Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        const uiUtils = new UIUtils();
        expect(uiUtils.logger).toBeDefined();
        expect(uiUtils.logger.className).toBe('UIUtils');
    });

    it('엘리먼트 생성 시 Logger.log가 호출되어야 한다 (디버그용)', () => {
        const uiUtils = new UIUtils();
        const logSpy = vi.spyOn(uiUtils.logger, 'log');

        uiUtils.createElement('div', { id: 'test' });

        expect(logSpy).toHaveBeenCalledWith(
            expect.stringContaining('Creating element'),
            expect.any(Object)
        );
    });

    describe('createElement', () => {
        it('속성을 올바르게 설정해야 한다', () => {
            const uiUtils = new UIUtils();
            const el = uiUtils.createElement('div', {
                id: 'my-div',
                className: 'test-class',
                innerHTML: '<span>Hello</span>',
                'data-test': 'value'
            });

            expect(el.tagName).toBe('DIV');
            expect(el.id).toBe('my-div');
            expect(el.className).toBe('test-class');
            expect(el.innerHTML).toBe('<span>Hello</span>');
            expect(el.getAttribute('data-test')).toBe('value');
        });
    });

    describe('bindFastClick', () => {
        it('이벤트 리스너를 올바르게 바인딩해야 한다', () => {
            const uiUtils = new UIUtils();
            const el = document.createElement('div');
            const addSpy = vi.spyOn(el, 'addEventListener');
            const callback = vi.fn();

            uiUtils.bindFastClick(el, callback);

            expect(addSpy).toHaveBeenCalledWith('touchstart', expect.any(Function), {
                passive: false
            });
            expect(addSpy).toHaveBeenCalledWith('mousedown', expect.any(Function));
            expect(el._fastClickHandler).toBeDefined();
        });

        it('기존 핸들러가 있으면 제거해야 한다', () => {
            const uiUtils = new UIUtils();
            const el = document.createElement('div');
            const removeSpy = vi.spyOn(el, 'removeEventListener');

            // 기존 핸들러 모의 설정
            const oldHandler = vi.fn();
            el._fastClickHandler = oldHandler;

            uiUtils.bindFastClick(el, vi.fn());

            expect(removeSpy).toHaveBeenCalledWith('touchstart', oldHandler, false);
            expect(removeSpy).toHaveBeenCalledWith('mousedown', oldHandler);
        });

        it('touchstart 발생 시 e.preventDefault를 호출해야 한다', () => {
            const uiUtils = new UIUtils();
            const el = document.createElement('div');
            const callback = vi.fn();
            uiUtils.bindFastClick(el, callback);

            const event = new TouchEvent('touchstart', { cancelable: true });
            const preventSpy = vi.spyOn(event, 'preventDefault');

            el.dispatchEvent(event);

            expect(preventSpy).toHaveBeenCalled();
            expect(callback).toHaveBeenCalled();
        });

        it('mousedown 발생 시 이벤트를 그대로 전달해야 한다', () => {
            const uiUtils = new UIUtils();
            const el = document.createElement('div');
            const callback = vi.fn();
            uiUtils.bindFastClick(el, callback);

            const event = new MouseEvent('mousedown');
            el.dispatchEvent(event);

            expect(callback).toHaveBeenCalledWith(event);
        });
    });
});

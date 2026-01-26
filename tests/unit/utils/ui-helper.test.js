import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { UIHelper } from '@/ui/utils/UIHelper.js';

/**
 * UIHelper 클래스 테스트
 * Toast 메시지와 Loading Overlay 등 공통 UI 컴포넌트를 제공합니다.
 */
describe('UIHelper', () => {
    beforeEach(() => {
        // 각 테스트 전에 DOM 초기화
        document.body.innerHTML = '';
        // UIHelper의 정적 속성 초기화
        UIHelper.currentToast = null;
        UIHelper.loadingOverlay = null;
    });

    afterEach(() => {
        // 각 테스트 후 정리
        UIHelper.hideToast();
        UIHelper.hideLoadingOverlay();
        document.body.innerHTML = '';
    });

    describe('showToast', () => {
        it('Toast 메시지를 생성하고 DOM에 추가해야 함', () => {
            UIHelper.showToast('Test message');

            const toast = document.querySelector('.ui-toast');
            expect(toast).toBeTruthy();
            expect(toast.textContent).toContain('Test message');
        });

        it('Toast가 body에 추가되어야 함', () => {
            UIHelper.showToast('Test');

            const toast = document.querySelector('.ui-toast');
            expect(toast.parentNode).toBe(document.body);
        });

        it('기존 Toast가 있으면 제거하고 새로 생성해야 함', () => {
            UIHelper.showToast('First message');
            UIHelper.showToast('Second message');

            const toasts = document.querySelectorAll('.ui-toast');
            expect(toasts.length).toBe(1);
            expect(toasts[0].textContent).toContain('Second message');
        });
    });

    describe('hideToast', () => {
        it('Toast를 DOM에서 제거해야 함', () => {
            UIHelper.showToast('Test');
            expect(document.querySelector('.ui-toast')).toBeTruthy();

            UIHelper.hideToast();
            expect(document.querySelector('.ui-toast')).toBeFalsy();
        });

        it('Toast가 없을 때 호출해도 에러가 발생하지 않아야 함', () => {
            expect(() => UIHelper.hideToast()).not.toThrow();
        });
    });

    describe('showLoadingOverlay', () => {
        it('Loading Overlay를 생성하고 DOM에 추가해야 함', async () => {
            UIHelper.showLoadingOverlay();

            // GSAP 애니메이션이 비동기로 실행되므로 약간의 대기
            await new Promise((resolve) => setTimeout(resolve, 10));

            const overlay = document.querySelector('.ui-loading-overlay');
            expect(overlay).toBeTruthy();
        });

        it('Loading Overlay가 body에 추가되어야 함', async () => {
            UIHelper.showLoadingOverlay();

            await new Promise((resolve) => setTimeout(resolve, 10));

            const overlay = document.querySelector('.ui-loading-overlay');
            expect(overlay).toBeTruthy();
            expect(overlay.parentNode).toBe(document.body);
        });

        it('Loading Overlay에 스피너가 포함되어야 함', async () => {
            UIHelper.showLoadingOverlay();

            await new Promise((resolve) => setTimeout(resolve, 10));

            const spinner = document.querySelector('.loader-container');
            expect(spinner).toBeTruthy();
        });

        it('이미 Loading Overlay가 있으면 중복 생성하지 않아야 함', async () => {
            UIHelper.showLoadingOverlay();
            await new Promise((resolve) => setTimeout(resolve, 10));

            UIHelper.showLoadingOverlay();
            await new Promise((resolve) => setTimeout(resolve, 10));

            const overlays = document.querySelectorAll('.ui-loading-overlay');
            expect(overlays.length).toBe(1);
        });
    });

    describe('hideLoadingOverlay', () => {
        it('Loading Overlay를 DOM에서 제거해야 함', async () => {
            UIHelper.showLoadingOverlay();
            await new Promise((resolve) => setTimeout(resolve, 10));

            expect(document.querySelector('.ui-loading-overlay')).toBeTruthy();

            UIHelper.hideLoadingOverlay();
            expect(document.querySelector('.ui-loading-overlay')).toBeFalsy();
        });

        it('Loading Overlay가 없을 때 호출해도 에러가 발생하지 않아야 함', () => {
            expect(() => UIHelper.hideLoadingOverlay()).not.toThrow();
        });
    });

    describe('정적 메서드', () => {
        it('모든 메서드가 정적 메서드여야 함', () => {
            expect(typeof UIHelper.showToast).toBe('function');
            expect(typeof UIHelper.hideToast).toBe('function');
            expect(typeof UIHelper.showLoadingOverlay).toBe('function');
            expect(typeof UIHelper.hideLoadingOverlay).toBe('function');
        });

        it('인스턴스 생성 없이 사용 가능해야 함', () => {
            expect(() => {
                UIHelper.showToast('Test');
                UIHelper.hideToast();
                UIHelper.showLoadingOverlay();
                UIHelper.hideLoadingOverlay();
            }).not.toThrow();
        });
    });

    describe('EventBus 연동', () => {
        it('EVENTS.UI.SHOW_LOADING 이벤트 발생 시 showLoadingOverlay를 호출해야 함', async () => {
            const { eventBus } = await import('@/core/EventEmitter.js');
            const { EVENTS } = await import('@/config/Events.js');

            const showSpy = vi.spyOn(UIHelper, 'showLoadingOverlay');

            eventBus.emit(EVENTS.UI.SHOW_LOADING);

            expect(showSpy).toHaveBeenCalled();
        });

        it('EVENTS.UI.HIDE_LOADING 이벤트 발생 시 hideLoadingOverlay를 호출해야 함', async () => {
            const { eventBus } = await import('@/core/EventEmitter.js');
            const { EVENTS } = await import('@/config/Events.js');

            const hideSpy = vi.spyOn(UIHelper, 'hideLoadingOverlay');

            eventBus.emit(EVENTS.UI.HIDE_LOADING);

            expect(hideSpy).toHaveBeenCalled();
        });
    });
});

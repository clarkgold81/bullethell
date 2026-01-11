import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { UIHelper } from '../../../js/utils/UIHelper.js';
import { Logger } from '../../../js/utils/Logger.js';

// GSAP 모킹
vi.mock('gsap', () => ({
    default: {
        to: vi.fn(),
        fromTo: vi.fn(),
        killTweensOf: vi.fn(),
        delayedCall: vi.fn((delay, callback) => callback()) // 즉시 실행
    }
}));

describe('Utils/UIHelper Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        // UIHelper가 정적 클래스이므로 상태 초기화가 필요하다면 여기서 수행
        // 하지만 정적 속성(Logger) 초기화 여부를 확인하려면 모듈 리로드 등이 필요할 수 있음
        // 여기서는 이미 로드된 모듈에 대해 존재 여부를 확인
    });

    afterEach(() => {
        // DOM 정리
        document.body.innerHTML = '';
        UIHelper.currentToast = null;
        UIHelper.loadingOverlay = null;
    });

    it('UIHelper는 정적 logger 속성을 가져야 한다', () => {
        // 현재는 없음 -> Red
        expect(UIHelper.logger).toBeDefined();
        expect(UIHelper.logger).toBeInstanceOf(Logger);
        expect(UIHelper.logger.className).toBe('UIHelper');
    });

    it('showToast 호출 시 Logger.log가 호출되어야 한다', () => {
        // Logger가 없다면 에러 발생 -> Red
        const logSpy = vi.spyOn(UIHelper.logger, 'log');

        UIHelper.showToast('Test Message');

        expect(logSpy).toHaveBeenCalledWith(
            expect.stringContaining('Showing toast'),
            expect.any(Object)
        );
    });

    it('showLoadingOverlay 호출 시 Logger.log가 호출되어야 한다', () => {
        const logSpy = vi.spyOn(UIHelper.logger, 'log');

        UIHelper.showLoadingOverlay();

        expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Showing loading overlay'));
    });
});

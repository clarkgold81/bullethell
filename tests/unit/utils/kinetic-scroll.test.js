import { describe, it, expect, vi, beforeEach } from 'vitest';
import { KineticScroll } from '../../../js/ui/utils/KineticScroll.js';

describe('KineticScroll Refactoring', () => {
    let container;

    beforeEach(() => {
        vi.clearAllMocks();
        container = document.createElement('div');
        container.id = 'scroll-container';
        document.body.appendChild(container);
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        const scroll = new KineticScroll(container);
        expect(scroll.logger).toBeDefined();
        expect(scroll.logger.className).toBe('KineticScroll');
    });

    it('update 메서드 호출 시 Logger.log가 호출되어야 한다(디버그용 예시)', () => {
        const scroll = new KineticScroll(container);
        const logSpy = vi.spyOn(scroll.logger, 'log');

        scroll.update();
        // 실제 코드에서 update 시 로깅이 발생하는지 확인 (리팩토링 시 추가 가능)
        expect(logSpy).toHaveBeenCalled();
    });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AsyncUtils } from '../../../js/utils/AsyncUtils.js';

describe('AsyncUtils Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('retry 호출 시 에러가 발생하면 Logger.error를 사용해야 한다', async () => {
        // Logger 모킹을 위해 AsyncUtils 인스턴스가 사용하는 logger를 가로채야 함
        // static 메서드라면 Global Logger를 사용하거나 클래스 속성 Logger를 사용할 수 있음
        const loggerSpy = vi.spyOn(AsyncUtils.logger, 'error');

        const errorFunc = vi.fn().mockRejectedValue(new Error('Test Error'));

        try {
            await AsyncUtils.retry(errorFunc, 1, 10);
        } catch (e) {
            // Expected
        }

        expect(loggerSpy).toHaveBeenCalledWith(
            expect.stringContaining('Retry failed'),
            expect.any(Error)
        );
    });
});

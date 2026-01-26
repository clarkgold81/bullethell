import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SafeAreaUtil } from '../../../js/ui/utils/SafeAreaUtil.js';
import BaseSingleton from '../../../js/core/BaseSingleton.js';

describe('SafeAreaUtil Refactoring', () => {
    let safeAreaUtil;

    beforeEach(() => {
        vi.clearAllMocks();
        // 싱글톤 상태 초기화를 위해 static 속성 직접 리셋 (테스트용)
        SafeAreaUtil.instance = null;
        safeAreaUtil = new SafeAreaUtil();
    });

    it('BaseSingleton을 상속받아야 한다', () => {
        expect(safeAreaUtil).toBeInstanceOf(BaseSingleton);
    });

    it('생성 시 Logger가 올바르게 초기화되어야 한다', () => {
        expect(safeAreaUtil.logger).toBeDefined();
        expect(safeAreaUtil.logger.className).toBe('SafeAreaUtil');
    });

    it('updateSafeArea 호출 시 Logger.log를 사용해야 한다', () => {
        const logSpy = vi.spyOn(safeAreaUtil.logger, 'log');

        // CSS 변수 모킹 (실제 DOM 환경이 아니므로 로직 실행 여부만 체크)
        safeAreaUtil.updateSafeArea();

        expect(logSpy).toHaveBeenCalledWith(
            expect.stringContaining('Updating Safe Area'),
            expect.any(Object)
        );
    });
});

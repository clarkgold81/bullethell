import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Registry } from '../../../js/core/Registry.js';
import { Logger } from '../../../js/utils/Logger.js';

describe('Core/Registry Refactoring', () => {
    let registry;

    beforeEach(() => {
        registry = new Registry();
    });

    it('인스턴스 생성 시 Logger가 초기화되어야 한다', () => {
        // Red Phase: 리팩토링 전이라 없음
        expect(registry.logger).toBeDefined();
        expect(registry.logger).toBeInstanceOf(Logger);
        expect(registry.logger.className).toBe('Registry');
    });

    it('서비스 등록 시 덮어쓰기 경고가 Logger를 통해 기록되어야 한다', () => {
        const service1 = { id: 1 };
        const service2 = { id: 2 };

        registry.register('test', service1);

        // Logger가 안되어있으면 실패 (Red)
        if (!registry.logger) {
            expect(registry.logger).toBeDefined();
            return;
        }

        const warnSpy = vi.spyOn(registry.logger, 'warn');
        registry.register('test', service2);

        expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('이미 등록되어 있습니다'));
    });

    it('서비스를 찾을 수 없을 때 Logger.error는 호출되지 않고 Error만 throw해야 한다 (또는 에러 로그 포함)', () => {
        // Registry.js에서는 throw new Error를 하고 있음.
        // 만약 에러 로그도 남기도록 변경한다면 테스트 추가 필요.
        // 현재 요구사항은 "Logger 통합" 이므로, 에러 발생 전 에러 로그를 남기는지 확인해볼 수 있음.

        if (!registry.logger) {
            expect(registry.logger).toBeDefined();
            return;
        }

        const errorSpy = vi.spyOn(registry.logger, 'error');
        expect(() => registry.get('unknown')).toThrow();
        // 선택사항: throw 전에 로그를 남기는지? (현재는 안남김 -> 남기도록 수정할 것인가?
        // -> 보통 Get 실패는 크리티컬하므로 throw가 맞음. 로그는 선택)
    });

    it('registerFactory를 통해 등록된 서비스는 get 호출 시점에 생성되어야 한다 (Lazy Loading)', () => {
        const factory = vi.fn(() => ({ id: 'lazy-service' }));
        registry.registerFactory('lazy', factory);

        expect(factory).not.toHaveBeenCalled();

        const service = registry.get('lazy');
        expect(factory).toHaveBeenCalledOnce();
        expect(service.id).toBe('lazy-service');

        // 두 번째 호출 시에는 기존 인스턴스를 반환해야 함
        const service2 = registry.get('lazy');
        expect(factory).toHaveBeenCalledOnce();
        expect(service2).toBe(service);
    });
});

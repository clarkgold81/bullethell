import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LoggerFactory } from '../../../js/utils/LoggerFactory.js';

// LoggerFactory 모킹
vi.mock('../../../js/utils/LoggerFactory.js', () => ({
    LoggerFactory: {
        create: vi.fn((className) => ({ className, log: vi.fn(), warn: vi.fn(), error: vi.fn() }))
    }
}));

// BaseComponent 동적 임포트 (모킹 적용 후)
const BaseComponent = (await import('../../../js/ui/BaseComponent.js')).default;

// DOM Mock
const mockDiv = {
    firstElementChild: { id: 'test-el', tagName: 'DIV' },
    appendChild: vi.fn(),
    classList: { remove: vi.fn(), add: vi.fn() },
    style: { display: '' }
};
vi.stubGlobal('document', {
    getElementById: vi.fn(),
    createElement: vi.fn(() => mockDiv),
    body: { appendChild: vi.fn() }
});

describe('UI/BaseComponent Refactoring', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('BaseComponent는 LoggerFactory.create를 호출해야 한다', () => {
        new BaseComponent('test-id');

        // Red Phase: 현재 코드는 new Logger()를 직접 호출하므로 이 기대값은 실패해야 함
        expect(LoggerFactory.create).toHaveBeenCalledWith('BaseComponent');
    });
});

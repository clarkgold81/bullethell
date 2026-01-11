import { describe, it, expect } from 'vitest';
import { BaseManager } from '../../../js/core/BaseManager.js';
import { Logger } from '../../../js/utils/Logger.js';

// LoggerFactory가 Logger를 반환한다고 가정
// 실제 create 메서드는 Logger 인스턴스를 반환해야 함

describe('Core/BaseManager Refactoring', () => {
    class TestManager extends BaseManager {
        constructor() {
            super('TestManager');
        }
    }

    it('BaseManager 상속 클래스는 Logger 인스턴스를 가져야 한다', () => {
        const manager = new TestManager();
        expect(manager.logger).toBeDefined();
        expect(manager.logger).toBeInstanceOf(Logger);
        expect(manager.logger.className).toBe('TestManager');
    });
});

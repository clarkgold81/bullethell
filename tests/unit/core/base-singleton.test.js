import { describe, it, expect, beforeEach } from 'vitest';
import { BaseSingleton } from '@/core/BaseSingleton.js';

/**
 * BaseSingleton 클래스 테스트
 * Singleton 패턴의 Base 클래스로서 다중 인스턴스 생성을 방지합니다.
 */
describe('BaseSingleton', () => {
    // 테스트용 서브클래스
    class TestSingleton extends BaseSingleton {
        constructor() {
            super();
            // 기존 인스턴스가 반환된 경우 초기화 건너뛰기
            if (TestSingleton.instance !== this) return;
            this.value = 0;
        }
    }

    class AnotherSingleton extends BaseSingleton {
        constructor() {
            super();
            // 기존 인스턴스가 반환된 경우 초기화 건너뛰기
            if (AnotherSingleton.instance !== this) return;
            this.name = 'test';
        }
    }

    beforeEach(() => {
        // 각 테스트 전에 인스턴스 초기화
        TestSingleton.instance = null;
        AnotherSingleton.instance = null;
    });

    describe('Singleton 패턴 동작', () => {
        it('첫 번째 인스턴스 생성 시 정상적으로 생성되어야 함', () => {
            const instance = new TestSingleton();
            expect(instance).toBeInstanceOf(TestSingleton);
            expect(instance).toBeInstanceOf(BaseSingleton);
        });

        it('두 번째 인스턴스 생성 시 첫 번째 인스턴스를 반환해야 함', () => {
            const first = new TestSingleton();
            const second = new TestSingleton();

            expect(first).toBe(second);
        });

        it('여러 번 생성해도 항상 같은 인스턴스를 반환해야 함', () => {
            const instances = Array.from({ length: 10 }, () => new TestSingleton());

            instances.forEach((instance) => {
                expect(instance).toBe(instances[0]);
            });
        });

        it('인스턴스 상태가 공유되어야 함', () => {
            const first = new TestSingleton();
            const second = new TestSingleton();

            // first와 second는 완전히 같은 객체여야 함
            expect(second).toBe(first);

            // 같은 객체이므로 속성도 공유됨
            // 주의: first.value는 이미 0으로 초기화되어 있음
            expect(first.value).toBe(0);
            expect(second.value).toBe(0);

            // 값을 변경하면 양쪽에 모두 반영됨
            first.value = 42;
            expect(second.value).toBe(42);

            second.value = 100;
            expect(first.value).toBe(100);
        });
    });

    describe('다중 서브클래스 지원', () => {
        it('서로 다른 서브클래스는 독립적인 인스턴스를 가져야 함', () => {
            const testInstance = new TestSingleton();
            const anotherInstance = new AnotherSingleton();

            expect(testInstance).not.toBe(anotherInstance);
            expect(testInstance).toBeInstanceOf(TestSingleton);
            expect(anotherInstance).toBeInstanceOf(AnotherSingleton);
        });

        it('각 서브클래스는 자신만의 Singleton 인스턴스를 유지해야 함', () => {
            const test1 = new TestSingleton();
            const another1 = new AnotherSingleton();
            const test2 = new TestSingleton();
            const another2 = new AnotherSingleton();

            expect(test1).toBe(test2);
            expect(another1).toBe(another2);
            expect(test1).not.toBe(another1);
        });
    });

    describe('static instance 속성', () => {
        it('클래스에 static instance 속성이 있어야 함', () => {
            expect(TestSingleton).toHaveProperty('instance');
        });

        it('인스턴스 생성 전에는 instance가 null이어야 함', () => {
            expect(TestSingleton.instance).toBeNull();
        });

        it('인스턴스 생성 후에는 instance에 할당되어야 함', () => {
            const instance = new TestSingleton();
            expect(TestSingleton.instance).toBe(instance);
        });
    });
});

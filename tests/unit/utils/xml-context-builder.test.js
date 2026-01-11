import { describe, it, expect } from 'vitest';
import { XMLContextBuilder } from '@/utils/XMLContextBuilder.js';

/**
 * XMLContextBuilder 클래스 테스트
 * AI 프롬프트용 XML 형식 컨텍스트를 생성합니다.
 */
describe('XMLContextBuilder', () => {
    describe('기본 XML 생성', () => {
        it('빈 컨텍스트를 생성할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('TestContext');
            const xml = builder.build();

            expect(xml).toContain('<TestContext>');
            expect(xml).toContain('</TestContext>');
        });

        it('루트 태그명을 지정할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('CustomRoot');
            const xml = builder.build();

            expect(xml).toContain('<CustomRoot>');
            expect(xml).toContain('</CustomRoot>');
        });
    });

    describe('속성 추가', () => {
        it('문자열 속성을 추가할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('name', 'TestName');
            const xml = builder.build();

            expect(xml).toContain('<Property name="name">TestName</Property>');
        });

        it('숫자 속성을 추가할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('count', 42);
            const xml = builder.build();

            expect(xml).toContain('<Property name="count">42</Property>');
        });

        it('불린 속성을 추가할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('isActive', true);
            const xml = builder.build();

            expect(xml).toContain('<Property name="isActive">true</Property>');
        });

        it('null 값을 처리할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('nullable', null);
            const xml = builder.build();

            expect(xml).toContain('<Property name="nullable">null</Property>');
        });

        it('undefined 값을 처리할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('undefined', undefined);
            const xml = builder.build();

            expect(xml).toContain('<Property name="undefined">undefined</Property>');
        });
    });

    describe('배열 처리', () => {
        it('배열을 XML로 변환할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('items', ['a', 'b', 'c']);
            const xml = builder.build();

            expect(xml).toContain('<Property name="items">');
            expect(xml).toContain('<Item>a</Item>');
            expect(xml).toContain('<Item>b</Item>');
            expect(xml).toContain('<Item>c</Item>');
        });

        it('빈 배열을 처리할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('empty', []);
            const xml = builder.build();

            expect(xml).toContain('<Property name="empty">[]</Property>');
        });
    });

    describe('객체 처리', () => {
        it('중첩된 객체를 처리할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('user', { name: 'John', age: 30 });
            const xml = builder.build();

            expect(xml).toContain('<Property name="user">');
            expect(xml).toContain('name');
            expect(xml).toContain('John');
            expect(xml).toContain('age');
            expect(xml).toContain('30');
        });
    });

    describe('섹션 추가', () => {
        it('섹션을 추가할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addSection('State', (section) => {
                section.addProperty('status', 'active');
            });
            const xml = builder.build();

            expect(xml).toContain('<State>');
            expect(xml).toContain('<Property name="status">active</Property>');
            expect(xml).toContain('</State>');
        });

        it('여러 섹션을 추가할 수 있어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addSection('Section1', (s) => s.addProperty('a', 1));
            builder.addSection('Section2', (s) => s.addProperty('b', 2));
            const xml = builder.build();

            expect(xml).toContain('<Section1>');
            expect(xml).toContain('<Section2>');
        });
    });

    describe('메서드 체이닝', () => {
        it('메서드 체이닝이 가능해야 함', () => {
            const xml = new XMLContextBuilder('Context')
                .addProperty('name', 'Test')
                .addProperty('count', 5)
                .build();

            expect(xml).toContain('name');
            expect(xml).toContain('count');
        });
    });

    describe('XML 이스케이핑', () => {
        it('특수 문자를 이스케이프해야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('text', '<tag> & "quotes"');
            const xml = builder.build();

            // XML 특수 문자가 이스케이프되어야 함
            expect(xml).not.toContain('<tag>');
            expect(xml).toContain('&lt;');
            expect(xml).toContain('&amp;');
        });
    });

    describe('포맷팅', () => {
        it('들여쓰기가 적용되어야 함', () => {
            const builder = new XMLContextBuilder('Context');
            builder.addProperty('test', 'value');
            const xml = builder.build();

            // 들여쓰기 확인 (공백 또는 탭)
            expect(xml).toMatch(/\s+<Property/);
        });
    });
});

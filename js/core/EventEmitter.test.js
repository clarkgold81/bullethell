import { describe, it, expect, beforeEach } from 'vitest';
import EventEmitter from './EventEmitter.js';

describe('EventEmitter', () => {
    let emitter;

    beforeEach(() => {
        emitter = new EventEmitter();
    });

    it('이벤트를 구독하고 발행할 수 있어야 한다', () => {
        let called = false;
        let receivedData = null;

        emitter.on('test', (data) => {
            called = true;
            receivedData = data;
        });

        emitter.emit('test', { foo: 'bar' });

        expect(called).toBe(true);
        expect(receivedData).toEqual({ foo: 'bar' });
    });

    it('once는 한 번만 실행되어야 한다', () => {
        let count = 0;
        emitter.once('test', () => {
            count++;
        });

        emitter.emit('test');
        emitter.emit('test');

        expect(count).toBe(1);
    });

    it('hasListener는 리스너 존재 여부를 정확히 반환해야 한다', () => {
        const callback = () => {};

        expect(emitter.hasListener('test')).toBe(false);

        emitter.on('test', callback);
        expect(emitter.hasListener('test')).toBe(true);

        emitter.off('test', callback);
        expect(emitter.hasListener('test')).toBe(false);
        // Map에서도 완전히 제거되어야 함 (메모리 최적화)
        expect(emitter.events.has('test')).toBe(false);
    });
});

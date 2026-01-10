import { describe, it, expect, beforeEach } from 'vitest';
import EventEmitter from '@/core/EventEmitter.js';

describe('EventEmitter', () => {
    let emitter;

    beforeEach(() => {
        emitter = new EventEmitter();
    });

    it('??��???? ����??�� ����??????��????��', () => {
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

    it('once????���� ??��??��????��', () => {
        let count = 0;
        emitter.once('test', () => {
            count++;
        });

        emitter.emit('test');
        emitter.emit('test');

        expect(count).toBe(1);
    });

    it('hasListener??����??���� ????????Ȯ??��ȯ??�� ??��', () => {
        const callback = () => {};

        expect(emitter.hasListener('test')).toBe(false);

        emitter.on('test', callback);
        expect(emitter.hasListener('test')).toBe(true);

        emitter.off('test', callback);
        expect(emitter.hasListener('test')).toBe(false);
        // Map??��????��????��??��????(�޸�??����??
        expect(emitter.events.has('test')).toBe(false);
    });
});



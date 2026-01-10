import { describe, it, expect, beforeEach } from 'vitest';
import EventEmitter from '../../..js/../js/EventEmitter.js';

describe('EventEmitter', () => {
    let emitter;

    beforeEach(() => {
        emitter = new EventEmitter();
    });

    it('?´ë²¤?¸ë? êµ¬ë…?˜ê³  ë°œí–‰?????ˆì–´???œë‹¤', () => {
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

    it('once????ë²ˆë§Œ ?¤í–‰?˜ì–´???œë‹¤', () => {
        let count = 0;
        emitter.once('test', () => {
            count++;
        });

        emitter.emit('test');
        emitter.emit('test');

        expect(count).toBe(1);
    });

    it('hasListener??ë¦¬ìŠ¤??ì¡´ì¬ ?¬ë?ë¥??•í™•??ë°˜í™˜?´ì•¼ ?œë‹¤', () => {
        const callback = () => {};

        expect(emitter.hasListener('test')).toBe(false);

        emitter.on('test', callback);
        expect(emitter.hasListener('test')).toBe(true);

        emitter.off('test', callback);
        expect(emitter.hasListener('test')).toBe(false);
        // Map?ì„œ???„ì „???œê±°?˜ì–´????(ë©”ëª¨ë¦?ìµœì ??
        expect(emitter.events.has('test')).toBe(false);
    });
});

import { describe, it, expect, vi, beforeEach } from 'vitest';
import ObjectPool from '@/utils/ObjectPool.js';

vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    },
    default: vi.fn().mockImplementation(() => ({
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    }))
}));


describe('ObjectPool', () => {
    let createFn;
    let resetFn;
    let pool;

    beforeEach(() => {
        createFn = vi.fn(() => ({ id: Math.random() }));
        resetFn = vi.fn((obj, ...args) => {
            obj.resetProps = args;
        });
        pool = new ObjectPool(createFn, resetFn, 2, 5);
    });

    it('�ʱ� ??���??��ü????��??�� ??��', () => {
        expect(createFn).toHaveBeenCalledTimes(2);
    });

    it('��ü??��??�� ??resetFn????��??�� ??��', () => {
        const item = pool.get('arg1', 'arg2');
        expect(resetFn).toHaveBeenCalledWith(item, 'arg1', 'arg2');
    });

    it('????���??��????�� ??��??�� ??��', () => {
        pool.get(); // 1��° (����)
        pool.get(); // 2��° (����)
        createFn.mockClear();

        const newItem = pool.get(); // 3��° (??�� ??��)
        expect(createFn).toHaveBeenCalledTimes(1);
    });

    it('�ߺ� ��ȯ??��????�� ??�� (??�� ??��??����)', () => {
        const item = pool.get();
        pool.release(item);
        pool.release(item); // �ߺ� ��ȯ

        const first = pool.get();
        const second = pool.get();

        // �ߺ� ��ȯ????��??�� first?? second�� ��?? ��ü�� ??
        expect(first).not.toBe(second);
    });

    it('��?? ??����?? �ʰ�??�� ��?????? ??��????��', () => {
        const items = Array.from({ length: 10 }, () => pool.get());
        items.forEach((item) => pool.release(item));

        expect(pool.pool.length).toBeLessThanOrEqual(5);
    });
});



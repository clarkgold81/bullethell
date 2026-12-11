import { describe, it, expect, vi, beforeEach } from 'vitest';
import BulletManager from '@/managers/BulletManager.js';

// Mock CONFIG (playerSize 40 → 반경 20, 총알 반경 10 → 충돌 거리 30, graze는 +30 여유)
vi.mock('@/config/Config.js', () => ({
    default: {
        playerSize: 40,
        canvasWidth: 800,
        canvasHeight: 600,
        bulletTestMode: false,
        colors: {
            blink: '#00ff66'
        }
    }
}));

const mockAtlas = {
    defineSprite: vi.fn(),
    drawSprite: vi.fn()
};

describe('BulletManager', () => {
    let manager;

    beforeEach(() => {
        vi.clearAllMocks();
        manager = new BulletManager(mockAtlas);
    });

    it('spawn() adds a bullet and reset() clears all bullets and graze count', () => {
        manager.spawn(100, 100, 5, 5, 10, '#ff0000');
        expect(manager.bullets.length).toBe(1);
        expect(manager.bullets[0].x).toBe(100);

        manager.reset();
        expect(manager.bullets.length).toBe(0);
        expect(manager.grazeCount).toBe(0);
    });

    it('update() moves bullets by dx, dy * timeScale', () => {
        manager.spawn(100, 100, 10, 10, 5, '#ffffff');
        manager.update(16, null, null, 0.5);
        expect(manager.bullets[0].x).toBe(105);
        expect(manager.bullets[0].y).toBe(105);
    });

    it('removes bullets that leave the canvas', () => {
        manager.spawn(950, 100, 10, 0, 5, '#ffffff');
        manager.update(16, null, null, 1.0);
        expect(manager.bullets.length).toBe(0);
    });

    it('calls onHit and removes the bullet on collision', () => {
        const onHit = vi.fn();
        const player = { x: 100, y: 100, isInvincible: false };

        manager.spawn(110, 110, 0, 0, 20, '#ff0000');
        manager.update(16, player, onHit);

        expect(onHit).toHaveBeenCalledOnce();
        expect(manager.bullets.length).toBe(0);
    });

    it('does not hit an invincible player', () => {
        const onHit = vi.fn();
        const player = { x: 100, y: 100, isInvincible: true };

        manager.spawn(100, 100, 0, 0, 10, '#ff0000');
        manager.update(16, player, onHit);

        expect(onHit).not.toHaveBeenCalled();
        expect(manager.bullets.length).toBe(1);
    });

    it('counts a near miss as graze exactly once per bullet', () => {
        const onHit = vi.fn();
        const player = { x: 100, y: 100, isInvincible: false };

        // 충돌 거리 30, graze 상한 60 → 거리 45는 아슬아슬하게 피한 경우
        manager.spawn(145, 100, 0, 0, 10, '#ffffff');
        manager.update(16, player, onHit);
        manager.update(16, player, onHit);

        expect(onHit).not.toHaveBeenCalled();
        expect(manager.grazeCount).toBe(1);
    });

    it('does not count distant bullets as graze', () => {
        const player = { x: 100, y: 100, isInvincible: false };

        manager.spawn(300, 100, 0, 0, 10, '#ffffff');
        manager.update(16, player, vi.fn());

        expect(manager.grazeCount).toBe(0);
    });
});

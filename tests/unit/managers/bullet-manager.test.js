import { describe, it, expect, vi, beforeEach } from 'vitest';
import BulletManager from '@/managers/BulletManager.js';

// Mock CONFIG
vi.mock('@/config/Config.js', () => ({
    default: {
        playerSize: 40,
        canvasWidth: 800,
        canvasHeight: 600,
        bulletTestMode: false
    }
}));

// Mock TextureAtlasManager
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

    describe('총알 생성 및 관리', () => {
        it('spawn() 호출 시 총알이 생성되고 목록에 추가되어야 함', () => {
            manager.spawn(100, 100, 5, 5, 10, '#ff0000');
            expect(manager.bullets.length).toBe(1);
            expect(manager.bullets[0].x).toBe(100);
            expect(manager.bullets[0].color).toBe('#ff0000');
        });

        it('reset() 호출 시 모든 총알이 제거되어야 함', () => {
            manager.spawn(100, 100, 5, 5, 10, '#ff0000');
            manager.reset();
            expect(manager.bullets.length).toBe(0);
        });
    });

    describe('업데이트 및 이동', () => {
        it('update() 호출 시 총알이 dx, dy만큼 이동해야 함', () => {
            manager.spawn(100, 100, 5, 10, 5, '#ffffff');
            manager.update(16, null, null, 1.0); // dt=16, player=null

            expect(manager.bullets[0].x).toBe(105);
            expect(manager.bullets[0].y).toBe(110);
        });

        it('timeScale이 적용되어 이동 속도가 변해야 함', () => {
            manager.spawn(100, 100, 10, 10, 5, '#ffffff');
            manager.update(16, null, null, 0.5); // timeScale=0.5

            expect(manager.bullets[0].x).toBe(105); // 100 + 10 * 0.5
        });

        it('화면 밖으로 나간 총알은 제거되어야 함', () => {
            manager.spawn(950, 100, 10, 0, 5, '#ffffff'); // 800 + 150 > canvasWidth + 100
            manager.update(16, null, null, 1.0);
            expect(manager.bullets.length).toBe(0);
        });
    });

    describe('충돌 감지', () => {
        it('플레이어와 충돌 시 onHit 콜백이 호출되어야 함', () => {
            const onHit = vi.fn();
            const player = { x: 100, y: 100, isInvincible: false };

            // 총알을 플레이어 위치와 겹치게 생성
            manager.spawn(110, 110, 0, 0, 20, '#ff0000');
            manager.update(16, player, onHit);

            expect(onHit).toHaveBeenCalled();
            expect(manager.bullets.length).toBe(0); // 충돌한 총알은 제거됨
        });

        it('무적 상태인 플레이어와는 충돌이 발생하지 않아야 함', () => {
            const onHit = vi.fn();
            const player = { x: 100, y: 100, isInvincible: true };

            manager.spawn(100, 100, 0, 0, 10, '#ff0000');
            manager.update(16, player, onHit);

            expect(onHit).not.toHaveBeenCalled();
            expect(manager.bullets.length).toBe(1);
        });
    });

    describe('렌더링 연동', () => {
        it('draw() 호출 시 아틀라스의 drawSprite가 호출되어야 함', () => {
            const ctx = {};
            manager.spawn(100, 100, 0, 0, 10, 'red');
            manager.draw(ctx);

            expect(mockAtlas.drawSprite).toHaveBeenCalledWith(
                ctx,
                expect.stringContaining('bullet_red'),
                100,
                100,
                expect.any(Number)
            );
        });
    });
});

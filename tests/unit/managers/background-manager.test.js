import { describe, it, expect, vi, beforeEach } from 'vitest';
import BackgroundManager from '@/managers/BackgroundManager.js';
import Star from '@/entities/Star.js';

// Mock Dependencies
vi.mock('@/config/Config.js', () => ({
    default: {
        particleCount: 10,
        canvasWidth: 800,
        canvasHeight: 600
    }
}));

vi.mock('gsap', () => ({
    default: {
        to: vi.fn().mockReturnValue({ kill: vi.fn() })
    }
}));

// document.createElement Mock (Nebula Canvas)
const mockCanvas = {
    width: 0,
    height: 0,
    getContext: vi.fn().mockReturnValue({
        createRadialGradient: vi.fn().mockReturnValue({
            addColorStop: vi.fn()
        }),
        beginPath: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: vi.fn(),
        drawImage: vi.fn()
    })
};

vi.stubGlobal('document', {
    createElement: vi.fn().mockReturnValue(mockCanvas),
    querySelector: vi.fn().mockReturnValue(null) // HTML 별 애니메이션용
});

describe('BackgroundManager', () => {
    let manager;
    const width = 800;
    const height = 600;

    beforeEach(() => {
        vi.clearAllMocks();
        manager = new BackgroundManager(width, height);
    });

    describe('초기화', () => {
        it('설정된 개수만큼 별(Star)이 생성되어야 함', () => {
            expect(manager.stars.length).toBe(10);
            expect(manager.stars[0]).toBeInstanceOf(Star);
        });

        it('성운(Nebula) 캔버스가 초기화되어야 함', () => {
            expect(document.createElement).toHaveBeenCalledWith('canvas');
            expect(manager.nebulaCanvas).toBeDefined();
        });
    });

    describe('업데이트 및 애니메이션', () => {
        it('update() 호출 시 별들의 위치가 변경되어야 함', () => {
            const firstStar = manager.stars[0];
            const initialY = firstStar.y;

            manager.update(10, 1.0); // baseSpeed=10, timeScale=1.0

            expect(firstStar.y).toBeGreaterThan(initialY);
        });

        it('성운 회전값이 업데이트되어야 함', () => {
            const initialRotation = manager.nebulaRotation;
            manager.update(10, 1.0);
            expect(manager.nebulaRotation).toBeGreaterThan(initialRotation);
        });

        it('플레이어 위치에 따른 Parallax가 계산되어야 함', () => {
            const playerPos = { x: 400, y: 300 };
            manager.update(10, 1.0, playerPos);

            manager.stars.forEach((star) => {
                expect(star.parallaxX).toBeDefined();
                expect(star.parallaxY).toBeDefined();
            });
        });
    });

    describe('리소스 정리', () => {
        it('destroy() 호출 시 리소스가 해제되어야 함', () => {
            manager.destroy();
            expect(manager.stars.length).toBe(0);
            expect(manager.nebulaCanvas).toBeNull();
            expect(manager.alphaGroups.size).toBe(0);
        });
    });

    describe('화면 크기 조정', () => {
        it('resize() 호출 시 내부 차원값이 업데이트되어야 함', () => {
            manager.resize(1024, 768);
            expect(manager.width).toBe(1024);
            expect(manager.height).toBe(768);
        });
    });
});

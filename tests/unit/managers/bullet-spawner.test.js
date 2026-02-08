import { describe, it, expect, vi } from 'vitest';
import BulletSpawner from '@/managers/BulletSpawner.js';

// Mock CONFIG
vi.mock('@/config/Config.js', () => ({
    default: {
        difficulty: {
            rampDuration: 10, // 10초마다 난이도 증가
            baseInterval: 1000 // 기본 간격 1000ms
        },
        colors: {
            danger: '#ff0000',
            homing: '#ff00ff',
            white: '#ffffff'
        },
        physics: {
            bulletSpawnOffset: 50,
            bulletBaseSpeedMin: 2,
            bulletBaseSpeedRange: 3
        },
        canvasWidth: 800,
        canvasHeight: 600,
        bulletRadius: 5
    }
}));

describe('BulletSpawner', () => {
    it('시간 경과에 따른 생성 간격 및 난이도 변화 검증', () => {
        const mockBulletManager = { spawn: vi.fn() };
        const spawner = new BulletSpawner(mockBulletManager);

        // 0초일 때: 난이도 1, 간격 1000ms
        expect(spawner.getSpawnInterval(0)).toBe(1000);

        // 10초일 때: 난이도 2, 간격 500ms
        expect(spawner.getSpawnInterval(10)).toBe(500);

        // 20초일 때: 난이도 3, 간격 333.33...ms
        expect(spawner.getSpawnInterval(20)).toBeCloseTo(333.33, 2);
    });

    it('update 호출 시 타이머 누적 및 총알 생성 확인', () => {
        const mockBulletManager = { spawn: vi.fn() };
        const spawner = new BulletSpawner(mockBulletManager);

        // 1000ms 경과 (기본 간격 도달)
        spawner.update(1100, 1, { x: 400, y: 300 });

        expect(mockBulletManager.spawn).toHaveBeenCalled();
        expect(spawner.timer).toBe(0); // 생성 후 타이머 리셋 확인
    });

    it('난이도 계산 로직 검증', () => {
        const mockBulletManager = { spawn: vi.fn() };
        const spawner = new BulletSpawner(mockBulletManager);

        expect(spawner.getDifficulty(5)).toBe(1);
        expect(spawner.getDifficulty(15)).toBe(2);
        expect(spawner.getDifficulty(25)).toBe(3);
    });
});

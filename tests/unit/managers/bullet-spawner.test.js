import { describe, it, expect, vi } from 'vitest';
import BulletSpawner from '../../..js/../js/BulletSpawner.js';

// Mock CONFIG
vi.mock('../../config/Config.js', () => ({
    default: {
        difficulty: {
            rampDuration: 10, // 10초마???�이???�승
            baseInterval: 1000 // 기본 간격 1000ms
        },
        colors: {
            danger: '#ff0000',
            homing: '#ff00ff',
            white: '#ffffff'
        },
        canvasWidth: 800,
        canvasHeight: 600,
        bulletRadius: 5
    }
}));

describe('BulletSpawner', () => {
    it('경과 ?�간???�라 ?�바�??�폰 간격??계산?�야 ?�다', () => {
        const mockBulletManager = { spawn: vi.fn() };
        const spawner = new BulletSpawner(mockBulletManager);

        // 0초일 ?? ?�이??1, 간격 1000ms
        expect(spawner.getSpawnInterval(0)).toBe(1000);

        // 10초일 ?? ?�이??2, 간격 500ms
        expect(spawner.getSpawnInterval(10)).toBe(500);

        // 20초일 ?? ?�이??3, 간격 333.33...ms
        expect(spawner.getSpawnInterval(20)).toBeCloseTo(333.33, 2);
    });
});

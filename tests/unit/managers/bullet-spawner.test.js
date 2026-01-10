import { describe, it, expect, vi } from 'vitest';
import BulletSpawner from '@/game/managers/BulletSpawner.js';

// Mock CONFIG
vi.mock('@/config/Config.js', () => ({
    default: {
        difficulty: {
            rampDuration: 10, // 10�ʸ�????��????��
            baseInterval: 1000 // �⺻ ���� 1000ms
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
    it('��� ??��????�� ??��????�� ����??���??�� ??��', () => {
        const mockBulletManager = { spawn: vi.fn() };
        const spawner = new BulletSpawner(mockBulletManager);

        // 0���� ?? ??��??1, ���� 1000ms
        expect(spawner.getSpawnInterval(0)).toBe(1000);

        // 10���� ?? ??��??2, ���� 500ms
        expect(spawner.getSpawnInterval(10)).toBe(500);

        // 20���� ?? ??��??3, ���� 333.33...ms
        expect(spawner.getSpawnInterval(20)).toBeCloseTo(333.33, 2);
    });
});



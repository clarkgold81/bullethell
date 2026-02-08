import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock Config (Import보다 먼저 실행되어야 함)
vi.mock('@/config/Config.js', () => ({
    default: {
        PLATFORM: 'TOSS',
        colors: { god: 0xffffff },
        effects: { explosionCount: 10 },
        gameplay: { scoreMultiplier: 10 },
        supabase: {
            url: 'http://localhost:54321',
            anonKey: 'dummy-key'
        }
    }
}));

import ShieldManager from '@/managers/ShieldManager.js';
import { supabaseManager } from '@/integrations/supabase/SupabaseManager.js';
import authService from '@/services/AuthService.js';
import { persistenceService } from '@/services/PersistenceService.js';

// Mock Sound Service
vi.mock('@/services/SoundService.js', () => ({
    soundService: {
        playSFX: vi.fn()
    }
}));

describe('ShieldManager (Local-first TDD)', () => {
    let game;
    let manager;

    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();

        game = {
            soundManager: { playSFX: vi.fn() },
            player: { isShieldActive: false }
        };

        manager = new ShieldManager(game);

        // Supabase Client 모킹
        supabaseManager.client = {
            rpc: vi.fn().mockResolvedValue({ error: null })
        };
    });

    it('loadFromStorage: 로컬 저장소의 실드 개수를 정확히 로드해야 함', async () => {
        persistenceService.setItem('flash_dodge_shield_count', 10);

        await manager.loadFromStorage();

        expect(manager.count).toBe(10);
    });

    it('processAdReward: 광고 보상 시 로컬 저장소가 즉시 갱신되어야 함', async () => {
        persistenceService.setItem('flash_dodge_shield_count', 0);
        vi.spyOn(authService, 'getUserId').mockReturnValue('test-user');

        await manager.processAdReward();

        // 로컬 데이터 갱신 확인 (SSoT)
        expect(persistenceService.getItem('flash_dodge_shield_count')).toBe(1);
        expect(manager.count).toBe(1);

        // 서버 보고(RPC)가 호출되었는지 확인
        expect(supabaseManager.client.rpc).toHaveBeenCalled();
    });

    it('useIfSelected: 실드 사용 시 로컬 데이터가 차감되어야 함 (async)', async () => {
        persistenceService.setItem('flash_dodge_shield_count', 5);
        await manager.loadFromStorage();
        manager.isSelected = true;

        const result = await manager.useIfSelected();

        expect(result).toBe(true);
        expect(persistenceService.getItem('flash_dodge_shield_count')).toBe(4);
        expect(manager.count).toBe(4);
        expect(manager.isSelected).toBe(false);
    });

    it('setSelected: 실드가 0개일 때는 선택이 불가능해야 함', () => {
        manager.count = 0;
        const result = manager.setSelected(true);

        expect(result).toBe(false);
        expect(manager.isSelected).toBe(false);
    });

    it('claimRankReward: 서버 보상을 받아 로컬 저장소에 합산해야 함', async () => {
        persistenceService.setItem('flash_dodge_shield_count', 2);
        vi.spyOn(authService, 'getUserId').mockReturnValue('test-user');
        vi.spyOn(supabaseManager, 'claimRankReward').mockResolvedValue({
            success: true,
            rewardCount: 3
        });

        const result = await manager.claimRankReward();

        expect(result.success).toBe(true);
        expect(persistenceService.getItem('flash_dodge_shield_count')).toBe(5);
        expect(manager.count).toBe(5);
    });
});

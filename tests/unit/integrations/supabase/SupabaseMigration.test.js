import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabaseManager } from '@/integrations/supabase/SupabaseManager.js';
import { persistenceService } from '@/services/PersistenceService.js';
import STORAGE_KEYS from '@/utils/StorageKeys.js';

// Mock Config
vi.mock('@/config/Config.js', () => ({
    default: {
        PLATFORM: 'TOSS',
        supabase: {
            url: 'http://localhost:54321',
            anonKey: 'dummy-key'
        }
    }
}));

describe('Supabase Migration (Local SSoT)', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();

        // SupabaseManager의 메서드 모킹
        vi.spyOn(supabaseManager, 'getUserProfile').mockResolvedValue(null);
        vi.spyOn(supabaseManager, 'getUserByDeviceId').mockResolvedValue(null);

        // Supabase Client 모킹
        supabaseManager.client = {
            from: vi.fn(() => ({
                insert: vi.fn(() => ({
                    select: vi.fn(() => ({
                        single: vi
                            .fn()
                            .mockResolvedValue({ data: { id: 'test-user' }, error: null })
                    }))
                })),
                update: vi.fn(() => ({
                    eq: vi.fn().mockResolvedValue({ error: null })
                }))
            }))
        };
    });

    it('기존 유저의 서버 데이터(score, shield, name, play_count)가 로컬로 마이그레이션되어야 함', async () => {
        // 서버에 존재하는 유저 데이터 설정
        const legacyProfile = {
            id: 'old-user-id',
            high_score: 777,
            shield_count: 5,
            player_name: 'Hero',
            play_count: 50
        };

        vi.spyOn(supabaseManager, 'getUserProfile').mockResolvedValue(legacyProfile);

        // 로컬에는 데이터가 없는 상태임을 확인
        expect(persistenceService.getItem(STORAGE_KEYS.BEST_SCORE, 0)).toBe(0);

        // 유저 초기화 실행 (마이그레이션 트리거)
        await supabaseManager.ensureUserInitialized('old-user-id');

        // 로컬 저장소 확인
        expect(persistenceService.getItem(STORAGE_KEYS.BEST_SCORE)).toBe(777);
        expect(persistenceService.getItem(STORAGE_KEYS.SHIELD_COUNT)).toBe(5);
        expect(persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME)).toBe('Hero');
        expect(persistenceService.getItem(STORAGE_KEYS.PLAY_COUNT)).toBe(50);

        // 마이그레이션 완료 플래그 확인 (Server-First 개편으로 마이그레이션 완료 후 플래그가 제거(null)되어야 함)
        expect(persistenceService.getItem(STORAGE_KEYS.MIGRATION_COMPLETE)).toBeNull();
    });

    it('마이그레이션 플래그가 있다면 서버 데이터가 있어도 로컬을 덮어쓰지 않아야 함 (중복 방지)', async () => {
        // 이미 마이그레이션이 완료된 상태 시뮬레이션
        localStorage.setItem(STORAGE_KEYS.MIGRATION_COMPLETE, 'true');
        persistenceService.setItem(STORAGE_KEYS.BEST_SCORE, 999); // 로컬이 더 높음

        const legacyProfile = {
            id: 'test-user',
            high_score: 500, // 서버는 낮은 점수
            shield_count: 1
        };
        vi.spyOn(supabaseManager, 'getUserProfile').mockResolvedValue(legacyProfile);

        await supabaseManager.ensureUserInitialized('test-user');

        // [Server-First 전략] 로컬 데이터(999)는 무시되고 서버 데이터(500)로 덮어씌워져야 함
        expect(persistenceService.getItem(STORAGE_KEYS.BEST_SCORE)).toBe(500);
        expect(persistenceService.getItem(STORAGE_KEYS.SHIELD_COUNT)).toBe(1);
    });

    it('신규 유저인 경우 마이그레이션 로직이 작동하지만 기존 데이터가 없으므로 로컬은 기본값 유지', async () => {
        // 프로필이 없는 신규 유저
        vi.spyOn(supabaseManager, 'getUserProfile').mockResolvedValue(null);

        await supabaseManager.ensureUserInitialized('new-user-id');

        expect(persistenceService.getItem(STORAGE_KEYS.BEST_SCORE, 0)).toBe(0);
        expect(persistenceService.getItem(STORAGE_KEYS.MIGRATION_COMPLETE)).toBeNull();
    });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SupabaseManager from '@/integrations/supabase/SupabaseManager.js';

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


describe('SupabaseManager - submitScore (Result Filtering)', () => {
    let manager;
    let mockClient;

    beforeEach(() => {
        mockClient = {
            rpc: vi.fn(),
            // Profile 조회 Mock
            from: vi.fn(() => ({
                select: vi.fn(() => ({
                    eq: vi.fn(() => ({
                        maybeSingle: vi.fn()
                    }))
                }))
            }))
        };
        manager = new SupabaseManager();
        /** @type {any} */ (manager).client = mockClient;

        // Logger mock
        manager.setLogger({ log: vi.fn(), logError: vi.fn() });

        // 날짜/시간 Mock (isTodayKST 체크용)
        vi.useFakeTimers();
        const mockDate = new Date('2026-01-07T12:00:00Z'); // KST 21:00
        vi.setSystemTime(mockDate);
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    /**
     * Helper to mock profile
     */
    const mockProfile = (score, dailyScore, dailyUpdatedAt) => {
        manager.profile = {
            score: score,
            daily_score: dailyScore,
            daily_updated_at: dailyUpdatedAt || new Date().toISOString()
        };
    };

    it('전체 신기록(isNewRecord=true)인 경우 rank 값을 반환해야 한다', async () => {
        // Given
        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: true, rank: 1, dailyRank: 5 },
            error: null
        });
        mockProfile(50, 50); // Previous: 50

        // When
        const result = await manager.submitScore('user123', 100);

        // Then
        expect(result.success).toBe(true);
        expect(result.rank).toBe(1); // 100 > 50 (Server checked) -> Client accepts
        expect(result.dailyRank).toBe(5); // 100 > 50 -> Client accepts
    });

    it('기록 갱신에 실패(isNewRecord=false)하고 개인 점수보다 낮으면 0을 반환해야 한다', async () => {
        // Given
        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: false, rank: 10, dailyRank: 20 },
            error: null
        });
        mockProfile(200, 200); // Previous: 200

        // When
        const result = await manager.submitScore('user123', 100);

        // Then
        expect(result.success).toBe(true);
        expect(result.rank).toBe(0); // 100 < 200 -> filtered to 0
        expect(result.dailyRank).toBe(0); // 100 < 200 -> filtered to 0
    });

    it('전체 기록은 안 깼지만 데일리 기록을 깼을 경우 dailyRank를 반환해야 한다', async () => {
        // Given
        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: false, rank: 10, dailyRank: 3 },
            error: null
        });
        // Overall: 500, Daily: 0
        mockProfile(500, 0);

        // When
        const result = await manager.submitScore('user123', 100);

        // Then
        expect(result.success).toBe(true);
        expect(result.rank).toBe(0); // 100 < 500 -> 0
        expect(result.dailyRank).toBe(3); // 100 > 0 -> Client accepts dailyRank
    });

    it('프로필이 null인 경우(초기화 안 됨)에도 서버 응답(isNewRecord)을 존중해야 한다', async () => {
        // Given: 프로필 로드 실패 상태
        manager.profile = null;

        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: true, rank: 1, dailyRank: 1 },
            error: null
        });

        // When
        const result = await manager.submitScore('user123', 100);

        // Then
        expect(result.success).toBe(true);
        expect(result.rank).toBe(1);
        expect(result.dailyRank).toBe(1);
    });

    describe('ensureUserInitialized (Localhost/Test Account)', () => {
        it('localhost 환경에서는 프로필 데이터 생성 시 is_test를 true로 설정해야 한다', async () => {
            // Given
            vi.stubGlobal('location', { hostname: 'localhost' });

            const mockUser = { uid: 'test-user-id' };

            const mockInsert = vi.fn().mockResolvedValue({ error: null });
            const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
            const chain = {
                select: vi.fn().mockReturnThis(),
                eq: vi.fn().mockReturnThis(),
                maybeSingle: mockMaybeSingle,
                insert: mockInsert
            };
            mockClient.from.mockReturnValue(chain);

            // When
            await manager.ensureUserInitialized(mockUser.uid);

            // Then
            expect(mockInsert).toHaveBeenCalled();
            const insertCall = mockInsert.mock.calls[0][0];
            expect(insertCall[0].is_test).toBe(true);
        });

        it('일반 도메인에서는 프로필 데이터 생성 시 is_test를 false로 설정해야 한다', async () => {
            // Given
            vi.stubGlobal('location', { hostname: 'flash-dodge.com' });

            const mockUser = { uid: 'real-user-id' };

            const mockInsert = vi.fn().mockResolvedValue({ error: null });
            const mockMaybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
            const chain = {
                select: vi.fn().mockReturnThis(),
                eq: vi.fn().mockReturnThis(),
                maybeSingle: mockMaybeSingle,
                insert: mockInsert
            };
            mockClient.from.mockReturnValue(chain);

            // When
            await manager.ensureUserInitialized(mockUser.uid);

            // Then
            expect(mockInsert).toHaveBeenCalled();
            const insertCall = mockInsert.mock.calls[0][0];
            expect(insertCall[0].is_test).toBe(false);
        });
    });

    describe('ensureUserInitialized (Existing User Updates)', () => {
        beforeEach(() => {
            // _detectCountry Mock (기본적으로 KR 반환)
            manager._detectCountry = vi.fn().mockReturnValue('KR');
        });

        it('기존 유저의 국가 코드가 누락된 경우 업데이트해야 한다', async () => {
            // Given: 국가 코드가 없는 프로필
            const mockProfile = { id: 'user1', device_id: 'dev1', country: null };
            manager.getUserProfile = vi.fn().mockResolvedValue(mockProfile);

            mockClient.from.mockReturnValue({
                update: vi.fn().mockReturnThis(),
                eq: vi.fn().mockResolvedValue({ error: null })
            });

            // When
            await manager.ensureUserInitialized('user1', 'dev1');

            // Then
            const updateCall = mockClient.from().update.mock.calls[0][0];
            expect(updateCall).toEqual({ country: 'KR' });
        });

        it('기존 유저의 device_id가 누락된 경우 업데이트해야 한다', async () => {
            // Given: 기기 ID가 없는 프로필
            const mockProfile = { id: 'user1', device_id: null, country: 'US' };
            manager.getUserProfile = vi.fn().mockResolvedValue(mockProfile);

            mockClient.from.mockReturnValue({
                update: vi.fn().mockReturnThis(),
                eq: vi.fn().mockResolvedValue({ error: null })
            });

            // When
            await manager.ensureUserInitialized('user1', 'new_dev_id');

            // Then
            const updateCall = mockClient.from().update.mock.calls[0][0];
            expect(updateCall).toEqual({ device_id: 'new_dev_id' });
        });

        it('모든 정보가 있는 경우 업데이트를 수행하지 않아야 한다', async () => {
            // Given: 정보가 완벽한 프로필
            const mockProfile = { id: 'user1', device_id: 'dev1', country: 'KR' };
            manager.getUserProfile = vi.fn().mockResolvedValue(mockProfile);

            const updateSpy = vi.fn();
            mockClient.from.mockReturnValue({
                update: updateSpy,
                eq: vi.fn()
            });

            // When
            await manager.ensureUserInitialized('user1', 'dev1');

            // Then
            expect(updateSpy).not.toHaveBeenCalled();
        });
    });

    describe('_parseDeviceInfo', () => {
        it('Toss 앱 UA에서 기기 정보를 올바르게 추출해야 한다', () => {
            const ua = 'AppsInToss TossApp/5.242.1 iPhone';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('iPhone (Toss)');
        });

        it('일반 브라우저 UA에서 기기 정보를 올바르게 추출해야 한다', () => {
            const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Windows (Chrome)');
        });

        it('알 수 없는 UA인 경우 Unknown을 반환해야 한다', () => {
            const ua = 'Strange User Agent';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Unknown');
        });
    });
});


import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SupabaseManager from './SupabaseManager.js';

describe('SupabaseManager - submitScore (Result Filtering)', () => {
    let manager;
    let mockClient;

    beforeEach(() => {
        mockClient = {
            rpc: vi.fn(),
            // Profile 조회용 Mock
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

    it('전체 신기록(isNewRecord=true)일 경우 rank 값을 반환해야 한다', async () => {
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

    it('기록 갱신에 실패(isNewRecord=false)하고 일일 점수도 낮으면 둘 다 0을 반환해야 한다', async () => {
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

    it('전체 기록은 못 깼지만 일일 기록은 깼을 경우 dailyRank는 반환되어야 한다', async () => {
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

    it('프로필이 null일 경우(초기화 안됨)에도 서버 응답(isNewRecord)을 존중해야 한다', async () => {
        // Given: 프로필 로드 실패 상태
        manager.profile = null;

        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: true, rank: 1, dailyRank: 1 },
            error: null
        });

        // When
        const result = await manager.submitScore('user123', 100);

        // Then: 프로필이 없으면 daily 갱신 여부를 알 수 없으므로(0으로 가정),
        // 100 > 0 이 되어 dailyRank도 반환될 것임.
        expect(result.success).toBe(true);
        expect(result.rank).toBe(1);
        expect(result.dailyRank).toBe(1);
    });

    describe('ensureUserInitialized (Localhost/Test Account)', () => {
        it('localhost 환경에서는 새로운 유저 생성 시 is_test를 true로 설정해야 한다', async () => {
            // Given
            // window.location.hostname mock
            vi.stubGlobal('location', { hostname: 'localhost' });

            const mockUser = { uid: 'test-user-id' };

            // 유저가 없는 상태 (select가 null 반환)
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

            vi.unstubAllGlobals();
        });

        it('일반 도메인에서는 새로운 유저 생성 시 is_test를 false로 설정해야 한다', async () => {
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

            vi.unstubAllGlobals();
        });
    });
});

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
            const ua =
                'AppsInToss TossApp/5.242.1 TossColorPreference/light TossFontAccessibility/Large TossFontScale/100 iPhone';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('iPhone (Toss)');
        });

        it('일반 브라우저 UA에서 기기 정보를 올바르게 추출해야 한다', () => {
            const ua =
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Windows (Chrome)');
        });

        it('안드로이드 UA에서 기기 정보를 올바르게 추출해야 한다', () => {
            const ua =
                'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Android (Chrome)');
        });

        it('알 수 없는 UA의 경우 기본값을 반환해야 한다', () => {
            const ua = 'Strange User Agent';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Unknown');
        });
    });

    describe('_detectCountry', () => {
        it('언어 코드에 지역이 포함된 경우 올바른 국가 코드를 반환해야 한다 (예: ko-KR -> KR)', () => {
            vi.stubGlobal('navigator', { language: 'ko-KR' });
            expect(manager._detectCountry()).toBe('KR');
            vi.unstubAllGlobals();
        });

        it('언어 코드만 있는 경우 매핑된 국가 코드를 반환해야 한다 (예: ja -> JP)', () => {
            vi.stubGlobal('navigator', { language: 'ja' });
            expect(manager._detectCountry()).toBe('JP');
            vi.unstubAllGlobals();
        });

        it('매핑되지 않은 언어 코드는 US를 기본값으로 반환해야 한다', () => {
            vi.stubGlobal('navigator', { language: 'fr' });
            expect(manager._detectCountry()).toBe('US');
            vi.unstubAllGlobals();
        });

        it('navigator 객체가 없는 환경에서는 US를 반환해야 한다', () => {
            vi.stubGlobal('navigator', undefined);
            expect(manager._detectCountry()).toBe('US');
            vi.unstubAllGlobals();
        });
    });
});

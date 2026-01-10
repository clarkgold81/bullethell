import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SupabaseManager from '../../..js/../js/SupabaseManager.js';

describe('SupabaseManager - submitScore (Result Filtering)', () => {
    let manager;
    let mockClient;

    beforeEach(() => {
        mockClient = {
            rpc: vi.fn(),
            // Profile ì¡°íšŒ??Mock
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

        // ? ì§œ/?œê°„ Mock (isTodayKST ì²´í¬??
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

    it('?„ì²´ ? ê¸°ë¡?isNewRecord=true)??ê²½ìš° rank ê°’ì„ ë°˜í™˜?´ì•¼ ?œë‹¤', async () => {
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

    it('ê¸°ë¡ ê°±ì‹ ???¤íŒ¨(isNewRecord=false)?˜ê³  ?¼ì¼ ?ìˆ˜????œ¼ë©?????0??ë°˜í™˜?´ì•¼ ?œë‹¤', async () => {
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

    it('?„ì²´ ê¸°ë¡?€ ëª?ê¹¼ì?ë§??¼ì¼ ê¸°ë¡?€ ê¹¼ì„ ê²½ìš° dailyRank??ë°˜í™˜?˜ì–´???œë‹¤', async () => {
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

    it('?„ë¡œ?„ì´ null??ê²½ìš°(ì´ˆê¸°???ˆë¨)?ë„ ?œë²„ ?‘ë‹µ(isNewRecord)??ì¡´ì¤‘?´ì•¼ ?œë‹¤', async () => {
        // Given: ?„ë¡œ??ë¡œë“œ ?¤íŒ¨ ?íƒœ
        manager.profile = null;

        mockClient.rpc.mockResolvedValue({
            data: { isNewRecord: true, rank: 1, dailyRank: 1 },
            error: null
        });

        // When
        const result = await manager.submitScore('user123', 100);

        // Then: ?„ë¡œ?„ì´ ?†ìœ¼ë©?daily ê°±ì‹  ?¬ë?ë¥??????†ìœ¼ë¯€ë¡?0?¼ë¡œ ê°€??,
        // 100 > 0 ???˜ì–´ dailyRank??ë°˜í™˜??ê²ƒìž„.
        expect(result.success).toBe(true);
        expect(result.rank).toBe(1);
        expect(result.dailyRank).toBe(1);
    });

    describe('ensureUserInitialized (Localhost/Test Account)', () => {
        it('localhost ?˜ê²½?ì„œ???ˆë¡œ??? ì? ?ì„± ??is_testë¥?trueë¡??¤ì •?´ì•¼ ?œë‹¤', async () => {
            // Given
            // window.location.hostname mock
            vi.stubGlobal('location', { hostname: 'localhost' });

            const mockUser = { uid: 'test-user-id' };

            // ? ì?ê°€ ?†ëŠ” ?íƒœ (selectê°€ null ë°˜í™˜)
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

        it('?¼ë°˜ ?„ë©”?¸ì—?œëŠ” ?ˆë¡œ??? ì? ?ì„± ??is_testë¥?falseë¡??¤ì •?´ì•¼ ?œë‹¤', async () => {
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
            // _detectCountry Mock (ê¸°ë³¸?ìœ¼ë¡?KR ë°˜í™˜)
            manager._detectCountry = vi.fn().mockReturnValue('KR');
        });

        it('ê¸°ì¡´ ? ì???êµ?? ì½”ë“œê°€ ?„ë½??ê²½ìš° ?…ë°?´íŠ¸?´ì•¼ ?œë‹¤', async () => {
            // Given: êµ?? ì½”ë“œê°€ ?†ëŠ” ?„ë¡œ??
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

        it('ê¸°ì¡´ ? ì???device_idê°€ ?„ë½??ê²½ìš° ?…ë°?´íŠ¸?´ì•¼ ?œë‹¤', async () => {
            // Given: ê¸°ê¸° IDê°€ ?†ëŠ” ?„ë¡œ??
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

        it('ëª¨ë“  ?•ë³´ê°€ ?ˆëŠ” ê²½ìš° ?…ë°?´íŠ¸ë¥??˜í–‰?˜ì? ?Šì•„???œë‹¤', async () => {
            // Given: ?•ë³´ê°€ ?„ë²½???„ë¡œ??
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
        it('Toss ??UA?ì„œ ê¸°ê¸° ?•ë³´ë¥??¬ë°”ë¥´ê²Œ ì¶”ì¶œ?´ì•¼ ?œë‹¤', () => {
            const ua =
                'AppsInToss TossApp/5.242.1 TossColorPreference/light TossFontAccessibility/Large TossFontScale/100 iPhone';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('iPhone (Toss)');
        });

        it('?¼ë°˜ ë¸Œë¼?°ì? UA?ì„œ ê¸°ê¸° ?•ë³´ë¥??¬ë°”ë¥´ê²Œ ì¶”ì¶œ?´ì•¼ ?œë‹¤', () => {
            const ua =
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Windows (Chrome)');
        });

        it('?ˆë“œë¡œì´??UA?ì„œ ê¸°ê¸° ?•ë³´ë¥??¬ë°”ë¥´ê²Œ ì¶”ì¶œ?´ì•¼ ?œë‹¤', () => {
            const ua =
                'Mozilla/5.0 (Linux; Android 13; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/116.0.0.0 Mobile Safari/537.36';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Android (Chrome)');
        });

        it('?????†ëŠ” UA??ê²½ìš° ê¸°ë³¸ê°’ì„ ë°˜í™˜?´ì•¼ ?œë‹¤', () => {
            const ua = 'Strange User Agent';
            const info = manager._parseDeviceInfo(ua);
            expect(info).toBe('Unknown');
        });
    });

    describe('_detectCountry', () => {
        it('?¸ì–´ ì½”ë“œ??ì§€??´ ?¬í•¨??ê²½ìš° ?¬ë°”ë¥?êµ?? ì½”ë“œë¥?ë°˜í™˜?´ì•¼ ?œë‹¤ (?? ko-KR -> KR)', () => {
            vi.stubGlobal('navigator', { language: 'ko-KR' });
            expect(manager._detectCountry()).toBe('KR');
            vi.unstubAllGlobals();
        });

        it('?¸ì–´ ì½”ë“œë§??ˆëŠ” ê²½ìš° ë§¤í•‘??êµ?? ì½”ë“œë¥?ë°˜í™˜?´ì•¼ ?œë‹¤ (?? ja -> JP)', () => {
            vi.stubGlobal('navigator', { language: 'ja' });
            expect(manager._detectCountry()).toBe('JP');
            vi.unstubAllGlobals();
        });

        it('ë§¤í•‘?˜ì? ?Šì? ?¸ì–´ ì½”ë“œ??USë¥?ê¸°ë³¸ê°’ìœ¼ë¡?ë°˜í™˜?´ì•¼ ?œë‹¤', () => {
            vi.stubGlobal('navigator', { language: 'fr' });
            expect(manager._detectCountry()).toBe('US');
            vi.unstubAllGlobals();
        });

        it('navigator ê°ì²´ê°€ ?†ëŠ” ?˜ê²½?ì„œ??USë¥?ë°˜í™˜?´ì•¼ ?œë‹¤', () => {
            vi.stubGlobal('navigator', undefined);
            expect(manager._detectCountry()).toBe('US');
            vi.unstubAllGlobals();
        });
    });
});

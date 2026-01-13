import { describe, it, expect, vi, beforeEach } from 'vitest';
import TossManager from '../../../js/integrations/toss/TossManager.js';
import BaseSingleton from '../../../js/core/BaseSingleton.js';
import { GoogleAdMob } from '@apps-in-toss/web-framework';

// SDK 및 Config 모킹
vi.mock('@apps-in-toss/web-framework', () => ({
    GoogleAdMob: {
        loadAppsInTossAdMob: vi.fn()
    },
    openGameCenterLeaderboard: vi.fn()
}));

// 환경 변수를 TOSS로 설정하여 Config.js의 PLATFORM getter가 TOSS를 반환하도록 유도
import.meta.env.VITE_PLATFORM = 'TOSS';

vi.mock('../../config/Config.js', async (importOriginal) => {
    const original = await importOriginal();
    return {
        ...original,
        default: {
            ...original.default,
            PLATFORM: 'TOSS'
        },
        PLATFORM: 'TOSS'
    };
});

describe('TossManager Refactoring', () => {
    let tossManager;

    beforeEach(() => {
        vi.clearAllMocks();
        TossManager.instance = null;
        tossManager = new TossManager();
    });

    it('BaseSingleton을 상속받아야 한다', () => {
        expect(tossManager).toBeInstanceOf(BaseSingleton);
    });

    it('생성 시 Logger가 올바르게 초기화되어야 한다', () => {
        expect(tossManager.logger).toBeDefined();
    });

    it('loadAd 호출 시 성공 여부를 반환해야 한다 (Final Mocking)', async () => {
        // isAdSupported를 직접 spyOn하여 true 반환 강제
        vi.spyOn(tossManager, 'isAdSupported').mockReturnValue(true);

        // loadAppsInTossAdMob가 호출될 때 즉시 onEvent('loaded')를 호출하도록 설정
        // @ts-ignore
        GoogleAdMob.loadAppsInTossAdMob.mockImplementation(({ options, onEvent }) => {
            onEvent({ type: 'loaded' });
            return vi.fn(); // cleanup
        });

        const result = await tossManager.loadAd('test-group');
        expect(result).toBe(true);
    });
});

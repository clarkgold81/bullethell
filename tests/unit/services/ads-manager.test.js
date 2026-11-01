import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdService } from '../../../js/services/AdService.js';
import AdsProviderFactory from '../../../js/services/ads/AdsProviderFactory.js';
import CONFIG from '../../../js/config/Config.js';
import { eventBus } from '../../../js/core/EventEmitter.js';
import { EVENTS } from '../../../js/config/Events.js';

// Mock Config
vi.mock('../../../js/config/Config.js', () => ({
    default: {
        PLATFORM: 'WEB',
        ADS_ENABLED: true
    }
}));

vi.mock('../../../js/services/ads/AdsProviderFactory.js', () => ({
    default: {
        create: vi.fn().mockImplementation(() =>
            Promise.resolve({
                init: vi.fn().mockResolvedValue(),
                showBanner: vi.fn(),
                hideBanner: vi.fn(),
                showRewardedAd: vi.fn().mockResolvedValue(true),
                preloadAd: vi.fn()
            })
        )
    }
}));

// Mock LoggerFactory (BaseManager가 사용)
vi.mock('../../../js/utils/LoggerFactory.js', () => ({
    LoggerFactory: {
        create: vi.fn(() => ({
            log: vi.fn(),
            warn: vi.fn(),
            error: vi.fn()
        }))
    }
}));

describe('Services/AdService', () => {
    let adService;

    beforeEach(() => {
        vi.clearAllMocks();
        // BaseManager를 상속받으므로 super() 호출됨 -> LoggerFactory 사용
        adService = new AdService();
    });

    it('초기화 시 Provider를 생성하고 초기화해야 한다', async () => {
        // _initProvider는 비동기이므로 약간 대기 혹은 promise 확인
        // constructor에서 실행되므로 바로 await 할 수 없지만,
        // create가 즉시 호출되었는지 확인 가능
        expect(AdsProviderFactory.create).toHaveBeenCalledWith('WEB');

        // _initProvider 완료 대기 (꼼수: microtask queue 비우기)
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(adService.provider.init).toHaveBeenCalled();
        expect(adService.isInitialized).toBe(true);
    });

    it('showBanner 호출 시 provider에게 위임해야 한다', async () => {
        await new Promise((resolve) => setTimeout(resolve, 0)); // init 대기

        await adService.showBanner();
        expect(adService.provider.showBanner).toHaveBeenCalled();
    });

    it('hideBanner 호출 시 provider를 호출하지 않아야 한다 (사용자 요청 반영)', async () => {
        await new Promise((resolve) => setTimeout(resolve, 0)); // init 대기

        await adService.hideBanner();
        expect(adService.provider.hideBanner).not.toHaveBeenCalled();
    });

    it('보상형 광고를 표시하고 로딩 이벤트를 정상적으로 발행해야 한다', async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
        const emitSpy = vi.spyOn(eventBus, 'emit');

        await expect(adService.showRewardedAd('energy')).resolves.toBe(true);

        expect(adService.provider.showRewardedAd).toHaveBeenCalledWith('energy', undefined);
        expect(emitSpy).toHaveBeenCalledWith(EVENTS.UI.SHOW_LOADING);
        expect(emitSpy).toHaveBeenCalledWith(EVENTS.UI.HIDE_LOADING);
        emitSpy.mockRestore();
    });

    it('ADS_ENABLED가 false이면 provider 호출 안 함', async () => {
        CONFIG.ADS_ENABLED = false;
        // _initProvider 완료 대기
        await new Promise((resolve) => setTimeout(resolve, 0));

        await adService.showBanner();
        expect(adService.provider.showBanner).not.toHaveBeenCalled();
        CONFIG.ADS_ENABLED = true; // 복구
    });
});

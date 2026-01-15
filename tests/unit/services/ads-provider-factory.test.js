import { describe, it, expect, vi } from 'vitest';
import AdsProviderFactory from '../../../js/services/ads/AdsProviderFactory.js';

// 실제 Provider 파일들은 Mocking하여 사이드 이펙트 방지
vi.mock('../../../js/services/ads/TossAdsProvider.js', () => ({
    default: class TossAdsProvider {
        name = 'TossAdsProvider';
    }
}));
vi.mock('../../../js/services/ads/GoogleAdMobProvider.js', () => ({
    default: class GoogleAdMobProvider {
        name = 'GoogleAdMobProvider';
    }
}));

describe('Services/Ads/AdsProviderFactory', () => {
    it('TOSS 플랫폼 요청 시 TossAdsProvider 인스턴스를 반환해야 한다', async () => {
        const provider = await AdsProviderFactory.create('TOSS');
        expect(provider.constructor.name).toBe('TossAdsProvider');
    });

    it('GOOGLE 플랫폼 요청 시 GoogleAdMobProvider 인스턴스를 반환해야 한다', async () => {
        const provider = await AdsProviderFactory.create('GOOGLE');
        expect(provider.constructor.name).toBe('GoogleAdMobProvider');
    });

    it('알 수 없는 플랫폼 요청 시 MockAdsProvider를 반환해야 한다', async () => {
        const provider = await AdsProviderFactory.create('UNKNOWN');
        // MockAdsProvider는 실제 파일을 사용하므로 클래스 이름 확인 가능
        expect(provider.constructor.name).toBe('MockAdsProvider');
    });
});

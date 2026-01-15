import { describe, it, expect, vi } from 'vitest';
import MockAdsProvider from '../../../../js/services/ads/MockAdsProvider.js';

describe('Services/Ads/MockAdsProvider', () => {
    it('should have all methods required by AdsManager', () => {
        const provider = new MockAdsProvider();
        expect(typeof provider.init).toBe('function');
        expect(typeof provider.showBanner).toBe('function');
        expect(typeof provider.hideBanner).toBe('function');
        expect(typeof provider.showInterstitial).toBe('function');
        expect(typeof provider.showRewardedAd).toBe('function');
        expect(typeof provider.preloadAd).toBe('function');
    });
});

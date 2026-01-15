import { describe, it, expect } from 'vitest';
import { AdsProviderFactory } from '@/services/ads/AdsProviderFactory.js';
import { MockAdsProvider } from '@/services/ads/MockAdsProvider.js';

/**
 * AdsProviderFactory 테스트
 * Factory 패턴으로 플랫폼별 광고 Provider를 생성합니다.
 */
describe('AdsProviderFactory', () => {
    describe('create 메서드 (async)', () => {
        it('WEB 플랫폼에 대해 MockAdsProvider를 생성해야 함', async () => {
            const provider = await AdsProviderFactory.create('WEB');
            expect(provider).toBeInstanceOf(MockAdsProvider);
        });

        it('알 수 없는 플랫폼에 대해 MockAdsProvider를 기본값으로 생성해야 함', async () => {
            const provider = await AdsProviderFactory.create('UNKNOWN');
            expect(provider).toBeInstanceOf(MockAdsProvider);
        });

        it('플랫폼이 제공되지 않으면 MockAdsProvider를 생성해야 함', async () => {
            const provider = await AdsProviderFactory.create();
            expect(provider).toBeInstanceOf(MockAdsProvider);
        });
    });

    describe('정적 메서드', () => {
        it('create가 정적 메서드여야 함', () => {
            expect(typeof AdsProviderFactory.create).toBe('function');
        });

        it('인스턴스 생성 없이 사용 가능해야 함', async () => {
            await expect(AdsProviderFactory.create('WEB')).resolves.toBeDefined();
        });
    });

    describe('MockAdsProvider 인터페이스', () => {
        it('생성된 Provider는 필수 메서드를 가져야 함', async () => {
            const provider = await AdsProviderFactory.create('WEB');

            expect(typeof provider.preloadAd).toBe('function');
            expect(typeof provider.showAd).toBe('function');
            expect(typeof provider.isAdReady).toBe('function');
            expect(typeof provider.showBanner).toBe('function');
            expect(typeof provider.hideBanner).toBe('function');
            expect(typeof provider.showInterstitial).toBe('function');
            expect(typeof provider.showRewardedAd).toBe('function');
        });

        it('MockAdsProvider는 항상 광고가 준비됨을 반환해야 함', async () => {
            const provider = await AdsProviderFactory.create('WEB');
            expect(provider.isAdReady('rewarded')).toBe(true);
        });

        it('MockAdsProvider의 showAd는 성공을 반환해야 함', async () => {
            const provider = await AdsProviderFactory.create('WEB');
            const result = await provider.showAd('rewarded');

            expect(result.success).toBe(true);
            expect(result.rewarded).toBe(true);
        });
    });
});

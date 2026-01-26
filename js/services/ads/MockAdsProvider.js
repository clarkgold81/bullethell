import { BaseAdsProvider } from './BaseAdsProvider.js';
import UIHelper from '../../ui/utils/UIHelper.js';

/**
 * MockAdsProvider.js
 * 개발/테스트 환경을 위한 Mock 광고 Provider
 *
 * 실제 광고 없이 광고 플로우를 시뮬레이션합니다.
 */
export class MockAdsProvider extends BaseAdsProvider {
    constructor() {
        super();
        this.mockDelay = 1000; // Mock 광고 로딩 시간 (ms)
    }

    /**
     * Mock 광고 프리로드
     */
    async preloadAd(adType) {
        console.log(`[MockAdsProvider] Preloading ${adType} ad...`);
        await new Promise((resolve) => setTimeout(resolve, this.mockDelay));
        console.log(`[MockAdsProvider] ${adType} ad preloaded (mock)`);
        return true;
    }

    /**
     * Mock 광고 표시
     */
    async showAd(adType) {
        console.log(`[MockAdsProvider] Showing ${adType} ad (mock)...`);
        await new Promise((resolve) => setTimeout(resolve, this.mockDelay));
        console.log(`[MockAdsProvider] ${adType} ad completed (mock)`);

        // 전역 로딩 오버레이가 있다면 제거
        UIHelper.hideLoadingOverlay();

        // Mock 광고는 항상 성공
        return {
            success: true,
            rewarded: adType === 'rewarded',
            adType: adType
        };
    }

    /**
     * Mock 광고 가용성 확인
     */
    isAdReady(adType) {
        // Mock 광고는 항상 준비됨
        return true;
    }

    /**
     * Mock 배너 광고 표시
     */
    async showBanner() {
        console.log('[MockAdsProvider] Showing banner ad (mock)');
        return Promise.resolve();
    }

    /**
     * Mock 배너 광고 숨김
     */
    async hideBanner() {
        console.log('[MockAdsProvider] Hiding banner ad (mock)');
        return Promise.resolve();
    }

    /**
     * Mock 전면 광고 표시
     */
    async showInterstitial() {
        // [Fix] 시각적인 Mock Ad 오버레이를 사용하도록 수정
        return await this.showMockAd('전면 광고 (Mock)');
    }

    /**
     * Mock 보상형 광고 표시
     */
    async showRewardedAd(adUnitType) {
        const result = await this.showAd('rewarded');
        return result.success;
    }
}

export default MockAdsProvider;

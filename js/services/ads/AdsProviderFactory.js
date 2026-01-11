/**
 * AdsProviderFactory.js
 * 광고 Provider Factory
 *
 * Factory 패턴을 사용하여 플랫폼에 맞는 광고 Provider를 생성합니다.
 * if-else 분기를 제거하고 확장 가능한 구조를 제공합니다.
 *
 * Lazy loading을 사용하여 필요한 Provider만 로드합니다.
 *
 * @example
 * const provider = AdsProviderFactory.create('TOSS');
 * await provider.showAd('rewarded');
 */
export class AdsProviderFactory {
    /**
     * 플랫폼에 맞는 광고 Provider 생성
     * @param {string} platform - 플랫폼 타입 ('TOSS', 'GOOGLE', 'WEB' 등)
     * @returns {Promise<BaseAdsProvider>} 광고 Provider 인스턴스
     */
    static async create(platform) {
        switch (platform) {
            case 'TOSS': {
                const { TossAdsProvider } = await import('./TossAdsProvider.js');
                return new TossAdsProvider();
            }

            case 'GOOGLE': {
                const { GoogleAdMobProvider } = await import('./GoogleAdMobProvider.js');
                return new GoogleAdMobProvider();
            }

            case 'WEB':
            default: {
                // WEB 또는 알 수 없는 플랫폼은 Mock Provider 사용
                const { MockAdsProvider } = await import('./MockAdsProvider.js');
                return new MockAdsProvider();
            }
        }
    }

    /**
     * 동기 버전 (Mock Provider만 지원)
     * 테스트 환경에서 사용
     */
    static createSync(platform) {
        if (platform === 'TOSS' || platform === 'GOOGLE') {
            throw new Error(
                'TOSS and GOOGLE providers require async loading. Use create() instead.'
            );
        }

        // Lazy import는 비동기이므로 동기 버전에서는 직접 임포트
        const { MockAdsProvider } = require('./MockAdsProvider.js');
        return new MockAdsProvider();
    }
}

export default AdsProviderFactory;

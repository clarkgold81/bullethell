import { delay } from '../../utils/AsyncUtils.js';

/**
 * 광고 제공자 베이스 클래스
 * 공통적인 만료 체크 및 개발용 Mock 광고 기능을 포함합니다.
 */
export class BaseAdsProvider {
    constructor() {
        this._preloadTimestamps = new Map();
        this.AD_EXPIRATION_MS = 10 * 60 * 1000; // 10분

        // 주기적인 광고 만료 체크 (1분마다)
        setInterval(() => this._checkAndRefreshAds(), 60 * 1000);
    }

    /**
     * 광고 식별 키 생성
     */
    _getAdKey(type, adUnitType) {
        return type === 'rewarded' ? `rewarded_${adUnitType || 'shield'}` : 'interstitial';
    }

    /**
     * 광고가 만료되었는지 확인
     */
    _isAdExpired(type, adUnitType) {
        const key = this._getAdKey(type, adUnitType);
        const timestamp = this._preloadTimestamps.get(key);
        if (!timestamp) return true;

        const elapsed = Date.now() - timestamp;
        return elapsed >= this.AD_EXPIRATION_MS;
    }
    /**
     * 광고 캐시 무효화 (사용됨 처리)
     */
    invalidateAd(type, adUnitType) {
        const key = this._getAdKey(type, adUnitType);
        if (this._preloadTimestamps.has(key)) {
            this._log(`Invalidating ad cache: ${key}`);
            this._preloadTimestamps.delete(key);
        }
    }

    /**
     * 만료된 광고를 체크하고 새로 프리로드
     */
    async _checkAndRefreshAds() {
        this._log('Checking for expired ads...');

        for (const [key, timestamp] of this._preloadTimestamps.entries()) {
            const elapsed = Date.now() - timestamp;
            if (elapsed >= this.AD_EXPIRATION_MS) {
                this._log(
                    `Ad expired: ${key} (${Math.floor(
                        elapsed / 1000 / 60
                    )} min passed). Refreshing...`
                );

                if (key === 'interstitial') {
                    await this.preloadAd('interstitial');
                } else if (key.startsWith('rewarded_')) {
                    const adUnitType = key.replace('rewarded_', '');
                    await this.preloadAd('rewarded', adUnitType);
                }
            }
        }
    }

    /**
     * Mock 광고 (브릿지/SDK가 없을 때 개발용)
     * Mock UI 대신 0.5초 로딩 스피너만 표시하고 자동으로 보상을 지급합니다.
     */
    async showMockAd(label) {
        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: #000000; z-index: 99999;
            display: flex; flex-direction: column; justify-content: center; align-items: center;
            color: white; font-family: Arial, sans-serif;
        `;

        // 간단한 CSS 스피너
        const spinner = document.createElement('div');
        spinner.style.cssText = `
            width: 40px; height: 40px;
            border: 4px solid rgba(255, 255, 255, 0.3);
            border-radius: 50%;
            border-top: 4px solid #fff;
            animation: spin 1s linear infinite;
            margin-bottom: 20px;
        `;

        const style = document.createElement('style');
        style.id = 'mock-ad-spinner-style';
        style.innerHTML = `
            @keyframes spin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
        `;
        if (!document.getElementById('mock-ad-spinner-style')) {
            document.head.appendChild(style);
        }

        const text = document.createElement('div');
        text.textContent = '광고 로딩 중...'; // label은 생략하거나 간단히 표현
        text.style.cssText = 'font-size: 16px; color: #fff;';

        overlay.appendChild(spinner);
        overlay.appendChild(text);
        document.body.appendChild(overlay);

        await delay(500);

        if (document.body.contains(overlay)) {
            document.body.removeChild(overlay);
        }
        const styleEl = document.getElementById('mock-ad-spinner-style');
        if (styleEl && document.head.contains(styleEl)) {
            document.head.removeChild(styleEl);
        }
        return true;
    }

    _log(msg) {
        const className = this.constructor.name;
        console.log(`[${className}] ${msg}`);
        if (window.addDebugLog) window.addDebugLog(`[${className}] ${msg}`);
    }

    _error(msg, error) {
        const className = this.constructor.name;
        console.error(`[${className} ERROR] ${msg}`, error || '');
        if (window.addDebugLog) {
            window.addDebugLog(`[${className} ERROR] ${msg} ${error ? JSON.stringify(error) : ''}`);
        }
    }

    // Abstract methods - implemented by subclasses, no-op or throw in JS base if desired
    // But since JS doesn't enforce abstract, we can leave them out or add placeholders.
    /**
     * 광고 프리로드 (서브클래스 구현 필요)
     */
    async preloadAd(type, adUnitType) {
        // 500ms 안전 지연 (SDK 안정성)
        await delay(500);
        return Promise.resolve(false);
    }
}

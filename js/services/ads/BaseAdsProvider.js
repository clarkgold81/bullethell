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
     */
    async showMockAd(label) {
        return new Promise((resolve) => {
            const overlay = document.createElement('div');
            overlay.style.cssText = `
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0,0,0,0.9); z-index: 99999;
                display: flex; flex-direction: column; justify-content: center; align-items: center;
                color: white; font-family: Arial, sans-serif;
            `;

            const title = document.createElement('div');
            title.textContent = `📺 ${label}`;
            title.style.cssText = 'font-size: 24px; margin-bottom: 20px;';

            const message = document.createElement('div');
            message.textContent = '(개발 환경에서는 광고가 표시되지 않습니다)';
            message.style.cssText = 'font-size: 14px; margin-bottom: 30px; color: #888;';

            const btnContainer = document.createElement('div');
            btnContainer.style.cssText = 'display: flex; gap: 10px;';

            const btnSuccess = document.createElement('button');
            btnSuccess.id = 'mock-ad-success-btn';
            btnSuccess.textContent = '✅ 보상 받기';
            btnSuccess.style.cssText =
                'padding: 15px 30px; font-size: 16px; cursor: pointer; background: #4CAF50; color: white; border: none; border-radius: 5px;';
            btnSuccess.onclick = () => {
                document.body.removeChild(overlay);
                resolve(true);
            };

            const btnCancel = document.createElement('button');
            btnCancel.id = 'mock-ad-close-btn';
            btnCancel.textContent = '❌ 닫기';
            btnCancel.style.cssText =
                'padding: 15px 30px; font-size: 16px; cursor: pointer; background: #f44336; color: white; border: none; border-radius: 5px;';
            btnCancel.onclick = () => {
                document.body.removeChild(overlay);
                resolve(false);
            };

            btnContainer.appendChild(btnSuccess);
            btnContainer.appendChild(btnCancel);

            overlay.appendChild(title);
            overlay.appendChild(message);
            overlay.appendChild(btnContainer);

            document.body.appendChild(overlay);
        });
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
        // abstract method
        return Promise.resolve(false);
    }
}

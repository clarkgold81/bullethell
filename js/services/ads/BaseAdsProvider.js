import { delay } from '../../utils/AsyncUtils.js';
import gsap from 'gsap';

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
        return type === 'rewarded' ? `rewarded_${adUnitType || 'default'}` : 'interstitial';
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
    async showMockAd(label, onShow) {
        return new Promise((resolve) => {
            if (onShow) onShow(); // [추가] Mock 광고 시작 시 콜백 호출
            const overlay = document.createElement('div');
            overlay.id = 'mock-ad-overlay';
            overlay.style.cssText = `
                position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                background: #000000; z-index: 99999;
                display: flex; flex-direction: column; justify-content: center; align-items: center;
                color: white; font-family: 'Inter', system-ui, sans-serif;
            `;

            // 상단 레이블
            const labelEl = document.createElement('div');
            labelEl.textContent = `${label} (Mock)`;
            labelEl.style.cssText =
                'position: absolute; top: 40px; left: 20px; font-size: 14px; opacity: 0.6;';
            overlay.appendChild(labelEl);

            // GSAP 스피너
            const spinner = document.createElement('div');
            spinner.style.cssText = `
                width: 60px; height: 60px;
                border: 5px solid rgba(0, 242, 255, 0.2);
                border-radius: 50%;
                border-top: 5px solid #00f2ff;
                margin-bottom: 30px;
            `;
            overlay.appendChild(spinner);

            gsap.to(spinner, {
                rotation: 360,
                duration: 1,
                repeat: -1,
                ease: 'none'
            });

            const text = document.createElement('div');
            text.style.cssText =
                'font-size: 20px; font-weight: bold; color: #fff; text-align: center;';
            overlay.appendChild(text);

            const subText = document.createElement('div');
            subText.textContent = '잠시만 기다려 주세요...';
            subText.style.cssText = 'font-size: 14px; color: #aaa; margin-top: 10px;';
            overlay.appendChild(subText);

            document.body.appendChild(overlay);

            let timeLeft = 3;
            const updateText = () => {
                text.innerHTML = `광고 시청 중... <span style="color: #00f2ff">${timeLeft}s</span>`;
            };
            updateText();

            const timerId = setInterval(() => {
                timeLeft--;
                if (timeLeft > 0) {
                    updateText();
                } else {
                    clearInterval(timerId);
                    gsap.killTweensOf(spinner);
                    if (document.body.contains(overlay)) {
                        document.body.removeChild(overlay);
                    }
                    resolve(true);
                }
            }, 1000);
        });
    }

    _log(msg) {
        const className = this.constructor.name;
        console.log(`[${className}] ${msg}`);
    }

    _error(msg, error) {
        const className = this.constructor.name;
        console.error(`[${className} ERROR] ${msg}`, error || '');
    }

    // Abstract methods - implemented by subclasses, no-op or throw in JS base if desired
    // But since JS doesn't enforce abstract, we can leave them out or add placeholders.
    /**
     * 초기화 (비동기)
     * 필요 시 서브클래스에서 오버라이드
     */
    async init() {
        return Promise.resolve();
    }

    /**
     * 광고 프리로드 (서브클래스 구현 필요)
     */
    async preloadAd(type, adUnitType) {
        // 500ms 안전 지연 (SDK 안정성)
        await delay(500);
        return Promise.resolve(false);
    }

    /**
     * 배너 광고 표시 (필요 시 서브클래스에서 구현)
     */
    async showBanner() {
        return Promise.resolve();
    }

    /**
     * 배너 광고 숨김 (필요 시 서브클래스에서 구현)
     */
    async hideBanner() {
        return Promise.resolve();
    }

    /**
     * 전면 광고 표시 (필요 시 서브클래스에서 구현)
     */
    async showInterstitial() {
        return Promise.resolve(true);
    }

    /**
     * 보상형 광고 표시 (필요 시 서브클래스에서 구현)
     */
    async showRewardedAd(adUnitType, onShow) {
        return Promise.resolve(true);
    }
}

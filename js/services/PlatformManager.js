/**
 * PlatformManager.js
 * 플랫폼별 특화 기능 및 네이티브 브릿지 연동을 관리합니다.
 */
import CONFIG from '../config/Config.js';
import { delay } from '../utils/AsyncUtils.js';

class PlatformManager {
    constructor() {
        this.bridge = window['AndroidAdMob'];
        this.platform = CONFIG.PLATFORM;
        this.isLoading = false; // 로딩 상태 플래그
        this.backCallback = null; // 백 버튼 콜백 저장
    }

    /**
     * 네이티브 브릿지 가용 여부 확인
     */
    get isNative() {
        return typeof this.bridge !== 'undefined';
    }

    /**
     * 네이티브 배너 높이 가져오기
     */
    getBannerHeight() {
        // @ts-ignore
        if (this.isNative && typeof this.bridge.getBannerHeight === 'function') {
            // @ts-ignore
            return this.bridge.getBannerHeight();
        }
        // Fallback: 모바일 브라우저에서 화면 상하단 차이로 추정
        if (this.platform !== 'WEB') {
            return window.screen.height - window.innerHeight;
        }
        return 0;
    }

    /**
     * 네이티브 백버튼 가로채기 설정
     * @param {boolean} enabled
     * @param {Function} callback 백버튼 클릭 시 실행할 콜백
     */
    async configureBackInterception(enabled, callback) {
        this.backCallback = callback;

        // 브릿지 주입 대기 (최대 2초)
        for (let i = 0; i < 20; i++) {
            this.bridge = window['AndroidAdMob'];
            if (this.isNative) {
                if (this.bridge['setBackInterception']) {
                    console.log('[Platform] Native Back Interception Configured');
                    this.bridge['setBackInterception'](enabled);

                    // 로딩 상태를 고려한 콜백 래퍼
                    window['onNativeBackEvent'] = () => {
                        if (this.isLoading) {
                            console.log('[Platform] Back button blocked - loading in progress');
                            return;
                        }
                        if (callback) {
                            callback();
                        }
                    };
                    return true;
                }
            }
            await delay(100);
        }
        console.log('[Platform] Native Bridge not found or incompatible.');
        return false;
    }

    /**
     * 로딩 상태 설정 (백 버튼 비활성화 제어)
     * @param {boolean} loading 로딩 중인지 여부
     */
    setLoadingState(loading) {
        this.isLoading = loading;
        console.log(`[Platform] Loading state: ${loading ? 'ON' : 'OFF'}`);
    }

    /**
     * 배너 높이를 계산하고 CSS 변수를 업데이트합니다.
     */
    updateBannerHeightUI() {
        const isMobileApp = this.platform === 'TOSS' || this.platform === 'GOOGLE';
        if (isMobileApp) {
            const bannerHeight = this.getBannerHeight();
            console.log(`[Platform] Applying banner height: ${bannerHeight}px`);
            document.documentElement.style.setProperty('--banner-height', `${bannerHeight}px`);
        }
    }

    /**
     * 외부 링크 열기 (플랫폼별 최적화)
     */
    openLink(url) {
        if (this.platform === 'TOSS') {
            // 토스 앱 내 링크 이동 로직 (필요 시)
            window.location.href = url;
        } else {
            window.open(url, '_blank');
        }
    }
    /**
     * 앱 종료 (네이티브)
     */
    exitApp() {
        if (this.isNative && this.bridge['exitApp']) {
            console.log('[Platform] Exiting App via Native Bridge');
            this.bridge['exitApp']();
        } else {
            console.warn('[Platform] Native exit not supported, trying fallback');
            // Fallback for hybrid environments
            // @ts-ignore
            if (navigator.app && navigator.app.exitApp) {
                // @ts-ignore
                navigator.app.exitApp();
                // @ts-ignore
            } else if (navigator.device && navigator.device.exitApp) {
                // @ts-ignore
                navigator.device.exitApp();
            } else {
                // Web fallback: close window if allowed
                // window.close() often fails or reloads in some contexts if not opened by script.
                // Instead of risking reload, just inform user.
                console.warn('Window close failed or not supported.');
                alert('앱을 종료하려면 기기의 홈 버튼이나 뒤로가기 버튼을 사용해주세요.');
            }
        }
    }
}

export const platformManager = new PlatformManager();
export default platformManager;

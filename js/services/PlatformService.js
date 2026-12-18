/**
 * PlatformService.js
 * 플랫폼별 특화 기능 및 네이티브 브릿지 연동을 관리합니다.
 */
import CONFIG from '../config/Config.js';
import { delay } from '../utils/AsyncUtils.js';

// getBannerHeight가 없는 구버전 앱에서 쓰는 하단 배너 영역 추정치 (CSS px = dp)
const FALLBACK_BANNER_AREA_PX = 116;
// 상단 여백을 알려주지 못하는 구버전 앱에서 쓰는 상태 표시줄 높이 추정치 (CSS px = dp)
const FALLBACK_STATUS_BAR_PX = 32;
// Apps in Toss navigation bar is outside the WebView and overlays its top 54 CSS px.
const TOSS_NAV_BAR_OVERLAY_PX = 54;

class PlatformService {
    constructor() {
        this.bridge = window['AndroidAdMob'];
        this.platform = CONFIG.PLATFORM;
        this.isLoading = false; // 로딩 상태 플래그
        this.backCallback = null; // 백 버튼 콜백 저장
        /** @type {number | undefined} 네이티브가 알려준 배너 영역 높이 (CSS px) */
        this.reportedBannerHeight = undefined;
        /** @type {number | undefined} 네이티브가 알려준 상단 여백 (상태 표시줄 + 노치, CSS px) */
        this.reportedSafeTop = undefined;
        /** 토스 SDK·CSS env()로 얻은 상단 안전 영역 (CSS px). UIManager가 넣어 준다. */
        this.systemSafeTop = 0;
        /** @type {Array<() => void>} 배너·상단 여백이 바뀌면 부를 함수들 */
        this.insetListeners = [];
        window['onNativeBannerHeight'] = (h) => this.setReportedBannerHeight(h);
        window['onNativeSafeTop'] = (h) => this.setReportedSafeTop(h);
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
        // 네이티브가 알려준 값이 있으면 그것을 쓴다 (화면 하단에서 배너 윗변까지, CSS px)
        if (typeof this.reportedBannerHeight === 'number') return this.reportedBannerHeight;
        // @ts-ignore
        if (this.isNative && typeof this.bridge.getBannerHeight === 'function') {
            // @ts-ignore
            const h = Number(this.bridge.getBannerHeight());
            if (Number.isFinite(h) && h > 0) return h;
        }
        // getBannerHeight를 모르는 구버전 앱: 적응형 배너(약 64dp) + 3버튼 내비게이션 바(약 48dp)를 가정
        if (this.isNative && this.platform === 'GOOGLE') return FALLBACK_BANNER_AREA_PX;
        return 0;
    }

    /**
     * 네이티브가 배너 영역 높이를 알려줄 때 호출된다 (window.onNativeBannerHeight).
     * @param {number} heightPx 화면 하단에서 배너 윗변까지의 높이 (CSS px)
     */
    setReportedBannerHeight(heightPx) {
        const h = Number(heightPx);
        if (!Number.isFinite(h) || h < 0) return;
        this.reportedBannerHeight = h;
        this.updateBannerHeightUI();
        this._notifyInsets();
    }

    /**
     * 네이티브가 상단 여백(상태 표시줄 + 노치)을 알려줄 때 호출된다 (window.onNativeSafeTop).
     * @param {number} heightPx CSS px
     */
    setReportedSafeTop(heightPx) {
        const h = Number(heightPx);
        if (!Number.isFinite(h) || h < 0 || h === this.reportedSafeTop) return;
        this.reportedSafeTop = h;
        this._notifyInsets();
    }

    /**
     * 토스 SDK·CSS env()로 얻은 상단 안전 영역을 반영한다.
     * @param {number} heightPx CSS px
     */
    setSystemSafeTop(heightPx) {
        const h = Math.max(0, Number(heightPx) || 0);
        if (h === this.systemSafeTop) return;
        this.systemSafeTop = h;
        this._notifyInsets();
    }

    /**
     * 화면 상단에서 비워야 할 높이 (CSS px).
     * 새 앱은 값을 직접 알려주고, 알려주지 못하는 구버전 앱은 상태 표시줄 높이를 추정한다.
     * @returns {number}
     */
    getSafeTop() {
        let nativeTop = 0;
        if (typeof this.reportedSafeTop === 'number') {
            nativeTop = this.reportedSafeTop;
        } else if (typeof window['AndroidDevice']?.getSafeTop === 'function') {
            nativeTop = Number(window['AndroidDevice'].getSafeTop()) || 0;
        } else if (this.isNative && this.platform === 'GOOGLE') {
            nativeTop = FALLBACK_STATUS_BAR_PX;
        }
        const reportedTop = Math.max(nativeTop, this.systemSafeTop);
        // SafeAreaInsets.top excludes the Apps in Toss navigation overlay.
        const tossOverlayTop = this.platform === 'TOSS' ? TOSS_NAV_BAR_OVERLAY_PX : 0;
        return reportedTop + tossOverlayTop;
    }

    /** 상단 여백을 게임 설계 해상도 단위로 */
    getTopInsetDesign() {
        return this._cssToDesign(this.getSafeTop());
    }

    /**
     * 배너·상단 여백이 바뀔 때 호출할 함수를 등록한다.
     * @param {() => void} fn
     */
    onInsetsChange(fn) {
        this.insetListeners.push(fn);
    }

    _notifyInsets() {
        this.insetListeners.forEach((fn) => {
            try {
                fn();
            } catch (e) {
                console.warn('[Platform] inset listener failed', e);
            }
        });
    }

    /**
     * CSS px를 게임 설계 해상도 단위로 바꾼다.
     * @param {number} cssPx
     */
    _cssToDesign(cssPx) {
        if (!cssPx || !window.innerWidth) return 0;
        // resizeGame과 같은 배율: 세로로 긴 폰은 가로 기준, 넓은 화면은 세로 기준
        const scale = Math.min(window.innerWidth / CONFIG.canvasWidth, window.innerHeight / CONFIG.canvasHeight);
        return scale > 0 ? cssPx / scale : 0;
    }

    /**
     * 홈 화면 레이아웃이 비워 둬야 하는 하단 높이 (게임 설계 해상도 단위).
     * @returns {number}
     */
    getBottomInsetDesign() {
        return this._cssToDesign(this.getBannerHeight());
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
                // Web browsers do not allow arbitrary tabs to close themselves.
                // Keep the fallback silent instead of showing an exit instruction.
                console.warn('Window close is not supported in this browser.');
            }
        }
    }

    /**
     * 네이티브 앱에 업데이트 팝업 요청
     * @param {string} message 팝업 메시지
     * @returns {Promise<boolean>} 네이티브 처리 여부 (true: 네이티브가 처리함, false: 웹에서 처리해야 함)
     */
    async showUpdatePopup(message) {
        if (this.isNative && this.bridge && this.bridge['showUpdatePopup']) {
            console.log('[Platform] Requesting Native Update Popup');
            try {
                this.bridge['showUpdatePopup'](message);
                return true;
            } catch (e) {
                console.error('[Platform] Native update popup failed:', e);
            }
        }

        // React Native WebView (PostMessage 방식)
        // Puppy Solitaire 사례: RN 쪽 핸들러가 'AD' 외에는 구현되어 있지 않을 수 있음.
        // 따라서 메시지는 보내되 false를 반환하여 웹 팝업(폴백)이 뜨도록 함.
        const rnWebView = /** @type {any} */ (window).ReactNativeWebView;
        if (rnWebView) {
            console.log('[Platform] Requesting RN Update Popup via postMessage');
            rnWebView.postMessage(
                JSON.stringify({
                    type: 'SHOW_UPDATE_POPUP',
                    message: message
                })
            );
            return false; // 웹 폴백 사용
        }

        return false;
    }

    /**
     * 네이티브 앱에 종료 확인 팝업 요청
     * @returns {boolean} 네이티브 처리 여부
     */
    showExitPopup() {
        // [Android Bridge] showExitPopup
        if (this.isNative && this.bridge && this.bridge['showExitPopup']) {
            console.log('[Platform] Requesting Native Exit Popup');
            try {
                this.bridge['showExitPopup']();
                return true;
            } catch (e) {
                console.error('Native exit popup failed:', e);
            }
        }

        // [React Native] postMessage
        const rnWebView = /** @type {any} */ (window).ReactNativeWebView;
        if (rnWebView) {
            console.log('[Platform] Requesting RN Exit Popup via postMessage');
            rnWebView.postMessage(
                JSON.stringify({
                    type: 'SHOW_EXIT_POPUP'
                })
            );
            return false; // 웹 폴백 사용 (Puppy Solitaire와 동일하게 웹 팝업 띄움)
        }

        return false;
    }
}

export const platformService = new PlatformService();
export default platformService;

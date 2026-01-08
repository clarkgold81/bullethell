import Game from './core/Game.js';
import CONFIG from './config/Config.js';
import './core/Bootstrapper.js';
import { platformManager } from './services/PlatformManager.js';
import { migrateStorage } from './utils/StorageMigration.js';
import './integrations/firebase/FirebaseManager.js';
import { registerSW } from 'virtual:pwa-register';
import AnalyticsManager from './services/AnalyticsManager.js';
import { AnalyticsEvents } from './config/Constants.js';
import { gsap } from 'gsap';
import ErrorBoundary from './core/ErrorBoundary.js';
import { soundManager } from './services/SoundManager.js';

// [Dev] 개발 모드에서는 Service Worker 자동 해제 (캐싱 문제 방지)
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
    navigator.serviceWorker.ready.then((registration) => {
        registration.unregister().then(() => {
            console.log('[Dev] Service Worker unregistered automatically.');
            // window.location.reload(); // 필요 시 리로드
        });
    });
} else {
    // [Prod] PWA Service Worker 등록
    registerSW({
        immediate: true,
        onNeedRefresh() {
            // 추후 업데이트 모달 띄우기 가능
            console.log('[PWA] New content available, reload to update.');
        },
        onOfflineReady() {
            console.log('[PWA] App ready to work offline');
        }
    });
}

let resizeCount = 0;
let errorBoundary = null;

/** 게임 화면 크기 조정 */
function resizeGame() {
    const container = document.getElementById('game-container');
    if (!container) return;

    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;

    // 9:16 고정 비율 설정
    const TARGET_RATIO = 9 / 16;
    const baseWidth = 720;
    const baseHeight = 1280;

    const windowRatio = windowWidth / windowHeight;

    let targetWidth, targetHeight, scale;
    let offsetX = 0;
    let offsetY = 0;

    if (windowRatio > TARGET_RATIO) {
        targetHeight = windowHeight;
        targetWidth = targetHeight * TARGET_RATIO;
        scale = windowHeight / baseHeight;
        offsetX = (windowWidth - targetWidth) / 2;
    } else {
        targetWidth = windowWidth;
        targetHeight = targetWidth / TARGET_RATIO;
        scale = windowWidth / baseWidth;
        offsetY = (windowHeight - targetHeight) / 2;
    }

    CONFIG.canvasWidth = baseWidth;
    CONFIG.canvasHeight = baseHeight;

    container.style.width = `${baseWidth}px`;
    container.style.height = `${baseHeight}px`;
    container.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    container.style.transformOrigin = '0 0';
    container.style.position = 'fixed';
    container.style.top = '0';
    container.style.left = '0';

    container.dataset.offsetX = offsetX.toString();
    container.dataset.offsetY = offsetY.toString();

    updateDebugInfo();
}

/** 디버그 정보 업데이트 */
function updateDebugInfo() {
    const isMobileApp = CONFIG.PLATFORM === 'TOSS' || CONFIG.PLATFORM === 'GOOGLE';
    if (!isMobileApp) return;

    const debugInfo = document.getElementById('debug-info');
    if (!debugInfo) return;

    const currentRatio = (window.innerHeight / window.innerWidth).toFixed(3);
    debugInfo.style.display = 'block';
    debugInfo.innerHTML = `
        <b>v${CONFIG.version}</b> | RS: ${resizeCount}<br>
        Win: ${window.innerWidth}x${window.innerHeight} (R:${currentRatio})<br>
        Canvas: ${CONFIG.canvasWidth}x${CONFIG.canvasHeight}<br>
        DPR: ${window.devicePixelRatio || 1}
    `;
}

document.addEventListener('DOMContentLoaded', () => {
    migrateStorage();

    // [Debug] 안드로이드 실행 여부 및 플랫폼 정보 확인 (문제 해결용)
    const isAndroid = /android/i.test(navigator.userAgent);
    const platform = CONFIG.PLATFORM;

    if (isAndroid && platform === 'TOSS') {
        // window.alert(`[TOSS Debug] Host: ${window.location.hostname}, Port: ${window.location.port}`);
    }

    // 네이티브 앱 전용 체크
    const isLocalhost = ['localhost', '127.0.0.1', '::1', ''].includes(window.location.hostname);
    const isTWA =
        window.location.search.includes('utm_source=twa') ||
        window.matchMedia('(display-mode: standalone)').matches;
    const isNativeApp =
        typeof (/** @type {any} */ (window).AndroidAdMob) !== 'undefined' ||
        platform === 'TOSS' ||
        isTWA;

    if (!isLocalhost && !isNativeApp) {
        window.location.replace('/blocked.html');
        return;
    }

    resizeGame();
    platformManager.updateBannerHeightUI();

    // 첫 터치 분석 로깅
    const onFirstTouch = () => {
        AnalyticsManager.logEvent(AnalyticsEvents.FIRST_TOUCH);
        soundManager.resumeContext(); // 아이폰 사운드 재생 가능하도록 잠금 해제
        window.removeEventListener('pointerdown', onFirstTouch);
        window.removeEventListener('keydown', onFirstTouch);
    };
    window.addEventListener('pointerdown', onFirstTouch);
    window.addEventListener('keydown', onFirstTouch);

    // 창 크기 변경 대응
    let resizeTimer;
    let isResizing = false;
    window.addEventListener('resize', () => {
        if (isResizing) return;
        if (resizeTimer) resizeTimer.kill();

        resizeTimer = gsap.delayedCall(0.1, () => {
            isResizing = true;
            resizeCount++;
            resizeGame();
            gsap.delayedCall(0.1, () => {
                isResizing = false;
            });
        });
    });

    window.game = new Game('gameCanvas');

    // 에러 바운더리 초기화
    errorBoundary = new ErrorBoundary(window.game);

    // [Fix] 안드로이드 초기화 중 치명적 에러 발생 시 사용자에게 알림 (디버깅용)
    window.game.init().catch((error) => {
        console.error('[Main] Game initialization failed:', error);
        if (isAndroid && platform === 'TOSS') {
            window.alert(`[TOSS Error] ${error.message || error}`);
        }
        if (errorBoundary) {
            errorBoundary.handleError(error, 'INIT_ERROR');
        }
    });
});

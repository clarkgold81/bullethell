import Game from './core/Game.js';
import CONFIG from './config/Config.js';
import './core/Bootstrapper.js';
import { platformService } from './services/PlatformService.js';
import { migrateStorage } from './utils/StorageMigration.js';
import './integrations/firebase/FirebaseManager.js';
import { registerSW } from 'virtual:pwa-register';
import AnalyticsService from './services/AnalyticsService.js';
import { AnalyticsEvents } from './config/Constants.js';
import { gsap } from 'gsap';
import ErrorBoundary from './core/ErrorBoundary.js';
import { soundService } from './services/SoundService.js';
import { VersionChecker } from './utils/VersionChecker.js';
import SystemPopup from './ui/popups/SystemPopup.js';
import { localization } from './config/Localization.js';

// [Toss Cache Fix] 빌드 버전 체크 및 캐시 무효화 (최우선 실행)
VersionChecker.check();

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
    const updateSW = registerSW({
        immediate: true,
        async onNeedRefresh() {
            console.log('[PWA] New content available, asking for update...');
            // ask user to reload

            // Mock Manager for popup (Since main.js runs before managers might be ready)
            const mockManager = {
                showPopup: (el) => {
                    el.classList.remove('hidden');
                    el.style.display = 'flex';
                    el.style.zIndex = '99999';
                },
                hidePopup: (el, cb) => {
                    el.classList.add('hidden');
                    el.style.display = 'none';
                    if (cb) cb();
                }
            };

            const popup = new SystemPopup(mockManager);
            const confirmed = await popup.showConfirm(
                localization.get('update_available_msg'),
                localization.get('update_available_title')
            );

            if (confirmed) {
                // Update Local Storage Version immediately to prevent Bootstrapper popup on reload
                try {
                    // 현재 실행 중인 버전이 아니라, '새로 받을' 버전이므로 정확히 알 순 없음.
                    // 하지만 리로드 후 Bootstrapper가 다시 체크할 것이므로 상관없음.
                    // 다만 Bootstrapper가 '이미 로드됐는데?' 하고 또 팝업 띄우는 걸 막으려면
                    // 여기서 뭔가 처리가 필요할 수 있지만,
                    // Bootstrapper는 '현재 로드된 버전' vs '저장된 버전'을 비교함.
                    // 지금 저장된 건 v1. 리로드 후엔 v2 로드됨. v2 != v1 이므로 팝업 뜸(업데이트 완료).
                    // 이는 사용자가 원하는 시나리오("팝업 -> 리로드 -> 끝(완료팝업)")에 부합함.
                } catch (e) {}

                updateSW(true);
                // [Fix] updateSW(true) 호출 후 일부 환경에서 자동으로 리로드가 안되는 경우를 대비해
                // 명시적으로 페이지를 새로고침합니다. (충분한 시간을 두고 리로드)
                setTimeout(() => {
                    window.location.reload();
                }, 1500);
            }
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

    console.log(
        `[Main] Resize event handled. New Resolution: ${window.innerWidth}x${window.innerHeight}, Scale: ${scale.toFixed(3)}`
    );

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

    // 네이티브 앱 전용 체크
    // 네이티브 앱 전용 체크
    // CONFIG.isDev utilizes the whitelist (localhost, 192.168.x.x, etc.)
    // import.meta.env.DEV is true when running via 'vite' (npm run dev)
    const isDevEnvironment =
        import.meta.env.DEV ||
        CONFIG.isDev ||
        ['localhost', '127.0.0.1', ''].includes(window.location.hostname);

    const isTWA =
        window.location.search.includes('utm_source=twa') ||
        window.matchMedia('(display-mode: standalone)').matches;
    const isNativeApp =
        typeof (/** @type {any} */ (window).AndroidAdMob) !== 'undefined' ||
        CONFIG.PLATFORM === 'TOSS' ||
        isTWA;

    console.log('[Main] Access Check:', {
        hostname: window.location.hostname,
        isDev: CONFIG.isDev,
        isDevEnvironment,
        isNativeApp,
        devAllowedHosts: CONFIG.devAllowedHosts
    });

    if (!isDevEnvironment && !isNativeApp) {
        console.warn('[Main] Access blocked due to environment check failure.');
        window.location.replace('/blocked.html');
        return;
    }

    resizeGame();
    platformService.updateBannerHeightUI();

    // 첫 터치 분석 로깅
    const onFirstTouch = () => {
        AnalyticsService.logEvent(AnalyticsEvents.FIRST_TOUCH);
        soundService.resumeContext(); // 아이폰 사운드 재생 가능하도록 잠금 해제
        window.removeEventListener('pointerdown', onFirstTouch);
        window.removeEventListener('keydown', onFirstTouch);
    };
    window.addEventListener('pointerdown', onFirstTouch);
    window.addEventListener('keydown', onFirstTouch);

    // 창 크기 변경 대응
    let resizeTimer;
    let isResizing = false;
    window.addEventListener('resize', () => {
        // 입력 기능(이름 변경 등)이 활성화된 상태에서의 리사이즈(키보드 등)는 무시함
        if (
            document.activeElement &&
            (document.activeElement.tagName === 'INPUT' ||
                document.activeElement.tagName === 'TEXTAREA')
        ) {
            console.log('[Main] Resize ignored - Input is active.');
            return;
        }

        // [Toss Fix] 토스 플랫폼의 경우 키보드가 팝업될 때 window height가 변하는데,
        // 이를 리사이즈로 처리하면 화면이 위로 밀리거나 크기가 변함.
        // 초기 로드 시 1회만 허용하고 이후에는 무시함.
        if (CONFIG.PLATFORM === 'TOSS' && resizeCount >= 1) {
            return;
        }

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

    // 게임 초기화 (에러 처리 포함)
    window.game.init().catch((error) => {
        console.error('[Main] Game initialization failed:', error);
        if (errorBoundary) {
            errorBoundary.handleError(error, 'INIT_ERROR');
        }
    });
});

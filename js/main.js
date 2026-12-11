import Game from './core/Game.js';
import CONFIG from './config/Config.js';
import './core/Bootstrapper.js';
import { platformService } from './services/PlatformService.js';
import { migrateStorage } from './utils/StorageMigration.js';
import { registerSW } from 'virtual:pwa-register';
import AnalyticsService from './services/AnalyticsService.js';
import { AnalyticsEvents } from './config/Constants.js';
import { gsap } from 'gsap';
import ErrorBoundary from './core/ErrorBoundary.js';
import { soundService } from './services/SoundService.js';
import { VersionChecker } from './utils/VersionChecker.js';
import SystemPopup from './ui/popups/SystemPopup.js';
import { localization } from './config/Localization.js';
import UIHelper from './ui/utils/UIHelper.js';
import { dailyMissionService } from './services/DailyMissionService.js';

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
            console.log('[PWA] New content available, checking native popup support...');

            // 1. 네이티브(앱) 팝업 시도
            const handledByNative = await platformService.showUpdatePopup(
                '새로운 버전이 있습니다. 확인을 누르면 업데이트됩니다.'
            );

            if (handledByNative) {
                console.log('[PWA] Update handled by Native App.');
                return;
            }

            // 2. 네이티브가 아니거나 실패 시: 게임 내 시스템 팝업 사용
            console.log('[PWA] Fallback: Showing system popup...');

            // 게임 UI가 초기화될 때까지 대기
            const waitForUI = async () => {
                const maxAttempts = 50; // 10초 대기
                let attempts = 0;
                while (attempts < maxAttempts) {
                    if (
                        window.game &&
                        window.game.uiManager &&
                        window.game.uiManager.popupManager &&
                        window.game.uiManager.popupManager.systemPopup
                    ) {
                        return window.game.uiManager.popupManager.systemPopup;
                    }
                    await new Promise((resolve) => setTimeout(resolve, 200));
                    attempts++;
                }
                return null;
            };

            const systemPopup = await waitForUI();

            if (systemPopup) {
                // 게임 팝업 ("exit 팝업같은 거")
                await systemPopup.showAlert(
                    '새로운 버전이 있습니다.\n확인을 누르면 업데이트됩니다.',
                    '업데이트'
                );
            } else {
                // UI 로드 실패 시 시스템 기본 alert 폴백
                alert('새로운 버전이 있습니다. 확인을 누르면 업데이트됩니다.');
            }

            updateSW(true);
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

    if (CONFIG.PLATFORM === 'TOSS') {
        // [Toss App Fullscreen Fix] 토스 미니앱에서는 레터박스 없이 풀스크린으로 대응
        if (windowRatio > TARGET_RATIO) {
            // 태블릿 등의 넓은 화면 대응 (가로를 확장)
            CONFIG.canvasWidth = Math.round(baseHeight * windowRatio);
            CONFIG.canvasHeight = baseHeight;
            scale = windowHeight / baseHeight;
        } else {
            // 세로가 긴 일반적인 모바일 폰 대응 (세로를 확장)
            CONFIG.canvasWidth = baseWidth;
            CONFIG.canvasHeight = Math.round(baseWidth / windowRatio);
            scale = windowWidth / baseWidth;
        }
        offsetX = 0;
        offsetY = 0;
    } else {
        // 기존 9:16 고정 비율 로직 (레터박스 생성)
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
    }

    container.style.width = `${CONFIG.canvasWidth}px`;
    container.style.height = `${CONFIG.canvasHeight}px`;
    container.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    container.style.transformOrigin = '0 0';
    container.style.position = 'fixed';
    container.style.top = '0';
    container.style.left = '0';

    container.dataset.offsetX = offsetX.toString();
    container.dataset.offsetY = offsetY.toString();

    // 이미 초기화된 게임 인스턴스가 있다면 리사이즈된 크기를 실시간으로 반영
    if (window.game) {
        if (window.game.canvas) {
            window.game.canvas.width = CONFIG.canvasWidth;
            window.game.canvas.height = CONFIG.canvasHeight;
        }
        if (window.game.pixiApp && window.game.pixiApp.renderer) {
            window.game.pixiApp.renderer.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
        }
        if (window.game.camera) {
            window.game.camera.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
        }
        if (window.game.backgroundManager) {
            window.game.backgroundManager.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
        }
        if (window.game.pixiNebula) {
            window.game.pixiNebula.resize(CONFIG.canvasWidth, CONFIG.canvasHeight);
        }
        if (window.game.uiController) {
            window.game.uiController.recalcStartScreenPosition();
        }
    }

    console.log(
        `[Main] Resize event handled. New Resolution: ${window.innerWidth}x${window.innerHeight}, Canvas: ${CONFIG.canvasWidth}x${CONFIG.canvasHeight}, Scale: ${scale.toFixed(3)}`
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

    // 초대 링크 진입(?ref=CODE)이면 추천인 코드 저장 (로비 표시 시 보상 지급)
    const refCode = new URLSearchParams(window.location.search).get('ref');
    if (refCode) {
        try {
            dailyMissionService.setPendingReferrer(refCode);
        } catch (e) {
            console.error('[Main] Failed to store referral code:', e);
        }
    }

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

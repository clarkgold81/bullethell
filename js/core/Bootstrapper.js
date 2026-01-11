import CONFIG from '../config/Config.js';
import { platformManager } from '../services/PlatformManager.js';
import authManager from '../services/AuthManager.js';
import { delay } from '../utils/AsyncUtils.js';
import TestManager from '../utils/dev/TestManager.js';
import SystemPopup from '../ui/popups/SystemPopup.js';
import { localization } from '../config/Localization.js';

// 배포 식별자(_deploymentId) 또는 앱 버전(CONFIG.version) 변경 시 이전 서비스워커/캐시 제거 후 새로고침
(async () => {
    try {
        const params = new URLSearchParams(window.location.search);
        const deploymentId = params.get('_deploymentId');
        const currentVersion = typeof CONFIG !== 'undefined' ? CONFIG.version : null;

        const storedDeployment = localStorage.getItem('flash_dodge_deployment_id');
        const storedVersion = localStorage.getItem('flash_dodge_app_version');

        const needsReloadDeployment = deploymentId && deploymentId !== storedDeployment;
        const needsReloadVersion = currentVersion && currentVersion !== storedVersion;

        if (needsReloadDeployment) localStorage.setItem('flash_dodge_deployment_id', deploymentId);
        if (needsReloadVersion) localStorage.setItem('flash_dodge_app_version', currentVersion);

        if (
            (needsReloadDeployment || needsReloadVersion) &&
            !sessionStorage.getItem('flash_dodge_reload_done')
        ) {
            // DOM 로딩 대기 (팝업 요소 접근 위해)
            if (document.readyState === 'loading') {
                await new Promise((resolve) =>
                    document.addEventListener('DOMContentLoaded', resolve)
                );
            }

            // 부팅 시 SystemPopup 사용을 위한 Mock PopupManager
            const mockPopupManager = {
                showPopup: (el) => {
                    if (el) {
                        el.classList.remove('hidden');
                        el.style.display = 'flex';
                        el.style.zIndex = '99999'; // 최상위 강제 설정
                    }
                },
                hidePopup: (el, cb) => {
                    if (el) {
                        el.classList.add('hidden');
                        el.style.display = 'none';
                    }
                    if (cb) cb();
                }
            };

            const sysPopup = new SystemPopup(mockPopupManager);
            const title = localization.get('new_version_title');
            const msg = localization.get('new_version_msg');

            await sysPopup.showAlert(msg, title);

            sessionStorage.setItem('flash_dodge_reload_done', '1');

            if ('serviceWorker' in navigator) {
                const regs = await navigator.serviceWorker.getRegistrations();
                await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
            }

            if ('caches' in window) {
                const keys = await caches.keys();
                await Promise.all(keys.map((k) => caches.delete(k).catch(() => {})));
            }

            window.location.reload();
            return;
        }
    } catch (e) {
        console.warn('startup cache/version check failed', e);
    }
})();

/**
 * 부트스트래퍼
 * 게임 실행 전 초기화 및 에셋 로딩을 담당합니다.
 */
class Bootstrapper {
    constructor() {
        this.isInitialized = false;
    }

    /** 전체 시스템 부팅 */
    async boot(gameInstance) {
        if (this.isInitialized) return;

        try {
            platformManager.updateBannerHeightUI();

            // 인증 Task (실패해도 계속 진행)
            const loginTask = authManager.login().catch((e) => {
                console.warn('[Bootstrapper] 인증 실패:', e);
                return null; // 인증 실패는 치명적이지 않음
            });

            // 사운드 로딩 Task (실패해도 계속 진행)
            const soundsTask = gameInstance.soundManager.loadSounds().catch((e) => {
                console.error('[Bootstrapper] Sound loading failed:', e);
                return null; // 사운드 실패는 치명적이지 않음 (무음 플레이 가능)
            });

            const minLoadTime = delay(CONFIG.isDev ? 0 : 2500);

            // 모든 Task 병렬 실행
            await Promise.all([soundsTask, loginTask, document.fonts.ready, minLoadTime]);

            this.isInitialized = true;
            console.log('[Bootstrapper] Boot completed successfully');
        } catch (error) {
            console.error('[Bootstrapper] Critical boot failure:', error);
            throw new Error('System boot failed: ' + error.message);
        }
    }

    /** 개발 도구 초기화 */
    initDevTools(gameInstance) {
        if (CONFIG.isDev) {
            try {
                new TestManager(gameInstance);
            } catch (err) {
                console.error('[Bootstrapper] TestManager 초기화 실패:', err);
            }
        }
    }
}

export const bootstrapper = new Bootstrapper();
export default bootstrapper;

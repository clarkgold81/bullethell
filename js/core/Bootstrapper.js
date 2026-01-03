import CONFIG from '../config/Config.js';
import { platformManager } from '../services/PlatformManager.js';
import authManager from '../services/AuthManager.js';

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

        platformManager.updateBannerHeightUI();

        const loginTask = authManager
            .login()
            .catch((e) => console.warn('[Bootstrapper] 인증 실패:', e));
        const minLoadTime = new Promise((resolve) => setTimeout(resolve, CONFIG.isDev ? 0 : 2500));

        await Promise.all([
            gameInstance.soundManager.loadSounds(),
            loginTask,
            document.fonts.ready,
            minLoadTime,
        ]);

        this.isInitialized = true;
    }

    /** 개발 도구 초기화 */
    initDevTools(gameInstance) {
        if (CONFIG.isDev) {
            import('../utils/dev/TestManager.js')
                .then((module) => {
                    new module.default(gameInstance);
                })
                .catch((err) => console.error('[Bootstrapper] TestManager 로드 실패:', err));
        }
    }
}

export const bootstrapper = new Bootstrapper();
export default bootstrapper;

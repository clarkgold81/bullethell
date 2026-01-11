import CONFIG from '../config/Config.js';
import { platformManager } from '../services/PlatformManager.js';
import authManager from '../services/AuthManager.js';
import { delay } from '../utils/AsyncUtils.js';
import TestManager from '../utils/dev/TestManager.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';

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

        // [수정] 기존 데이터가 있을 때만(즉, 실제 업데이트일 때만) 팝업 표시. 신규 유저는 표시 안 함.
        const isUpdate =
            (needsReloadDeployment && storedDeployment) || (needsReloadVersion && storedVersion);

        if (isUpdate && !sessionStorage.getItem('flash_dodge_reload_done')) {
            sessionStorage.setItem('flash_dodge_reload_done', '1');

            if ('serviceWorker' in navigator) {
                const regs = await navigator.serviceWorker.getRegistrations();
                await Promise.all(regs.map((r) => r.unregister().catch(() => {})));
            }

            // [변경] 이미 새 버전 코드가 로드된 상태이므로 다시 리로드하지 않음
            console.log('[Bootstrapper] Version updated & caches cleared. System ready.');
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
        this.logger = LoggerFactory.create('Bootstrapper');
    }

    /** 전체 시스템 부팅 */
    async boot(gameInstance) {
        if (this.isInitialized) return;

        try {
            platformManager.updateBannerHeightUI();

            // 인증 Task (실패해도 계속 진행)
            const loginTask = authManager.login().catch((e) => {
                this.logger.warn('인증 실패:', e);
                return null; // 인증 실패는 치명적이지 않음
            });

            // 사운드 로딩 Task (실패해도 계속 진행)
            const soundsTask = gameInstance.soundManager.loadSounds().catch((e) => {
                this.logger.error('Sound loading failed:', e);
                return null; // 사운드 실패는 치명적이지 않음 (무음 플레이 가능)
            });

            const minLoadTime = delay(CONFIG.isDev ? 0 : 2500);

            // 모든 Task 병렬 실행
            await Promise.all([soundsTask, loginTask, document.fonts.ready, minLoadTime]);

            this.isInitialized = true;
            this.logger.log('Boot completed successfully');
        } catch (error) {
            this.logger.error('Critical boot failure:', error);
            throw new Error('System boot failed: ' + error.message);
        }
    }

    /** 개발 도구 초기화 */
    initDevTools(gameInstance) {
        if (CONFIG.isDev) {
            try {
                new TestManager(gameInstance);
            } catch (err) {
                this.logger.error('TestManager 초기화 실패:', err);
            }
        }
    }
}

export const bootstrapper = new Bootstrapper();
export default bootstrapper;

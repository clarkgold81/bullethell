import CONFIG from '../config/Config.js';
import { platformService } from '../services/PlatformService.js';
import authService from '../services/AuthService.js';
import { delay } from '../utils/AsyncUtils.js';
import TestManager from '../utils/dev/TestManager.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';
import { uiSpriteManager } from '../managers/UISpriteManager.js';

// [Modified] IIFE Removed (Service Worker Conflict Fix)
// The manual version check and aggressive Service Worker unregistration here conflicts with
// the standard PWA update logic in main.js (vite-plugin-pwa).
// This race condition caused the app to freeze on loading screens.
/*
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
*/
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
            platformService.updateBannerHeightUI();

            // 인증 Task (실패해도 계속 진행)
            const loginTask = authService.login().catch((e) => {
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
            // [Fix] 폰트 로딩 타임아웃 (3초) 추가 (무한 로딩 방지)
            const fontLoadTask = Promise.race([
                document.fonts.ready,
                delay(3000).then(() => this.logger.warn('Font loading timed out, proceeding.'))
            ]);

            // 모든 Task 병렬 실행
            await Promise.all([
                soundsTask,
                loginTask,
                fontLoadTask,
                uiSpriteManager.init(), // [New] UI Atlas CSS Variables
                minLoadTime
            ]);

            // 테스트 유저인 경우 디버그 로거 활성화
            if (authService.isTestUser()) {
                const { debugLogger } = await import('../utils/DebugLogger.js');
                debugLogger.setTestUser(true);
                debugLogger.log('🐛 Debug Logger Activated for Test User', 'success');
            }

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

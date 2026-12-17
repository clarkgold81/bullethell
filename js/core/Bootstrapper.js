import CONFIG from '../config/Config.js';
import { platformService } from '../services/PlatformService.js';
import authService from '../services/AuthService.js';
import { delay } from '../utils/AsyncUtils.js';
import TestManager from '../utils/dev/TestManager.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';
import { uiSpriteManager } from '../managers/UISpriteManager.js';

// [Removed legacy version check logic that conflicted with PWA update flows]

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

            // 인증 Task: Google 플랫폼 미로그인 상태에서는 부팅 중 자동 OAuth를 띄우지 않고 로딩씬 버튼으로 위임
            const loginTask = (async () => {
                if (CONFIG.PLATFORM === 'GOOGLE') {
                    const hasSession = await authService.hasSession();
                    if (!hasSession) {
                        this.logger.log('Google session not found during boot; deferring login to loading screen.');
                        return null;
                    }
                }
                return authService.login();
            })().catch((e) => {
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
                delay(7000).then(() => this.logger.warn('Font loading timed out, proceeding.'))
            ]);

            // 모든 Task 병렬 실행
            await Promise.all([
                soundsTask,
                loginTask,
                fontLoadTask,
                uiSpriteManager.init(), // [New] UI Atlas CSS Variables
                minLoadTime
            ]);

            // 테스트 유저인 경우 디버그 로거 활성화 (디버그 UI 명시 활성화 시에만 노출)
            if (authService.isTestUser() && CONFIG.debugUiEnabled) {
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
        if (CONFIG.isDev && CONFIG.debugUiEnabled) {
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

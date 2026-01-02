import CONFIG from '../config/Config.js';
import { platformManager } from '../services/PlatformManager.js';
import authManager from '../services/AuthManager.js';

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
        
        const loginTask = authManager.login().catch(e => console.warn('[Bootstrapper] 인증 실패:', e));
        const minLoadTime = new Promise(resolve => 
            setTimeout(resolve, CONFIG.isDev ? 0 : 2500)
        );

        await Promise.all([
            gameInstance.soundManager.loadSounds(),
            loginTask,
            document.fonts.ready,
            minLoadTime
        ]);

        this.isInitialized = true;
    }

    /** 개발 도구 초기화 */
    initDevTools(gameInstance) {
        if (CONFIG.isDev) {
            import('../utils/dev/TestManager.js').then((module) => {
                new module.default(gameInstance);
            }).catch(err => console.error('[Bootstrapper] TestManager 로드 실패:', err));
        }
    }
}

export const bootstrapper = new Bootstrapper();
export default bootstrapper;

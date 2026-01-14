import BasePopup from './BasePopup.js';
import { soundManager } from '../../services/SoundManager.js';
import authManager from '../../services/AuthManager.js';
import { platformManager } from '../../services/PlatformManager.js';

/**
 * LoginSelectionPopup.js
 * 게스트/구글 로그인 선택 팝업
 */
export default class LoginSelectionPopup extends BasePopup {
    constructor(popupManager) {
        super('login-selection-popup', popupManager);

        this.btnGuest = null;
        this.btnGoogle = null;
        this.onComplete = null;

        this.createUI();
        this.mount();
    }

    /**
     * 팝업 UI 동적 생성
     */
    createUI() {
        // 팝업 컨테이너 생성
        const popupHTML = `
            <div id="login-selection-popup" class="modal-overlay hidden">
                <div class="modal-content system-popup-content">
                    <h2>환영합니다!</h2>
                    <p style="margin-bottom: 30px; text-align: center; line-height: 1.6;">
                        게임을 시작하려면 로그인 방식을 선택해주세요
                    </p>
                    
                    <div class="modal-buttons horizontal" style="gap: 15px; display: flex; justify-content: center;">
                        <button id="btn-login-guest" class="game-btn theme-cyan modal-btn-lg" style="flex: 1; max-width: 200px;">
                            게스트로 시작
                        </button>
                        <button id="btn-login-google" class="game-btn theme-gold modal-btn-lg" style="flex: 1; max-width: 200px;">
                            <img src="./assets/ui/google-icon.png" 
                                 style="width: 20px; height: 20px; margin-right: 8px; vertical-align: middle;" 
                                 onerror="this.style.display='none'" 
                                 alt="Google">
                            구글 계정으로 시작
                        </button>
                    </div>
                    
                    <p style="margin-top: 20px; font-size: 0.85em; color: #888; text-align: center;">
                        게스트는 언제든지 구글 계정으로 연동할 수 있습니다
                    </p>
                </div>
            </div>
        `;

        // DOM에 추가
        const gameContainer = document.getElementById('game-container');
        if (gameContainer) {
            gameContainer.insertAdjacentHTML('beforeend', popupHTML);
        }

        // 요소 참조 업데이트
        this.element = document.getElementById('login-selection-popup');
        this.btnGuest = this.qs('#btn-login-guest');
        this.btnGoogle = this.qs('#btn-login-google');
    }

    bindEvents() {
        if (this.btnGuest) {
            this.addListener(this.btnGuest, 'click', async () => {
                this.playClickSound();
                await this.handleGuestLogin();
            });
        }

        if (this.btnGoogle) {
            this.addListener(this.btnGoogle, 'click', async () => {
                this.playClickSound();
                await this.handleGoogleLogin();
            });
        }
    }

    /**
     * 게스트 로그인 처리
     */
    async handleGuestLogin() {
        try {
            platformManager.setLoadingState(true);

            // 기존 익명 로그인 플로우 (AuthManager.login())
            await authManager.login();

            this.hide();
            if (this.onComplete) {
                this.onComplete('guest');
            }
        } catch (error) {
            console.error('[LoginSelection] Guest login failed:', error);
            alert('게스트 로그인에 실패했습니다. 다시 시도해주세요.');
        } finally {
            platformManager.setLoadingState(false);
        }
    }

    /**
     * 구글 로그인 처리
     */
    async handleGoogleLogin() {
        try {
            platformManager.setLoadingState(true);

            // Google OAuth 플로우 시작
            await authManager.loginWithGoogle();

            // OAuth 리다이렉트가 발생하므로 이 이후 코드는 실행되지 않음
            // 리다이렉트 후 돌아오면 Game.js에서 세션 복구 처리
        } catch (error) {
            console.error('[LoginSelection] Google login failed:', error);
            alert('구글 로그인에 실패했습니다. 다시 시도해주세요.');
            platformManager.setLoadingState(false);
        }
    }

    /**
     * 팝업 표시
     * @param {Object} options
     * @param {Function} [options.onComplete] 로그인 완료 콜백
     */
    show(options = {}) {
        this.onComplete = options.onComplete || null;

        // [Modified] Google Login Removed - Skip popup and login as guest immediately
        console.log('[LoginSelection] Skipping popup, auto-login as guest (Google Login Removed)');
        this.handleGuestLogin();

        // super.show(options); // Do not show popup
    }

    hide() {
        super.hide();
        this.onComplete = null;
    }
}

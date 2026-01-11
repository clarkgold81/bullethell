import { soundManager } from './SoundManager.js';
import { platformManager } from './PlatformManager.js';
import GameState from '../states/GameState.js';

/**
 * 백버튼 핸들러
 * Android Native 백버튼 및 Web History 백버튼 처리를 담당합니다.
 */
export class BackButtonHandler {
    constructor(game) {
        this.game = game;
    }

    /**
     * 백버튼 이벤트 처리
     * @param {boolean} fromPopState - Web popstate 이벤트에서 호출되었는지 여부
     */
    async onBackPress(fromPopState = false) {
        // 1. SystemPopup(게임 종료 확인) 팝업이 이미 떠있으면 무시
        if (this.game.uiManager.popupManager.systemPopup.isActive()) {
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return;
        }

        // 1-1. ConsentPopup(약관 동의)이 떠있으면 무시 (필수 동의이므로 뒤로가기 불가)
        if (this.isConsentPopupVisible()) {
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return;
        }

        // 2. 다른 팝업들(리더보드, 설정, WebView, DailyReward 등)이 열려있으면 닫기
        if (await this.handleOtherPopups(fromPopState)) {
            return;
        }

        // 3. 게임오버 상태 처리
        if (await this.handleGameOverState(fromPopState)) {
            return;
        }

        // 4. 시작 화면 또는 게임 플레이 중 - 종료 확인 팝업 표시
        await this.handleExitConfirmation(fromPopState);
    }

    /**
     * Consent 팝업 가시성 체크
     */
    isConsentPopupVisible() {
        const consentModal = document.getElementById('consent-modal');
        return (
            consentModal &&
            !consentModal.classList.contains('hidden') &&
            window.getComputedStyle(consentModal).display !== 'none'
        );
    }

    /**
     * 팝업 가시성 체크 헬퍼
     */
    isPopupVisible(element) {
        if (!element) return false;
        const hasHiddenClass = element.classList.contains('hidden');
        const displayStyle = window.getComputedStyle(element).display;
        return !hasHiddenClass && displayStyle !== 'none';
    }

    /**
     * 기타 팝업들 처리 (리더보드, 설정 등)
     * @returns 팝업이 닫혔으면 true
     */
    async handleOtherPopups(fromPopState) {
        const popupManager = this.game.uiManager.popupManager;

        // 리더보드 팝업 체크
        const leaderboardModal = document.getElementById('leaderboard-modal');
        if (this.isPopupVisible(leaderboardModal)) {
            popupManager.leaderboardPopup.hide();
            soundManager.playSFX('click');
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return true;
        }

        // 설정 팝업 체크
        const settingsModal = document.getElementById('settings-modal');
        if (this.isPopupVisible(settingsModal)) {
            popupManager.settingsPopup.hide();
            soundManager.playSFX('click');
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return true;
        }

        // WebView 팝업 체크
        const webviewModal = document.getElementById('webview-modal');
        if (this.isPopupVisible(webviewModal)) {
            popupManager.webViewPopup.hide();
            soundManager.playSFX('click');
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return true;
        }

        // DailyReward 팝업 체크
        const dailyRewardModal = document.getElementById('daily-reward-modal');
        if (this.isPopupVisible(dailyRewardModal)) {
            if (popupManager.dailyRewardPopup) {
                popupManager.dailyRewardPopup.hide();
            }
            soundManager.playSFX('click');
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return true;
        }

        return false;
    }

    /**
     * 게임오버 상태 처리
     * @returns 처리되었으면 true
     */
    async handleGameOverState(fromPopState) {
        if (this.game.state !== GameState.GAME_OVER) {
            return false;
        }

        const gameoverElement = document.getElementById('game-over-screen');

        if (!gameoverElement) {
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return true;
        }

        // 게임오버 화면이 보이는지 확인
        const isGameOverShown =
            !gameoverElement.classList.contains('hidden') &&
            window.getComputedStyle(gameoverElement).display !== 'none';

        if (!isGameOverShown) {
            // 아직 폭발 애니메이션/카메라 줌 진행 중
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return true;
        }

        // 부활 버튼이 표시되어있는지 확인
        if (this.isReviveButtonVisible()) {
            // 부활 기회가 남아있음 - 뒤로가기 무시
            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
            return true;
        }

        // 부활 버튼이 없음 - 시작 화면으로 복귀
        this.game.screens.gameover.hide();
        this.game.screens.start.show();
        this.game.state = GameState.START;

        // 시작 화면에서 배너 표시
        this.game.adsManager.showBanner();

        if (fromPopState) {
            history.pushState(null, '', location.href);
        }
        return true;
    }

    /**
     * 부활 버튼 가시성 체크
     */
    isReviveButtonVisible() {
        const reviveButton = document.getElementById('btn-revive');
        if (!reviveButton) return false;

        const reviveDisplay = window.getComputedStyle(reviveButton).display;
        const reviveOpacity = parseFloat(window.getComputedStyle(reviveButton).opacity);

        return reviveDisplay !== 'none' && reviveOpacity > 0;
    }

    /**
     * 앱 종료 확인 처리
     */
    async handleExitConfirmation(fromPopState) {
        const previousState = this.game.state;
        let pauseStart = 0;

        // 게임 중이면 일시정지 처리
        if (this.game.state === GameState.PLAYING || this.game.state === GameState.INTRO) {
            this.game.state = GameState.PAUSED;
            pauseStart = performance.now();
        }

        const msg = this.game.localization.get('exit_confirm') || '게임을 종료하시겠습니까?';
        const title = this.game.localization.get('exit_title') || '게임 종료';

        const choice = await this.game.uiManager.popupManager.systemPopup.showConfirm(msg, title);

        if (choice) {
            if (this.game.backEventCleanup) {
                this.game.backEventCleanup();
                this.game.backEventCleanup = null;
            }
            if (!fromPopState) {
                history.back();
            }

            // 앱 종료 처리
            platformManager.exitApp();

            if (!platformManager.isNative) {
                if (fromPopState) {
                    history.back();
                } else {
                    window.close();
                }
            }
        } else {
            // 취소 시 상태 복구
            if (previousState === GameState.PLAYING || previousState === GameState.INTRO) {
                this.game.state = previousState;
                // 일시정지된 시간만큼 타이머 보정
                const duration = performance.now() - pauseStart;
                this.game.startTime += duration;
                this.game.introStartTime += duration;
            }

            if (fromPopState) {
                history.pushState(null, '', location.href);
            }
        }
    }
}

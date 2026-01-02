/**
 * GameCallbacks.js
 * Game.js constructor에서 분리된 화면별 콜백 팩토리 함수들
 */
import CONFIG from '../config/Config.js';
import VersionManager from '../config/VersionManager.js';
import GameState from '../states/GameState.js';

/**
 * @typedef {import('../core/Game.js').default} Game
 */

/**
 * StartScreen 콜백 생성
 * @param {Game} game - Game 인스턴스
 * @returns {Object} StartScreen에 전달할 콜백 객체
 */
export function createStartScreenCallbacks(game) {
    return {
        onClick: () => {
            game.soundManager.playSFX('click');
        },

        onStart: async () => {
            // 실드 사용 여부는 game.startGame() 내부의 shieldManager.useIfSelected()에서 통합 처리함.
            // 여기서 미리 소모하거나 선택을 해제하면 startGame()에서 실드를 인지하지 못함.
            game.startGame(false);
        },

        onGodMode: () => {
            game.soundManager.playSFX('click');
            // 무적 모드에서는 실드를 소모하지 않도록 선택 해제
            if (game.shieldManager) {
                game.shieldManager.setSelected(false);
            }
            game.startGame(true);
        },

        onShieldCharge: async () => {
            game.soundManager.playSFX('click');
            if (!VersionManager.isFeatureEnabled('shieldItem')) return;
            await game.handleShieldAdReward();
        },

        onShieldToggle: () => {
            if (!VersionManager.isFeatureEnabled('shieldItem')) return;

            game.isShieldSelected = !game.isShieldSelected;
            game.player.isShieldActive = game.isShieldSelected;

            if (game.isShieldSelected) {
                game.soundManager.playSFX('revive', 1.0, 1.0, 1.3);
            } else {
                game.soundManager.playSFX('click');
            }

            game.shieldManager.setSelected(game.isShieldSelected);
        },

        onZeroShieldTouch: () => {
            // StartScreen에서 직접 처리
        },

        onLeaderboard: async () => {
            game.soundManager.playSFX('click');
            // Use PopupManager
            if (game.uiManager && game.uiManager.popupManager) {
                await game.uiManager.popupManager.leaderboardPopup.show(game);
            }
        }
    };
}

/**
 * GameOverScreen 콜백 생성
 * @param {Game} game - Game 인스턴스
 * @returns {Object} GameOverScreen에 전달할 콜백 객체
 */
export function createGameOverCallbacks(game) {
    return {
        onHome: async () => {
            game.soundManager.playSFX('click');
            game.soundManager.playSFX('transition', 0.8);

            game.soundManager.fadeOutBGM(0.5);
            // 홈으로 돌아올 때 전면 광고 조건부 노출 (예: 3게임당 1회)
            const shouldShowAd = game.playCount % CONFIG.ads.interstitialInterval === 0;
            if (shouldShowAd) {
                await game.adsManager.showInterstitialAd();
            }

            game.screens.gameover.hide();
            game.screens.start.show();

            game.uiManager.initSafeArea();
            game.uiManager.setGameUI(false);
            game.stateManager.changeState(GameState.START);

            // [수정] 플레이어를 리셋하고 Placeholder 위치로 즉시 동기화
            game.player.reset();
            game.recalcStartScreenPosition(); 
            game.updateStartScreenPlayerPosition();

            // 홈으로 돌아올 때 배너 다시 표시
            game.adsManager.showBanner();

            // 홈으로 돌아올 때 실드가 있으면 자동 선택
            if (game.shieldManager.count > 0) {
                game.shieldManager.setSelected(true);
            }

            if (game.screens.start) {
                game.screens.start.updateButtonStatus(game.localization);
            }

            // 다음 게임을 위한 '실드' 광고 혹은 '일일보상' 광고를 미리 준비합니다.
            game.adsManager.updateContextualPreload('home');
        },

        onRestart: async () => {
            game.soundManager.playSFX('click');
            game.startGame(false);
        },

        onRevive: () => {
            game.soundManager.playSFX('click');
            game.gameFlowManager.handleRevive();
        }
    };
}

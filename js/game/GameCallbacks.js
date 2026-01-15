/**
 * GameCallbacks.js
 * Game.js constructor에서 분리된 화면별 콜백 팩토리 함수들
 */
import CONFIG from '../config/Config.js';
import VersionManager from '../config/VersionManager.js';
import GameState from '../states/GameState.js';
import { SoundKeys } from '../config/Constants.js';
import { delay } from '../utils/AsyncUtils.js';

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
            game.soundManager.playSFX(SoundKeys.CLICK);
        },

        onStart: async () => {
            // 실드 사용 여부는 game.startGame() 내부의 shieldManager.useIfSelected()에서 통합 처리함.
            // 여기서 미리 소모하거나 선택을 해제하면 startGame()에서 실드를 인지하지 못함.
            game.startGame(false);
        },

        onGodMode: () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
            // 무적 모드에서는 실드를 소모하지 않도록 선택 해제
            if (game.shieldManager) {
                game.shieldManager.setSelected(false);
            }
            game.startGame(true);
        },

        onShieldCharge: async () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
            if (!VersionManager.isFeatureEnabled('shieldItem')) return;
            await game.handleShieldAdReward();
        },

        onShieldToggle: () => {
            if (!VersionManager.isFeatureEnabled('shieldItem')) return;

            const newStatus = !game.shieldManager.isSelected;

            // 해제할 때만 클릭음 재생 (선택 시에는 setSelected 내부에서 shield_equip 재생됨)
            if (!newStatus) {
                game.soundManager.playSFX(SoundKeys.CLICK);
            }

            game.shieldManager.setSelected(newStatus);

            // 레거시 상태 동기화
            game.isShieldSelected = newStatus;
        },

        onZeroShieldTouch: () => {
            // StartScreen에서 직접 처리
        },

        onLeaderboard: async () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
            // Use PopupManager
            if (game.uiManager && game.uiManager.popupManager) {
                await game.uiManager.popupManager.leaderboardPopup.show(game);
            }
        },
        onGetCooldownText: () => {
            return game.shieldManager ? game.shieldManager.getCooldownRemainingText() : '00:00:00';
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
            game.soundManager.playSFX(SoundKeys.CLICK);
            game.soundManager.playSFX(SoundKeys.TRANSITION, 0.8);

            game.soundManager.fadeOutBGM(0.5);

            // [Fix] 광고보다 화면 전환을 먼저 처리하여 사용자 경험 개선
            game.screens.gameover.hide();
            game.screens.start.show();

            game.uiManager.initSafeArea();
            game.uiManager.setGameUI(false);
            game.stateManager.changeState(GameState.START);

            // 홈으로 돌아올 때 전면 광고 조건부 노출 (예: 3게임당 1회)
            // [Updated] Use persistent play count tailored from server Sync
            console.log(
                `[GameCallbacks] Home Clicked - Persistent Play Count: ${game.persistentPlayCount}, Local Count: ${game.interstitialCounter}`
            );
            let shouldShowAd = false;
            if (game.persistentPlayCount && game.persistentPlayCount > 0) {
                // 서버 카운트가 있으면 모듈러 연산 사용 (누적 카운트 기준)
                shouldShowAd = game.persistentPlayCount % CONFIG.ads.interstitialInterval === 0;
            } else {
                // Fallback (Offline/Anon/First-load): Use local interval logic
                shouldShowAd = game.interstitialCounter >= CONFIG.ads.interstitialInterval;
            }

            if (shouldShowAd) {
                // [Fix] UI 렌더링(StartScreen 표시 및 레이아웃 재계산)과 네이티브 광고 호출이 동시에 일어나면
                // STATUS_BREAKPOINT(GPU 프로세스 크래시)가 발생할 수 있습니다.
                // 따라서 화면 전환이 완전히 안정화된 후(약 300ms) 광고를 호출합니다.
                delay(300).then(() => {
                    game.adsManager.showInterstitial().then((success) => {
                        if (success) {
                            // 로컬 카운터는 리셋 (서버 카운트는 유지)
                            game.interstitialCounter = 0;
                        }
                    });
                });
            }

            // [수정] 카메라 및 플레이어 상태 리셋
            game.camera.reset();
            game.player.reset();

            // [Fix] StartScreen DOM이 완전히 렌더링된 후 플레이어 위치 재계산
            delay(100).then(() => {
                game.recalcStartScreenPosition();
                game.updateStartScreenPlayerPosition();
                // 플레이어 랜딩 애니메이션 (위에서 떨어지는 효과)
                game.player.animateLanding(600);
            });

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
            game.soundManager.playSFX(SoundKeys.CLICK);
            game.startGame(false);
        },

        onRevive: () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
            game.gameFlowManager.handleRevive();
        }
    };
}

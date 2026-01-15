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

            // 홈으로 돌아올 때 전면 광고 조건부 노출
            console.log(`[GameCallbacks] Home Clicked - PlayCount: ${game.persistentPlayCount}`);

            let shouldShowAd = false;
            if (game.persistentPlayCount && game.persistentPlayCount > 0) {
                shouldShowAd = game.persistentPlayCount % CONFIG.ads.interstitialInterval === 0;
            } else {
                shouldShowAd = game.interstitialCounter >= CONFIG.ads.interstitialInterval;
            }

            // [수정] 카메라 및 플레이어 상태 리셋
            game.camera.reset();
            game.player.reset();

            // [Fix] 플레이어 랜딩 로직을 함수화하여 광고 유무에 따라 호출 시점 조절
            const triggerLanding = (delayMs = 100) => {
                delay(delayMs).then(() => {
                    /** @type {any} */
                    const pos = game.uiController.recalcStartScreenPosition();

                    // X 위치 결정: 계산된 결과가 없으면 화면 중앙으로 강제 설정
                    let finalX = pos && pos.x !== undefined ? pos.x : game.cachedStartPlayerX;

                    if (finalX === undefined || finalX <= 10) {
                        finalX = CONFIG.canvasWidth / 2;
                    }

                    game.player.x = finalX;
                    game.player.targetX = finalX;

                    if (game.player.y <= 10 || !pos) {
                        game.player.y = CONFIG.canvasHeight - CONFIG.gameplay.playerStartYOffset;
                        game.player.targetY = game.player.y;
                    } else if (pos && pos.y !== undefined) {
                        game.player.y = pos.y;
                        game.player.targetY = pos.y;
                    }

                    game.updateStartScreenPlayerPosition();
                    // [사용자 요청] 위에서 떨어지는 애니메이션 제거하고 즉시 배치
                    game.player.isLanding = false;
                });
            };

            // [Fix] 광고보다 화면 전환을 먼저 처리하여 사용자 경험 개선
            // StartScreen 애니메이션이 끝난 후(Transition completion) 시점에 광고를 노출하거나 위치를 잡습니다.
            game.screens.gameover.hide();
            game.screens.start.show(true, async () => {
                if (shouldShowAd) {
                    // [Fix] 화면 전환 애니메이션이 완전히 끝난 후(콜백 시점) 전면 광고 노출
                    // [Fix] 광고 시청 여부를 체크하여 다음 판 카운트 증가 여부 결정에 활용
                    const adResult = await game.adsManager.showInterstitial();

                    // 광고를 보지 않았거나 실패했을 경우 다음 게임 시작 시 카운트 증가 방지
                    game.adSkippedForPlayCount = !adResult;

                    // 로컬 카운터 리셋 (광고 시도 성공/실패 무관하게 카운트 소비)
                    game.interstitialCounter = 0;
                    // 광고 창이 닫힌 후 웹뷰 레이아웃 재계산 및 플레이어 배치 (200ms 여유)
                    triggerLanding(200);
                } else {
                    // 이번 판이 3의 배수가 아니었던 경우 플래그 초기화
                    game.adSkippedForPlayCount = false;
                    // 광고가 없는 경우 즉시 위치 갱신
                    triggerLanding(0);
                }
            });

            game.uiManager.initSafeArea();
            game.uiManager.setGameUI(false);
            game.stateManager.changeState(GameState.START);

            // 홈으로 돌아올 때 배너 다시 표시
            game.adsManager.showBanner();

            // 홈으로 돌아올 때 실드가 있으면 자동 선택
            if (game.shieldManager.count > 0) {
                game.shieldManager.setSelected(true);
            }

            if (game.screens.start) {
                game.screens.start.updateButtonStatus(game.localization);
            }

            // 다음 게임을 위한 광고 미리 준비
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

/**
 * GameCallbacks.js
 * Game.js constructor에서 분리된 화면별 콜백 팩토리 함수들
 */
import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import { SoundKeys } from '../config/Constants.js';
import { delay } from '../utils/AsyncUtils.js';
import { persistenceService } from '../services/PersistenceService.js';
import { dailyMissionService, SHIELD_COIN_COST } from '../services/DailyMissionService.js';
import STORAGE_KEYS from '../utils/StorageKeys.js';

/**
 * @typedef {import('./Game.js').default} Game
 */

/**
 * StartScreen 콜백 생성
 * @param {Game} game - Game 인스턴스
 * @returns {Object} StartScreen에 전달할 콜백 객체
 */
export function createStartScreenCallbacks(game) {
    const startGame = (invincible = false) => {
        if (!game.energyService.consume()) {
            game.screens.start.updateEnergyStatus();
            return false;
        }
        game.screens.start.updateEnergyStatus();
        game.startGame(invincible);
        return true;
    };

    return {
        onClick: () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
        },

        onStart: async () => {
            startGame(false);
        },

        canStart: () => game.energyService.getStatus().energy > 0,
        getEnergyStatus: () => game.energyService.getStatus(),
        onEnergyAd: async () => {
            const rewarded = await game.adService.showRewardedAd('energy');
            if (rewarded) game.energyService.grantOne();
            game.screens.start.updateEnergyStatus();
            return rewarded;
        },

        /**
         * 에너지 0 상태에서 게임 시작 버튼 클릭 시:
         * confirm → 광고 시청 → 에너지 1개 충전 (자동 시작하지 않고 대기)
         */
        onEnergyAdAndStart: async () => {
            const popup = game.uiManager?.popupManager?.systemPopup;
            if (!popup) return;

            const localization = game.localization;
            const title = localization?.get('energy_recharge_title') || '에너지 부족';
            const message = localization?.get('energy_recharge_confirm') || '에너지가 없습니다.\n광고를 보고 충전하시겠습니까?';

            const confirmed = await popup.showConfirm(message, title, true);
            if (!confirmed) return;

            const rewarded = await game.adService.showRewardedAd('energy');
            if (!rewarded) return;

            game.energyService.grantOne();
            game.screens.start.updateEnergyStatus();
        },

        // 데일리 미션/코인 (Phase 1)
        getDailyMissions: () => dailyMissionService.getTodayMissions(),
        getCoinBalance: () => dailyMissionService.getCoinBalance(),
        getCoinBoostStatus: () => dailyMissionService.getCoinBoostStatus(),
        getShieldCoinCost: () => SHIELD_COIN_COST,
        onClaimMission: (missionId) => {
            return dailyMissionService.claimMission(missionId);
        },

        onCoinBoostAd: async () => {
            const rewarded = await game.adService.showRewardedAd('coin_boost');
            if (!rewarded) return null;
            return dailyMissionService.activateCoinBoost();
        },
        isShieldEquipped: () => game.isShieldEquipped || game.player.hasShield,
        onShieldAd: async () => {
            if (game.isShieldEquipped || game.player.hasShield) return false;

            const popup = game.uiManager?.popupManager?.systemPopup;
            const localization = game.localization;

            const equipShield = () => {
                game.isShieldEquipped = true;
                game.player.hasShield = true;
                persistenceService.setItem(STORAGE_KEYS.SHIELD_EQUIPPED, true);
                game.soundManager.playSFX(SoundKeys.CONGRATULATIONS);
                if (game.effectManager) {
                    game.effectManager.createExplosion(
                        game.player.x,
                        game.player.y,
                        CONFIG.colors.god,
                        20,
                        1.5
                    );
                }
            };
            const refreshStartScreen = () => {
                if (game.screens && game.screens.start) {
                    game.screens.start.updateShieldStatus();
                    game.screens.start.updateDailyMissionsPanel?.();
                }
            };

            // 실드 충전권이 있으면 사용을 먼저 제안한다
            const chargeStatus = { charges: 0 };
            if (chargeStatus.charges > 0) {
                const chargeMessage = (localization?.get('shield_charge_use_confirm') || '실드 충전권 {count}개를 보유 중입니다.\n충전권 1개를 사용해 실드를 장착하시겠습니까?')
                    .replace('{count}', String(chargeStatus.charges));
                const chargeTitle = localization?.get('shield_recharge_title') || '실드 장착';

                let chargeConfirmed = true;
                if (popup) {
                    chargeConfirmed = await popup.showConfirm(chargeMessage, chargeTitle, true);
                }
                if (!chargeConfirmed) return false;

                if (dailyMissionService.consumeShieldCharge()) {
                    equipShield();
                    refreshStartScreen();
                    return true;
                }
                // 충전권이 사라졌으면 아래 흐름으로 폴백
            }

            // 코인이 충분하면 코인 결제를 먼저 제안한다 (광고는 폴백)
            if (dailyMissionService.getCoinBalance() >= SHIELD_COIN_COST) {
                const coinMessage = (localization?.get('shield_coin_confirm') || '{cost}코인으로 실드를 장착하시겠습니까?\n(다음 게임에서 1회 피격 방어)')
                    .replace('{cost}', String(SHIELD_COIN_COST));
                const coinTitle = localization?.get('shield_recharge_title') || '실드 장착';

                let coinConfirmed = true;
                if (popup) {
                    coinConfirmed = await popup.showConfirm(coinMessage, coinTitle, true);
                }
                if (!coinConfirmed) return false;

                if (dailyMissionService.spendCoins(SHIELD_COIN_COST)) {
                    equipShield();
                    refreshStartScreen();
                    return true;
                }
            }

            // 코인 부족 시 광고 폴백 없이 안내 토스트만 표시
            const lackMsg = (
                localization?.get('shield_insufficient_coins') ||
                '코인이 부족합니다. ({cost}코인 필요)'
            ).replace('{cost}', String(SHIELD_COIN_COST));
            game.uiManager?.popupManager?.showToast?.(lackMsg);
            if (!game.uiManager?.popupManager?.showToast) {
                const { default: UIHelper } = await import('../ui/utils/UIHelper.js');
                UIHelper.showToast(lackMsg);
            }
            refreshStartScreen();
            return false;
        },

        onGodMode: () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
            startGame(true);
        },



        onLeaderboard: async () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
            // Use PopupManager
            if (game.uiManager && game.uiManager.popupManager) {
                await game.uiManager.popupManager.leaderboardPopup.show(game);
            }
        },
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

            // [수정] 카메라 및 플레이어 상태 리셋
            game.camera.reset();
            game.player.reset();

            // 화면 전환이 끝난 뒤 플레이어 위치를 다시 계산합니다.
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

            game.screens.gameover.hide();
            game.screens.start.show(true, async () => {
                triggerLanding(0);
            });

            game.uiManager.initSafeArea();
            game.uiManager.setGameUI(false);
            game.stateManager.changeState(GameState.START);



            if (game.screens.start) {
                game.screens.start.updateButtonStatus(game.localization);
            }
        },

        onRestart: async () => {
            game.soundManager.playSFX(SoundKeys.CLICK);
            if (!game.energyService.consume()) {
                game.screens.gameover.hide();
                game.screens.start.show();
                game.uiManager.setGameUI(false);
                game.stateManager.changeState(GameState.START);
            } else {
                game.screens.start.updateEnergyStatus();
                game.startGame(false);
            }
        }
    };
}

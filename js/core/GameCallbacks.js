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
import { skinService } from '../services/SkinService.js';
import { supabaseManager } from '../integrations/supabase/SupabaseManager.js';
import authService from '../services/AuthService.js';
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
        game.player?.renderer?.setStartShieldState?.('hidden');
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
        getDailyFreeShieldStatus: () => ({
            available: dailyMissionService.isDailyFreeShieldAvailable()
        }),
        onClaimMission: (missionId) => {
            return dailyMissionService.claimMission(missionId);
        },

        // 샵 코어 도형 스킨
        getCoreSkins: () => skinService.getCatalog(),
        onBuyCoreSkin: (skinId) => {
            const result = skinService.buyAndEquip(skinId);
            if (result.ok) {
                supabaseManager.updateEquippedSkin(authService.getUserId(), skinId);
            }
            return result;
        },
        onEquipCoreSkin: (skinId) => {
            const ok = skinService.equip(skinId);
            if (ok) {
                supabaseManager.updateEquippedSkin(authService.getUserId(), skinId);
            }
            return ok;
        },

        onCoinBoostAd: async () => {
            const rewarded = await game.adService.showRewardedAd('coin_boost');
            if (!rewarded) return null;
            return dailyMissionService.activateCoinBoost();
        },
        isShieldEquipped: () => game.isShieldEquipped || game.player.hasShield,
        onShieldAd: async () => {
            const equipShield = () => {
                game.isShieldEquipped = true;
                game.player.hasShield = true;
                persistenceService.setItem(STORAGE_KEYS.SHIELD_EQUIPPED, true);
                game.soundManager.playSFX(SoundKeys.SHIELD_EQUIP, 0.9, 0.82);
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

            // 로비에서는 주인공을 다시 눌러 실드를 해제할 수 있다.
            if (game.isShieldEquipped || game.player.hasShield) {
                game.isShieldEquipped = false;
                game.player.hasShield = false;
                persistenceService.setItem(STORAGE_KEYS.SHIELD_EQUIPPED, false);
                dailyMissionService.releaseDailyFreeShield();
                game.soundManager.playSFX(SoundKeys.SHIELD_UNEQUIP, 0.75, 0.9);
                refreshStartScreen();
                return 'unequipped';
            }

            // 실드는 점수 경쟁에 영향을 주지 않도록 하루 1회만 무료로 제공한다.
            if (!dailyMissionService.claimDailyFreeShield()) {
                refreshStartScreen();
                return false;
            }

            equipShield();
            refreshStartScreen();
            return true;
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
    let isRestartPending = false;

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

            // fadeOutBGM is asynchronous; explicitly restore the lobby track after
            // returning home so the home screen never remains silent.
            game.soundManager.playBGM(SoundKeys.BGM_LOBBY);



            if (game.screens.start) {
                game.screens.start.updateButtonStatus(game.localization);
            }
        },

        onRestart: async () => {
            if (isRestartPending) return;
            isRestartPending = true;
            try {
                game.soundManager.playSFX(SoundKeys.CLICK);

                if (!game.energyService.consume()) {
                    const popup = game.uiManager?.popupManager?.systemPopup;
                    if (!popup) return;

                    const localization = game.localization;
                    const title = localization?.get('energy_recharge_title') || '에너지 부족';
                    const message =
                        localization?.get('energy_restart_confirm') ||
                        '에너지가 없습니다.\n광고를 보고 다시 하시겠습니까?';

                    const confirmed = await popup.showConfirm(message, title, true);
                    if (!confirmed) return;

                    const rewarded = await game.adService?.showRewardedAd('energy');
                    if (!rewarded) return;

                    game.energyService.grantOne();
                    if (!game.energyService.consume()) return;
                }

                game.screens.start?.updateEnergyStatus?.();
                game.startGame(false);
            } finally {
                isRestartPending = false;
            }
        }
    };
}

/**
 * GameCallbacks.js
 * Game.js constructor에서 분리된 화면별 콜백 팩토리 함수들
 */
import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import { SoundKeys } from '../config/Constants.js';
import { delay } from '../utils/AsyncUtils.js';
import { persistenceService } from '../services/PersistenceService.js';
import { dailyMissionService, SHIELD_COIN_COST, REFERRAL_REWARD_COINS } from '../services/DailyMissionService.js';
import { tournamentService } from '../services/TournamentService.js';
import { seasonPassService, MISSION_CLAIM_XP } from '../services/SeasonPassService.js';
import { buildInviteUrl } from '../ui/ShareCard.js';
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
    const ownInviteCode = () => (authService.getUserId() || 'guest').slice(0, 8);
    const startGame = (invincible = false) => {
        if (!game.energyService.consume()) {
            game.screens.start.updateEnergyStatus();
            return false;
        }
        game.tournamentTheme = null;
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
        getBonusAdStatus: () => dailyMissionService.getBonusAdStatus(),
        getShieldCoinCost: () => SHIELD_COIN_COST,
        onClaimMission: (missionId) => {
            const amount = dailyMissionService.claimMission(missionId);
            if (amount > 0) seasonPassService.addXp(MISSION_CLAIM_XP);
            return amount;
        },
        onDoubleClaimMission: async (missionId) => {
            const mission = dailyMissionService.getTodayMissions().find((m) => m.id === missionId);
            if (!mission || !mission.completed || mission.claimed) return 0;
            const rewarded = await game.adService.showRewardedAd('mission_double');
            if (!rewarded) return 0;
            const amount = dailyMissionService.claimMission(missionId, 2);
            if (amount > 0) seasonPassService.addXp(MISSION_CLAIM_XP);
            return amount;
        },

        // 시즌 패스 (Phase 3)
        getSeasonStatus: () => seasonPassService.getStatus(),
        onClaimSeasonReward: () => seasonPassService.claimNextReward(),

        // 초대 보상 (Phase 3): 본인 초대 링크 + 대기 추천인 보상 수령
        getInviteUrl: () => buildInviteUrl(location.origin, location.pathname, ownInviteCode()),
        getReferralRewardCoins: () => REFERRAL_REWARD_COINS,
        claimReferralReward: () => dailyMissionService.claimReferralReward(ownInviteCode()),
        onBonusCoinsAd: async () => {
            if (dailyMissionService.getBonusAdStatus().claimsRemaining <= 0) return 0;
            const rewarded = await game.adService.showRewardedAd('coin_bonus');
            return rewarded ? dailyMissionService.grantBonusAdCoins() : 0;
        },
        getShieldChargeStatus: () => dailyMissionService.getShieldChargeStatus(),
        onShieldChargeAd: async () => {
            if (dailyMissionService.getShieldChargeStatus().isFull) return false;
            const rewarded = await game.adService.showRewardedAd('shield_charge');
            return rewarded ? dailyMissionService.grantShieldCharge() : false;
        },

        // 주간 토너먼트 (실드 불가·부활 없음, 고정 테마)
        getTournamentStatus: () => {
            const theme = tournamentService.getCurrentTheme();
            const best = tournamentService.getWeeklyBest();
            return { theme, bestScore: best.bestScore, bestElapsed: best.bestElapsed };
        },
        onTournamentStart: async () => {
            if (!game.energyService.consume()) {
                game.screens.start.updateEnergyStatus();
                return false;
            }
            game.tournamentTheme = tournamentService.getCurrentTheme();
            game.screens.start.updateEnergyStatus();
            game.startGame(false);
            return true;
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
            const chargeStatus = dailyMissionService.getShieldChargeStatus();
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
                // 잔액이 부족해졌으면 아래 광고 흐름으로 폴백
            }

            if (popup) {
                const title = localization?.get('shield_recharge_title') || '실드 장착';
                const message = localization?.get('shield_recharge_confirm') || '광고를 보고 실드를 장착하시겠습니까?\n(다음 게임에서 1회 피격 방어)';

                const confirmed = await popup.showConfirm(message, title, true);
                if (!confirmed) return false;
            }

            const rewarded = await game.adService.showRewardedAd('shield');
            if (rewarded) equipShield();
            refreshStartScreen();
            return rewarded;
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
                game.tournamentTheme = null;
                game.screens.start.updateEnergyStatus();
                game.startGame(false);
            }
        }
    };
}

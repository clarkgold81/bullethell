import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStartScreenCallbacks } from '../../../js/core/GameCallbacks.js';
import { dailyMissionService, SHIELD_COIN_COST } from '../../../js/services/DailyMissionService.js';

describe('GameCallbacks - onEnergyAdAndStart', () => {
    let mockGame;
    let callbacks;

    beforeEach(() => {
        mockGame = {
            energyService: {
                getStatus: vi.fn(() => ({ energy: 0, maxEnergy: 3, secondsUntilRecharge: 60 })),
                consume: vi.fn(() => true),
                grantOne: vi.fn()
            },
            adService: {
                showRewardedAd: vi.fn()
            },
            uiManager: {
                popupManager: {
                    systemPopup: {
                        showConfirm: vi.fn()
                    }
                }
            },
            screens: {
                start: {
                    updateEnergyStatus: vi.fn(),
                    updateShieldStatus: vi.fn(),
                    playExitAnimations: vi.fn().mockResolvedValue(true)
                }
            },
            localization: {
                get: vi.fn((key) => {
                    const texts = {
                        energy_recharge_title: '에너지 부족',
                        energy_recharge_confirm: '에너지가 없습니다.\n광고를 보고 충전하시겠습니까?',
                        shield_recharge_title: '실드 장착',
                        shield_recharge_confirm: '광고를 보고 실드를 장착하시겠습니까?\n(다음 게임에서 1회 피격 방어)'
                    };
                    return texts[key] || key;
                })
            },
            player: { hasShield: false },
            isShieldEquipped: false,
            soundManager: {
                playSFX: vi.fn()
            },
            startGame: vi.fn()
        };

        callbacks = createStartScreenCallbacks(mockGame);
    });

    it('에너지가 0일 때 시작 누르면 팝업 확인창을 띄우고, 취소하면 광고 및 게임 시작을 안 해야 한다', async () => {
        mockGame.uiManager.popupManager.systemPopup.showConfirm.mockResolvedValue(false);

        await callbacks.onEnergyAdAndStart();

        expect(mockGame.uiManager.popupManager.systemPopup.showConfirm).toHaveBeenCalledWith(
            '에너지가 없습니다.\n광고를 보고 충전하시겠습니까?',
            '에너지 부족',
            true
        );
        expect(mockGame.adService.showRewardedAd).not.toHaveBeenCalled();
        expect(mockGame.energyService.grantOne).not.toHaveBeenCalled();
        expect(mockGame.startGame).not.toHaveBeenCalled();
    });

    it('팝업에서 확인을 눌렀으나 광고 시청을 취소/실패하면 에너지 충전 및 게임 시작을 안 해야 한다', async () => {
        mockGame.uiManager.popupManager.systemPopup.showConfirm.mockResolvedValue(true);
        mockGame.adService.showRewardedAd.mockResolvedValue(false);

        await callbacks.onEnergyAdAndStart();

        expect(mockGame.adService.showRewardedAd).toHaveBeenCalledWith('energy');
        expect(mockGame.energyService.grantOne).not.toHaveBeenCalled();
        expect(mockGame.startGame).not.toHaveBeenCalled();
    });

    it('팝업에서 확인 후 광고 시청을 완료하면 에너지를 1 지급하고 UI를 갱신하되, 즉시 게임 시작하지는 않아야 한다', async () => {
        mockGame.uiManager.popupManager.systemPopup.showConfirm.mockResolvedValue(true);
        mockGame.adService.showRewardedAd.mockResolvedValue(true);

        await callbacks.onEnergyAdAndStart();

        expect(mockGame.adService.showRewardedAd).toHaveBeenCalledWith('energy');
        expect(mockGame.energyService.grantOne).toHaveBeenCalledOnce();
        expect(mockGame.screens.start.updateEnergyStatus).toHaveBeenCalled();
        expect(mockGame.screens.start.playExitAnimations).not.toHaveBeenCalled();
        expect(mockGame.startGame).not.toHaveBeenCalled();
    });

    describe('onShieldAd coin-only purchase', () => {
        it('코인이 부족할 때 실드 버튼을 누르면 광고를 호출하지 않고 false를 반환해야 한다', async () => {
            const currentCoins = dailyMissionService.getCoinBalance();
            if (currentCoins > 0) dailyMissionService.spendCoins(currentCoins);

            const result = await callbacks.onShieldAd();

            expect(result).toBe(false);
            expect(mockGame.adService.showRewardedAd).not.toHaveBeenCalled();
            expect(mockGame.isShieldEquipped).toBe(false);
        });

        it('코인이 충분할 때 확인 팝업에서 수락하면 광고 없이 코인을 차감하고 실드를 장착해야 한다', async () => {
            const currentCoins = dailyMissionService.getCoinBalance();
            if (currentCoins < SHIELD_COIN_COST) {
                dailyMissionService.grantCoins(SHIELD_COIN_COST - currentCoins);
            }
            mockGame.uiManager.popupManager.systemPopup.showConfirm.mockResolvedValue(true);

            const result = await callbacks.onShieldAd();

            expect(mockGame.uiManager.popupManager.systemPopup.showConfirm).toHaveBeenCalledWith(
                'shield_coin_confirm',
                '실드 장착',
                true
            );
            expect(mockGame.adService.showRewardedAd).not.toHaveBeenCalled();
            expect(result).toBe(true);
            expect(mockGame.isShieldEquipped).toBe(true);
            expect(mockGame.player.hasShield).toBe(true);
        });
    });
});

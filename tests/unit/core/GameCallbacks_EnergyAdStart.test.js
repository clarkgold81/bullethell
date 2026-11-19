import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStartScreenCallbacks } from '../../../js/core/GameCallbacks.js';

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
                    playExitAnimations: vi.fn().mockResolvedValue(true)
                }
            },
            localization: {
                get: vi.fn((key) => {
                    const texts = {
                        energy_recharge_title: '에너지 부족',
                        energy_recharge_confirm: '에너지가 없습니다.\n광고를 보고 충전하시겠습니까?'
                    };
                    return texts[key] || key;
                })
            },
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
});

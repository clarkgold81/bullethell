import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameOverCallbacks } from '../../../js/core/GameCallbacks.js';

describe('GameCallbacks - GameOver onRestart with Energy', () => {
    let mockGame;
    let gameOverCallbacks;

    beforeEach(() => {
        mockGame = {
            energyService: {
                consume: vi.fn(() => false),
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
                },
                setGameUI: vi.fn()
            },
            screens: {
                start: {
                    show: vi.fn(),
                    updateEnergyStatus: vi.fn()
                },
                gameover: {
                    hide: vi.fn()
                }
            },
            stateManager: {
                changeState: vi.fn()
            },
            localization: {
                get: vi.fn((key) => {
                    const texts = {
                        energy_recharge_title: '에너지 부족',
                        energy_restart_confirm: '에너지가 없습니다.\n광고를 보고 다시 하시겠습니까?'
                    };
                    return texts[key] || key;
                })
            },
            soundManager: {
                playSFX: vi.fn()
            },
            startGame: vi.fn()
        };

        gameOverCallbacks = createGameOverCallbacks(mockGame);
    });

    it('에너지가 남아있을 때 다시 도전 클릭 시 팝업이나 광고 없이 즉시 게임을 재시작해야 한다', async () => {
        mockGame.energyService.consume.mockReturnValue(true);

        await gameOverCallbacks.onRestart();

        expect(mockGame.uiManager.popupManager.systemPopup.showConfirm).not.toHaveBeenCalled();
        expect(mockGame.adService.showRewardedAd).not.toHaveBeenCalled();
        expect(mockGame.screens.start.updateEnergyStatus).toHaveBeenCalledOnce();
        expect(mockGame.startGame).toHaveBeenCalledWith(false);
    });

    it('에너지가 0일 때 다시 도전 클릭 시 광고 확인 팝업을 띄우고, 취소하면 광고 및 재시작을 안 해야 한다', async () => {
        mockGame.energyService.consume.mockReturnValue(false);
        mockGame.uiManager.popupManager.systemPopup.showConfirm.mockResolvedValue(false);

        await gameOverCallbacks.onRestart();

        expect(mockGame.uiManager.popupManager.systemPopup.showConfirm).toHaveBeenCalledWith(
            '에너지가 없습니다.\n광고를 보고 다시 하시겠습니까?',
            '에너지 부족',
            true
        );
        expect(mockGame.adService.showRewardedAd).not.toHaveBeenCalled();
        expect(mockGame.energyService.grantOne).not.toHaveBeenCalled();
        expect(mockGame.screens.gameover.hide).not.toHaveBeenCalled();
        expect(mockGame.startGame).not.toHaveBeenCalled();
    });

    it('팝업에서 확인을 눌렀으나 광고 시청을 취소/실패하면 에너지 충전 및 재시작을 안 해야 한다', async () => {
        mockGame.energyService.consume.mockReturnValue(false);
        mockGame.uiManager.popupManager.systemPopup.showConfirm.mockResolvedValue(true);
        mockGame.adService.showRewardedAd.mockResolvedValue(false);

        await gameOverCallbacks.onRestart();

        expect(mockGame.adService.showRewardedAd).toHaveBeenCalledWith('energy');
        expect(mockGame.energyService.grantOne).not.toHaveBeenCalled();
        expect(mockGame.startGame).not.toHaveBeenCalled();
    });

    it('팝업에서 확인 후 광고 시청을 완료하면 에너지를 충전·소모하고 즉시 게임을 재시작해야 한다', async () => {
        mockGame.energyService.consume.mockReturnValueOnce(false).mockReturnValueOnce(true);
        mockGame.uiManager.popupManager.systemPopup.showConfirm.mockResolvedValue(true);
        mockGame.adService.showRewardedAd.mockResolvedValue(true);

        await gameOverCallbacks.onRestart();

        expect(mockGame.adService.showRewardedAd).toHaveBeenCalledWith('energy');
        expect(mockGame.energyService.grantOne).toHaveBeenCalledOnce();
        expect(mockGame.energyService.consume).toHaveBeenCalledTimes(2);
        expect(mockGame.screens.start.updateEnergyStatus).toHaveBeenCalledOnce();
        expect(mockGame.startGame).toHaveBeenCalledWith(false);
    });
});

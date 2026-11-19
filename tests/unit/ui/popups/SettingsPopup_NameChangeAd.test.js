import { describe, it, expect, vi, beforeEach } from 'vitest';
import SettingsPopup from '../../../../js/ui/popups/SettingsPopup.js';
import SettingsController from '../../../../js/core/SettingsController.js';
import PopupManager from '../../../../js/ui/managers/PopupManager.js';
import { adService } from '../../../../js/services/AdService.js';
import authService from '../../../../js/services/AuthService.js';
import { localization } from '../../../../js/config/Localization.js';

// Mocks
vi.mock('../../../../js/services/AdService.js', () => ({
    adService: {
        showRewardedAd: vi.fn()
    }
}));

vi.mock('../../../../js/services/AuthService.js', () => ({
    default: {
        getUserId: vi.fn(),
        isTestUser: vi.fn().mockReturnValue(false),
        updateName: vi.fn()
    }
}));

vi.mock('../../../../js/services/AnalyticsService.js', () => ({
    default: {
        logEvent: vi.fn()
    }
}));

vi.mock('../../../../js/services/SoundService.js', () => ({
    soundService: {
        playSFX: vi.fn()
    }
}));

describe('설정에서 이름 변경 시 보상형 광고 시청 검증', () => {
    let popupManager;
    let settingsController;
    let mockGame;

    beforeEach(() => {
        document.body.innerHTML = `
            <div id="settings-modal" style="display:none;">
                <h2>설정</h2>
                <div class="settings-legal-links"></div>
                <button id="btn-settings-close"></button>
            </div>
            <div id="modal-container"></div>
        `;

        vi.clearAllMocks();

        authService.getUserId.mockReturnValue('test-user-id');
        authService.updateName.mockResolvedValue({ success: true });

        popupManager = new PopupManager();
        mockGame = {
            soundManager: {
                playBGM: vi.fn(),
                playSFX: vi.fn()
            },
            localization: localization || { get: (k) => k, lang: 'ko' },
            screens: {
                start: {
                    updateTitle: vi.fn(),
                    updateButtonStatus: vi.fn()
                }
            },
            uiManager: {
                popupManager: popupManager,
                setInteractionLocked: vi.fn()
            }
        };

        settingsController = new SettingsController(mockGame);
    });

    it('설정 팝업에서 이름 수정 버튼 클릭 -> 이름 입력 및 확인 시 adService.showRewardedAd("name")가 호출되어야 한다', async () => {
        // Given
        adService.showRewardedAd.mockResolvedValue(true);

        // SystemPopup 프롬프트 및 컨펌 mock
        vi.spyOn(popupManager.systemPopup, 'showPrompt').mockResolvedValue('새닉네임');
        vi.spyOn(popupManager.systemPopup, 'showConfirm').mockResolvedValue(true);
        vi.spyOn(popupManager.systemPopup, 'showAlert').mockResolvedValue(true);

        const settingsPopup = popupManager.settingsPopup;
        settingsPopup.userNameDisplay.textContent = '기존이름';

        const onNameChangeSpy = vi.fn(settingsController.handleNameChange.bind(settingsController));
        settingsPopup.setCallbacks({
            onNameChange: onNameChangeSpy
        });

        const { persistenceService } = await import(
            '../../../../js/services/PersistenceService.js'
        );
        const STORAGE_KEYS = (
            await import('../../../../js/utils/StorageKeys.js')
        ).default;
        vi.spyOn(persistenceService, 'getItem').mockImplementation((key) => {
            if (key === STORAGE_KEYS.PLAYER_NAME) return '기존이름';
            return null;
        });

        // When
        await settingsPopup.openNameChangeDialog();
        expect(onNameChangeSpy).toHaveBeenCalledWith('기존이름');

        // Then
        expect(adService.showRewardedAd).toHaveBeenCalledTimes(1);
        expect(adService.showRewardedAd).toHaveBeenCalledWith('name');
        expect(authService.updateName).toHaveBeenCalledWith('새닉네임', '기존이름');
        expect(settingsPopup.userNameDisplay.textContent).toBe('새닉네임');
    });

    it('보상형 광고 시청을 취소하거나 실패하면 이름 변경(authService.updateName)이 수행되지 않아야 한다', async () => {
        // Given: 광고 시청 실패(false)
        adService.showRewardedAd.mockResolvedValue(false);

        vi.spyOn(popupManager.systemPopup, 'showPrompt').mockResolvedValue('새닉네임');
        vi.spyOn(popupManager.systemPopup, 'showConfirm').mockResolvedValue(true);
        const alertSpy = vi.spyOn(popupManager.systemPopup, 'showAlert').mockResolvedValue(true);

        const settingsPopup = popupManager.settingsPopup;
        settingsPopup.userNameDisplay.textContent = '기존이름';

        const onNameChangeSpy = vi.fn(settingsController.handleNameChange.bind(settingsController));
        settingsPopup.setCallbacks({
            onNameChange: onNameChangeSpy
        });

        const { persistenceService } = await import(
            '../../../../js/services/PersistenceService.js'
        );
        const STORAGE_KEYS = (
            await import('../../../../js/utils/StorageKeys.js')
        ).default;
        vi.spyOn(persistenceService, 'getItem').mockImplementation((key) => {
            if (key === STORAGE_KEYS.PLAYER_NAME) return '기존이름';
            return null;
        });

        // When
        await settingsPopup.openNameChangeDialog();
        expect(onNameChangeSpy).toHaveBeenCalledWith('기존이름');

        // Then
        expect(adService.showRewardedAd).toHaveBeenCalledWith('name');
        expect(authService.updateName).not.toHaveBeenCalled();
        expect(alertSpy).toHaveBeenCalledWith(
            expect.stringMatching(/광고|ad/i)
        );
        expect(settingsPopup.userNameDisplay.textContent).toBe('기존이름');
    });
});

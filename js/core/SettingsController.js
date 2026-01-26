import CONFIG from '../config/Config.js';
import GameState from '../states/GameState.js';
import { SoundKeys } from '../config/Constants.js';

/**
 * SettingsController.js
 * 설정 팝업(UI) 관련 비즈니스 로직을 처리합니다.
 */
export default class SettingsController {
    constructor(game) {
        this.game = game;
    }

    setupCallbacks() {
        if (!this.game.uiManager || !this.game.uiManager.popupManager) return;

        this.game.uiManager.popupManager.settingsPopup.setCallbacks({
            onBGMToggle: (isEnabled) => this.handleBGMToggle(isEnabled),
            onSFXToggle: (isEnabled) => this.handleSFXToggle(isEnabled),
            getLink: (type) => this.getLink(type),
            onNameChange: (currentName) => this.handleNameChange(currentName),
            onDeleteAccount: () => this.handleDeleteAccount(),
            onLanguageChange: () => this.handleLanguageChange()
        });
    }

    handleBGMToggle(isEnabled) {
        if (isEnabled) {
            if (this.game.state === GameState.START) {
                this.game.soundManager.playBGM(SoundKeys.BGM_LOBBY);
            } else if (
                this.game.state === GameState.PLAYING ||
                this.game.state === GameState.GAME_OVER
            ) {
                this.game.soundManager.playBGM('bgm', 0.05);
            }
        } else {
            this.game.soundManager.stopBGM();
        }
    }

    handleSFXToggle(isEnabled) {
        // SFX 토글 시 필요한 로직이 있다면 여기에 추가
    }

    getLink(type) {
        const lang = this.game.localization.lang;
        const platform = CONFIG.PLATFORM;

        if (type === 'terms') {
            return lang === 'ko' ? 'terms_ko.html' : 'terms_en.html';
        }

        // 개인정보처리방침
        if (platform === 'TOSS') {
            return lang === 'ko' ? 'privacy_toss_ko.html' : 'privacy_toss_en.html';
        }
        if (platform === 'GOOGLE') {
            return lang === 'ko' ? 'privacy_google_ko.html' : 'privacy_google_en.html';
        }

        return lang === 'ko' ? 'privacy_google_ko.html' : 'privacy_google_en.html';
    }

    async handleNameChange(currentName) {
        if (this.game.uiManager.popupManager) {
            const newName = await this.game.uiManager.popupManager.handleNameChangeFlow(
                currentName,
                undefined
            );
            return newName;
        }
        return null;
    }

    async handleDeleteAccount() {
        const title = this.game.localization.get('delete_account_confirm_title') || '계정 삭제';
        const lang = this.game.localization.lang;
        const url = lang === 'ko' ? 'data-deletion.html' : 'data-deletion_en.html';
        this.game.uiManager.popupManager.webViewPopup.show(url, title);
    }

    handleLanguageChange() {
        this.game.screens.start.updateTitle(this.game.localization);
        this.game.screens.start.updateButtonStatus(this.game.localization);

        // ShieldManager는 이제 Registry나 별도 주입으로 관리되기를 권장하나,
        // 현재는 Game 인스턴스를 통해 접근
        if (this.game.shieldManager) {
            this.game.shieldManager.updateUI();
        }

        this.game.updateModalLocalization();
        this.game.uiManager.popupManager.settingsPopup.loadUserInfo();
        if (this.game.screens.gameover) this.game.screens.gameover.updateLocalization();
    }
}

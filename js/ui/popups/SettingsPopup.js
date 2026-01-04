import BaseComponent from '../BaseComponent.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';
import CONFIG from '../../config/Config.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import authManager from '../../services/AuthManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { soundManager } from '../../services/SoundManager.js';
import { localization } from '../../config/Localization.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';

/**
 * 설정 팝업 클래스
 * 게임의 각종 설정을 관리하고 유저 정보를 표시합니다.
 */
export default class SettingsPopup extends BaseComponent {
    constructor(popupManager) {
        super('settings-modal');
        this.popupManager = popupManager;

        this.btnClose = this.qs('#btn-settings-close');
        this.btnToggleBGM = this.qs('#btn-toggle-bgm-settings');
        this.btnToggleSFX = this.qs('#btn-toggle-sfx-settings');
        this.btnTerms = this.qs('#btn-link-terms');
        this.btnPrivacy = this.qs('#btn-link-privacy');
        this.btnDeleteAccount = this.qs('#btn-link-delete-account');
        this.versionInfo = this.qs('.version-info');

        this.callbacks = null;
        this.authManager = authManager;
        this.onLoaded = null;

        this.userInfoSection = null;
        this.userNameDisplay = null;
        this.userIdDisplay = null;
        this.btnEditName = null;
        this.btnCopyUid = null;

        this.createUserInfoSection();
        this.createLanguageSection();

        // 초기 마운트
        this.mount();
    }

    onMount() {
        this.bindEvents();
        this.initEventListeners();
    }

    onUnmount() {
        // BaseComponent._unsubscribeAll() 이 자동으로 호출됨
    }

    initEventListeners() {
        this.addUnsubscribe(
            eventBus.on(EVENTS.USER.NAME_CHANGED, (data) => {
                if (this.userNameDisplay) {
                    this.userNameDisplay.textContent = data.name;
                }
            })
        );
    }

    createUserInfoSection() {
        if (!this.element) return;

        const title = this.element.querySelector('h2');
        if (!title) return;

        this.userInfoSection = document.createElement('div');
        this.userInfoSection.className = 'settings-section';

        this.userInfoSection.innerHTML = `
            <h3 class="settings-section-title" data-i18n="user_info_title">유저 정보</h3>
            <div class="settings-row user-info-row">
                <span data-i18n="user_name_label" class="user-info-label">이름</span>
                <span id="user-name-display">-</span>
                <button id="btn-edit-name-settings" class="btn-action-right">
                    <span data-i18n="btn_edit">수정</span>
                </button>
            </div>
            <div class="settings-row user-info-row">
                <span data-i18n="user_id_label" class="user-info-label">유저 ID</span>
                <span id="user-id-display">-</span>
                <button id="btn-copy-uid" class="btn-action-right">
                    <span data-i18n="btn_copy">복사</span>
                </button>
            </div>
        `;

        title.after(this.userInfoSection);

        this.userNameDisplay = this.qs('#user-name-display');
        this.userIdDisplay = this.qs('#user-id-display');
        this.btnEditName = this.qs('#btn-edit-name-settings');
        this.btnCopyUid = this.qs('#btn-copy-uid');

        if (this.btnEditName) {
            this.addListener(this.btnEditName, 'click', () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_NAME_EDIT_CLICK); // [Analytics]
                this.openNameChangeDialog();
            });
        }

        if (this.btnCopyUid) {
            this.addListener(this.btnCopyUid, 'click', () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_UID_COPY); // [Analytics]
                const userId = this.authManager.getUserId();
                if (userId) {
                    navigator.clipboard
                        .writeText(userId)
                        .then(() => {
                            this.popupManager.systemPopup.showAlert(
                                localization
                                    ? localization.get('msg_id_copied')
                                    : '유저 ID가 복사되었습니다.'
                            );
                        })
                        .catch((err) => {
                            console.error('Failed to copy: ', err);
                        });
                }
            });
        }
    }

    async loadUserInfo() {
        let userId = this.authManager.getUserId();

        if (!userId) {
            try {
                const user = await this.authManager.login();
                userId = user.uid;
            } catch (e) {
                console.error('[Settings] Auth resolution failed', e);
            }
        }

        if (!userId) {
            if (this.userNameDisplay) {
                this.userNameDisplay.textContent = localization
                    ? localization.get('user_not_logged_in')
                    : '로그인되지 않음';
            }
            if (this.userIdDisplay) {
                this.userIdDisplay.textContent = '-';
            }
            if (this.btnEditName) this.btnEditName.style.display = 'none';
            if (this.btnCopyUid) this.btnCopyUid.style.display = 'none';
            if (this.onLoaded) this.onLoaded(false);
            return;
        }

        if (this.userIdDisplay) {
            this.userIdDisplay.textContent = userId;
        }

        const cachedName = localStorage.getItem(STORAGE_KEYS.USER_NAME);
        let displayName = cachedName || userId;

        if (this.userNameDisplay) this.userNameDisplay.textContent = displayName;
        if (this.btnEditName) this.btnEditName.style.display = 'inline-block';
        if (this.btnCopyUid) this.btnCopyUid.style.display = 'inline-block';

        try {
            const entry = await supabaseManager.getUserEntry(userId);
            if (entry && entry.name) {
                if (this.userNameDisplay) this.userNameDisplay.textContent = entry.name;
                localStorage.setItem(STORAGE_KEYS.USER_NAME, entry.name);
            }
        } catch (e) {
            // 조용히 실패
        } finally {
            if (this.onLoaded) this.onLoaded(true);
        }
    }

    createLanguageSection() {
        if (!this.element) return;
        if (!this.userInfoSection) return;
        if (this.qs('#language-section')) return;

        const langSection = document.createElement('div');
        langSection.id = 'language-section';
        langSection.className = 'settings-section';

        langSection.innerHTML = `
            <h3 class="settings-section-title" data-i18n="language_setting">언어 설정</h3>
            <div class="settings-row">
                <button id="btn-lang-ko" class="btn-lang ${
                    localization.lang === 'ko' ? 'active' : ''
                }">한국어</button>
                <button id="btn-lang-en" class="btn-lang ${
                    localization.lang === 'en' ? 'active' : ''
                }">English</button>
            </div>
        `;

        this.userInfoSection.after(langSection);

        const btnKo = this.qs('#btn-lang-ko');
        const btnEn = this.qs('#btn-lang-en');

        if (btnKo) {
            this.addListener(btnKo, 'click', () => this.setLanguage('ko'));
        }
        if (btnEn) {
            this.addListener(btnEn, 'click', () => this.setLanguage('en'));
        }
    }

    setLanguage(lang) {
        if (localization.lang === lang) return;
        if (soundManager) soundManager.playSFX(SoundKeys.CLICK);

        AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_LANGUAGE_CHANGE, { lang }); // [Analytics]

        localization.lang = lang;
        localization.apply();
        this.updateLanguageUI();

        if (this.callbacks && this.callbacks.onLanguageChange) {
            this.callbacks.onLanguageChange();
        }
    }

    updateLanguageUI() {
        const btnKo = this.qs('#btn-lang-ko');
        const btnEn = this.qs('#btn-lang-en');

        if (btnKo && btnEn) {
            if (localization.lang === 'ko') {
                btnKo.classList.add('active');
                btnEn.classList.remove('active');
            } else {
                btnKo.classList.remove('active');
                btnEn.classList.add('active');
            }
        }
    }

    async openNameChangeDialog() {
        const userId = this.authManager.getUserId();
        const currentName = this.userNameDisplay ? this.userNameDisplay.textContent : '';

        if (!userId) {
            alert('로그인이 필요합니다.');
            return;
        }

        if (this.callbacks && this.callbacks.onNameChange) {
            const newName = await this.callbacks.onNameChange(currentName);
            if (typeof newName === 'string') {
                if (this.userNameDisplay) {
                    this.userNameDisplay.textContent = newName;
                }
            } else {
                this.loadUserInfo();
            }
        }
    }

    setCallbacks(callbacks) {
        this.callbacks = callbacks;
    }

    bindEvents() {
        const btnSettings = document.getElementById('btn-settings');
        if (btnSettings) {
            this.addListener(btnSettings, 'click', () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_BUTTON_CLICK); // [Analytics]
                this.show();
            });
        }

        if (this.btnClose) {
            this.addListener(this.btnClose, 'click', () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_CLOSE); // [Analytics]
                this.hide();
            });
        }

        if (this.btnToggleBGM) {
            this.addListener(this.btnToggleBGM, 'click', () => {
                const isEnabled = soundManager.toggleBGM();
                this.updateSoundButtons();
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_SOUND_TOGGLE, {
                    type: 'bgm',
                    enabled: isEnabled
                });
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK); // Click sound feedback

                if (this.callbacks && this.callbacks.onBGMToggle) {
                    this.callbacks.onBGMToggle(isEnabled);
                }
            });
        }

        if (this.btnToggleSFX) {
            this.addListener(this.btnToggleSFX, 'click', () => {
                const isEnabled = soundManager.toggleSFX();
                this.updateSoundButtons();
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_SOUND_TOGGLE, {
                    type: 'sfx',
                    enabled: isEnabled
                });
                if (soundManager && isEnabled) soundManager.playSFX(SoundKeys.CLICK); // Click sound feedback

                if (this.callbacks && this.callbacks.onSFXToggle) {
                    this.callbacks.onSFXToggle(isEnabled);
                }
            });
        }

        if (this.btnTerms) {
            this.addListener(this.btnTerms, 'click', () => {
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_LINK_CLICK, { type: 'terms' }); // [Analytics]
                if (this.callbacks && this.callbacks.getLink && this.popupManager) {
                    const url = this.callbacks.getLink('terms');
                    if (url) {
                        const title = localization ? localization.get('btn_terms') : '이용약관';
                        this.popupManager.webViewPopup.show(url, title);
                    }
                }
            });
        }

        if (this.btnPrivacy) {
            this.addListener(this.btnPrivacy, 'click', () => {
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_LINK_CLICK, { type: 'privacy' }); // [Analytics]
                if (this.callbacks && this.callbacks.getLink && this.popupManager) {
                    const url = this.callbacks.getLink('privacy');
                    if (url) {
                        const title = localization
                            ? localization.get('btn_privacy')
                            : '개인정보처리방침';
                        this.popupManager.webViewPopup.show(url, title);
                    }
                }
            });
        }

        if (this.btnDeleteAccount) {
            this.addListener(this.btnDeleteAccount, 'click', () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.SETTINGS_DELETE_ACCOUNT_CLICK); // [Analytics]
                if (this.callbacks && this.callbacks.onDeleteAccount) {
                    this.callbacks.onDeleteAccount();
                }
            });
        }
    }

    render() {
        if (this.versionInfo) {
            this.versionInfo.textContent = `v${CONFIG.version}`;
        }
        this.loadUserInfo();
        this.createLanguageSection();
        this.updateLanguageUI();

        if (localization) {
            localization.apply();
        }
    }

    show() {
        super.show();
        if (this.popupManager && this.element) this.popupManager.showPopup(this.element);
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element);
        }
    }

    updateSoundButtons() {
        if (this.btnToggleBGM) {
            if (soundManager.isBgmEnabled) {
                this.btnToggleBGM.classList.add('active');
            } else {
                this.btnToggleBGM.classList.remove('active');
            }
        }
        if (this.btnToggleSFX) {
            if (soundManager.isSfxEnabled) {
                this.btnToggleSFX.classList.add('active');
            } else {
                this.btnToggleSFX.classList.remove('active');
            }
        }
    }
}

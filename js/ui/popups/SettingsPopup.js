import BasePopup from './BasePopup.js';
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
export default class SettingsPopup extends BasePopup {
    constructor(popupManager) {
        super('settings-modal', popupManager);

        this.btnClose = this.qs('#btn-settings-close');
        this.btnToggleBGM = this.qs('#btn-toggle-bgm-settings');
        this.btnToggleSFX = this.qs('#btn-toggle-sfx-settings');
        this.btnTerms = this.qs('#btn-link-terms');
        this.btnPrivacy = this.qs('#btn-link-privacy');
        this.btnDeleteAccount = this.qs('#btn-link-delete-account');
        this.versionInfo = this.qs('.version-info');

        // 토스 플랫폼에서 숨길 legal links 전체
        this.legalLinks = this.qs('.settings-legal-links');

        // 구분선 요소들
        this.separators = this.element.querySelectorAll('.settings-legal-links .separator');

        this.callbacks = null;
        this.authManager = authManager;
        this.onLoaded = null;

        this.userInfoSection = null;
        this.userNameDisplay = null;
        this.userIdDisplay = null;
        this.btnEditName = null;
        this.btnCopyUid = null;

        // 계정 연동 섹션
        this.accountLinkSection = null;
        this.btnLinkGoogle = null;
        this.googleStatusDisplay = null;

        this.createUserInfoSection();
        this.createAccountLinkSection();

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
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.SETTINGS_NAME_EDIT_CLICK); // [Analytics]
                this.openNameChangeDialog();
            });
        }

        if (this.btnCopyUid) {
            this.addListener(this.btnCopyUid, 'click', () => {
                this.playClickSound();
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
                            this.logger.error('Failed to copy: ', err);
                        });
                }
            });
        }
    }

    /**
     * 계정 연동 섹션 생성 (TOSS 플랫폼 제외)
     */
    createAccountLinkSection() {
        if (!this.element || CONFIG.PLATFORM === 'TOSS') return;

        // 유저 정보 섹션 다음에 삽입
        if (!this.userInfoSection) return;

        this.accountLinkSection = document.createElement('div');
        this.accountLinkSection.className = 'settings-section';

        this.accountLinkSection.innerHTML = `
            <h3 class="settings-section-title">계정 연동</h3>
            <div class="settings-row account-link-row">
                <span class="user-info-label">Google</span>
                <span id="google-status-display">확인 중...</span>
                <button id="btn-link-google" class="btn-action-right" style="display: none;">
                    <span>연동하기</span>
                </button>
            </div>
        `;

        this.userInfoSection.after(this.accountLinkSection);

        this.googleStatusDisplay = this.qs('#google-status-display');
        this.btnLinkGoogle = this.qs('#btn-link-google');

        if (this.btnLinkGoogle) {
            this.addListener(this.btnLinkGoogle, 'click', async () => {
                this.playClickSound();
                await this.handleGoogleLinking();
            });
        }
    }

    /**
     * Google 계정 연동 처리
     */
    async handleGoogleLinking() {
        try {
            const confirmed = await this.popupManager.systemPopup.showConfirm(
                '계정을 Google에 연동하시겠습니까?\n연동 후에는 다른 기기에서도 로그인할 수 있습니다.',
                '계정 연동'
            );

            if (!confirmed) return;

            // 팝업으로 OAuth 플로우 실행
            await this.authManager.linkGoogleAccount();

            // 팝업이 닫히고 연동 완료되면 상태 업데이트
            await this.updateAccountLinkStatus();

            // 성공 메시지
            await this.popupManager.systemPopup.showAlert(
                'Google 계정 연동이 완료되었습니다!',
                '연동 성공'
            );
        } catch (error) {
            console.error('[Settings] Google linking failed:', error);
            await this.popupManager.systemPopup.showAlert(
                '계정 연동에 실패했습니다.\n' + (error.message || ''),
                '오류'
            );
        }
    }

    /**
     * 계정 연동 상태 업데이트
     */
    async updateAccountLinkStatus() {
        if (!this.googleStatusDisplay || CONFIG.PLATFORM === 'TOSS') return;

        try {
            const provider = await this.authManager.getAuthProvider();

            if (provider === 'google') {
                // Google 로그인됨
                if (this.googleStatusDisplay) {
                    this.googleStatusDisplay.textContent = '연동됨';
                    this.googleStatusDisplay.style.color = '#4caf50';
                }
                if (this.btnLinkGoogle) {
                    this.btnLinkGoogle.style.display = 'none';
                }
            } else if (provider === 'anonymous') {
                // 익명 상태
                if (this.googleStatusDisplay) {
                    this.googleStatusDisplay.textContent = '미연동';
                    this.googleStatusDisplay.style.color = '#888';
                }
                if (this.btnLinkGoogle) {
                    this.btnLinkGoogle.style.display = 'inline-block';
                }
            }
        } catch (error) {
            console.error('[Settings] Failed to get auth provider:', error);
        }
    }

    async loadUserInfo() {
        let userId = this.authManager.getUserId();

        if (!userId) {
            try {
                const user = await this.authManager.login();
                userId = user.uid;
            } catch (e) {
                this.logger.error('Auth resolution failed', e);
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
            const shortId = userId.length > 20 ? userId.substring(0, 20) + '...' : userId;
            this.userIdDisplay.textContent = shortId;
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
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.SETTINGS_BUTTON_CLICK); // [Analytics]
                this.show();
            });
        }

        if (this.btnClose) {
            this.addListener(this.btnClose, 'click', () => {
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.SETTINGS_CLOSE); // [Analytics]
                this.hide();
            });
        }

        if (this.btnToggleBGM) {
            this.addListener(this.btnToggleBGM, 'click', () => {
                const isEnabled = soundManager.toggleBGM();
                this.updateSoundButtons();
                this.playClickSound(); // Click sound feedback

                if (this.callbacks && this.callbacks.onBGMToggle) {
                    this.callbacks.onBGMToggle(isEnabled);
                }
            });
        }

        if (this.btnToggleSFX) {
            this.addListener(this.btnToggleSFX, 'click', () => {
                const isEnabled = soundManager.toggleSFX();
                this.updateSoundButtons();
                if (isEnabled) this.playClickSound(); // Click sound feedback

                if (this.callbacks && this.callbacks.onSFXToggle) {
                    this.callbacks.onSFXToggle(isEnabled);
                }
            });
        }

        // 토스 플랫폼에서는 legal-links 전체를 숨김
        const isTossPlatform = CONFIG.PLATFORM === 'TOSS';

        if (isTossPlatform && this.legalLinks) {
            this.legalLinks.style.display = 'none';
        }

        if (this.btnTerms) {
            this.addListener(this.btnTerms, 'click', () => {
                this.logAnalyticsEvent(AnalyticsEvents.SETTINGS_LINK_CLICK, { type: 'terms' }); // [Analytics]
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
                this.logAnalyticsEvent(AnalyticsEvents.SETTINGS_LINK_CLICK, { type: 'privacy' }); // [Analytics]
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
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.SETTINGS_DELETE_ACCOUNT_CLICK); // [Analytics]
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
        this.updateAccountLinkStatus(); // 계정 연동 상태 업데이트

        if (localization) {
            localization.apply();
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

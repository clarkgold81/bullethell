import BasePopup from './BasePopup.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import CONFIG from '../../config/Config.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import authService from '../../services/AuthService.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { soundService } from '../../services/SoundService.js';
import { localization } from '../../config/Localization.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import { persistenceService } from '../../services/PersistenceService.js';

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
        this.authService = authService;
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

        this.googleStatusDisplay = null;

        this.btnSendReport = null;
        this.devDebugRow = null;

        this.createUserInfoSection();
        this.createAccountLinkSection();

        // 초기 마운트
        this.mount();
    }

    onMount() {
        super.onMount();
        this.updateSoundButtons();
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
            <div id="dev-debug-row" class="settings-row user-info-row" style="display:none">
                <span class="user-info-label" style="color: #ffcc00;">Debug</span>
                <span style="flex:1"></span>
                <button id="btn-copy-logs" class="btn-action-right" style="width: auto; padding: 4px 12px;">
                    <span>Copy Logs</span>
                </button>
            </div>
        `;

        title.after(this.userInfoSection);

        this.userNameDisplay = this.qs('#user-name-display');
        this.userIdDisplay = this.qs('#user-id-display');
        this.btnEditName = this.qs('#btn-edit-name-settings');
        this.btnCopyUid = this.qs('#btn-copy-uid');
        this.btnCopyUid = this.qs('#btn-copy-uid');
        this.btnCopyLogs = this.qs('#btn-copy-logs');
        this.devDebugRow = this.qs('#dev-debug-row');

        if (this.btnEditName) {
            this.addListener(this.btnEditName, 'click', () => {
                this.playClickSound();
                this.logAnalyticsEvent(AnalyticsEvents.SETTINGS_NAME_EDIT_CLICK); // [Analytics]
                return this.openNameChangeDialog();
            });
        }

        if (this.btnCopyUid) {
            this.addListener(this.btnCopyUid, 'click', () => {
                this.playClickSound();
                const userId = this.authService.getUserId();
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

        if (this.btnCopyLogs) {
            this.addListener(this.btnCopyLogs, 'click', () => {
                this.playClickSound();
                // LogManager에서 로그 가져오기
                const logManager = this.popupManager.game.logManager;
                if (!logManager) return;

                const logs = logManager.getFormattedLogs();
                navigator.clipboard
                    .writeText(logs)
                    .then(() => {
                        this.popupManager.systemPopup.showAlert(
                            '로그가 클립보드에 복사되었습니다.'
                        );
                    })
                    .catch((err) => {
                        this.logger.error('Failed to copy logs:', err);
                        this.popupManager.systemPopup.showAlert('로그 복사 실패');
                    });
            });
        }
    }

    /**
     * 계정 연동 섹션 생성 (TOSS 플랫폼 제외)
     */
    createAccountLinkSection() {
        // [Modified] Google Login Removed - Do not render link section
        return;

        // if (!this.element || CONFIG.PLATFORM === 'TOSS') return;

        // 유저 정보 섹션 다음에 삽입
        if (!this.userInfoSection) return;

        this.accountLinkSection = document.createElement('div');
        this.accountLinkSection.className = 'settings-section';

        this.accountLinkSection.innerHTML = `
            <h3 class="settings-section-title">계정 연동</h3>
            <div class="settings-row account-link-row">
                <span class="user-info-label">Google</span>
                <span id="google-status-display" style="color: #888;">지원 안 함</span>
                <!-- Google Login Button Removed -->
            </div>
        `;

        this.userInfoSection.after(this.accountLinkSection);

        this.googleStatusDisplay = this.qs('#google-status-display');
        this.btnLinkGoogle = this.qs('#btn-link-google');

        if (this.btnLinkGoogle) {
            this.addListener(this.btnLinkGoogle, 'click', () => {
                this.playClickSound();
                return this.handleGoogleLinking();
            });
        }
    }

    /**
     * Google 계정 연동 처리
     */
    /**
     * Google 계정 연동 처리 (Removed)
     */
    async handleGoogleLinking() {
        // Feature Removed
        await this.popupManager.systemPopup.showAlert(
            'Google 계정 연동 기능이 비활성화되었습니다.',
            '알림'
        );
    }

    /**
     * 계정 연동 상태 업데이트
     */
    async updateAccountLinkStatus() {
        if (!this.googleStatusDisplay || CONFIG.PLATFORM === 'TOSS') return;

        // [Removed] Google Login Integration
        // 항상 연동되지 않은 상태로 유지하거나 아예 UI를 숨김을 권장.
        // 여기서는 기존 로직을 무력화하여 아무 동작도 하지 않게 함.
        if (this.googleStatusDisplay) {
            this.googleStatusDisplay.textContent = '-';
            this.googleStatusDisplay.style.color = '#888';
        }
        if (this.btnLinkGoogle) {
            this.btnLinkGoogle.style.display = 'none';
        }
    }

    async loadUserInfo() {
        let userId = this.authService.getUserId();

        if (!userId) {
            try {
                const user = await this.authService.login();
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

        // 서버에서 직접 조회 전, 캐시된 이름이나 저장된 이름 우선 표시
        const savedName = persistenceService.getItem(STORAGE_KEYS.PLAYER_NAME);
        const cachedProfileName = supabaseManager.profile
            ? supabaseManager.profile.player_name
            : null;
        let displayName = cachedProfileName || savedName || userId;

        if (this.userNameDisplay) this.userNameDisplay.textContent = displayName;
        if (this.btnEditName) this.btnEditName.style.display = 'inline-block';
        if (this.btnCopyUid) this.btnCopyUid.style.display = 'inline-block';

        try {
            const entry = await supabaseManager.getUserEntry(userId);
            if (entry && entry.name) {
                if (this.userNameDisplay) this.userNameDisplay.textContent = entry.name;
            }
        } catch (e) {
            // 조용히 실패
        } finally {
            if (this.onLoaded) this.onLoaded(true);

            // 테스트 유저 확인 및 Debug Row 표시
            if (this.authService.isTestUser()) {
                if (this.devDebugRow) this.devDebugRow.style.display = 'flex';
            } else {
                if (this.devDebugRow) this.devDebugRow.style.display = 'none';
            }
        }
    }

    async openNameChangeDialog() {
        const userId = this.authService.getUserId();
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
        super.bindEvents();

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
                const isEnabled = soundService.toggleBGM();
                this.updateSoundButtons();
                this.playClickSound(); // Click sound feedback

                if (this.callbacks && this.callbacks.onBGMToggle) {
                    this.callbacks.onBGMToggle(isEnabled);
                }
            });
        }

        if (this.btnToggleSFX) {
            this.addListener(this.btnToggleSFX, 'click', () => {
                const isEnabled = soundService.toggleSFX();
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
            // 버튼 내부 HTML(knob, labels)을 유지하며 active 클래스만 토글
            if (soundService.isBgmEnabled) {
                this.btnToggleBGM.classList.add('active');
            } else {
                this.btnToggleBGM.classList.remove('active');
            }
        }
        if (this.btnToggleSFX) {
            // 버튼 내부 HTML(knob, labels)을 유지하며 active 클래스만 토글
            if (soundService.isSfxEnabled) {
                this.btnToggleSFX.classList.add('active');
            } else {
                this.btnToggleSFX.classList.remove('active');
            }
        }
    }
}

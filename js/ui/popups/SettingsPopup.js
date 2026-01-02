import CONFIG from '../../config/Config.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import authManager from '../../services/AuthManager.js';
import { supabaseManager } from '../../integrations/supabase/SupabaseManager.js';
import { soundManager } from '../../services/SoundManager.js';
import { localization } from '../../config/Localization.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';

/**
 * 설정 팝업 클래스
 * 게임의 각종 설정을 관리하고 유저 정보를 표시합니다.
 */
export default class SettingsPopup {
    constructor(popupManager) {
        this.popupManager = popupManager;
        this.modal = document.getElementById('settings-modal');
        this.btnClose = document.getElementById('btn-settings-close');
        this.btnToggleSound = document.getElementById('btn-toggle-sound-settings');
        this.btnTerms = document.getElementById('btn-link-terms');
        this.btnPrivacy = document.getElementById('btn-link-privacy');
        this.btnDeleteAccount = document.getElementById('btn-link-delete-account');
        this.versionInfo = this.modal ? this.modal.querySelector('.version-info') : null;

        this.callbacks = null;
        this.callbacks = null;
        this.authManager = authManager;
        this.onLoaded = null; // 테스트용 로드 완료 콜백

        // 유저 정보 DOM 요소들 초기화
        this.userInfoSection = null;
        this.userNameDisplay = null;
        this.userIdDisplay = null;
        this.btnEditName = null;
        this.btnCopyUid = null;
        
        this._eventUnsubs = []; // 구독 해제 함수 보관

        this.createUserInfoSection();
        this.createLanguageSection();
        this.bindEvents();
        this.initEventListeners();
    }

    /**
     * 이벤트 버스 리스너 초기화
     */
    initEventListeners() {
        // 이름 변경 이벤트 구독
        this._eventUnsubs.push(
            eventBus.on(EVENTS.USER.NAME_CHANGED, (data) => {
                if (this.userNameDisplay) {
                    this.userNameDisplay.textContent = data.name;
                }
            })
        );
    }

    /**
     * 컴포넌트 파기 시 이벤트 해제
     */
    destroy() {
        this._eventUnsubs.forEach(unsub => unsub());
        this._eventUnsubs = [];
    }

    /**
     * 유저 정보 섹션을 동적으로 생성
     */
    createUserInfoSection() {
        if (!this.modal) return;

        // 설정 타이틀 다음에 유저 정보 섹션 삽입
        const title = this.modal.querySelector('h2');
        if (!title) return;

        // 유저 정보 섹션 생성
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

        // 타이틀 다음에 삽입
        title.after(this.userInfoSection);

        // DOM 요소 참조
        this.userNameDisplay = document.getElementById('user-name-display');
        this.userIdDisplay = document.getElementById('user-id-display');
        this.btnEditName = document.getElementById('btn-edit-name-settings');
        this.btnCopyUid = document.getElementById('btn-copy-uid');

        // 이름 수정 버튼 이벤트
        if (this.btnEditName) {
            this.btnEditName.addEventListener('click', () => {
                if (soundManager) soundManager.playSFX('click');
                this.openNameChangeDialog();
            });
        }

        // ID 복사 버튼 이벤트
        if (this.btnCopyUid) {
            this.btnCopyUid.addEventListener('click', () => {
                if (soundManager) soundManager.playSFX('click');
                const userId = this.authManager.getUserId();
                if (userId) {
                    navigator.clipboard.writeText(userId).then(() => {
                        this.popupManager.systemPopup.showAlert(
                            localization ? localization.get('msg_id_copied') : '유저 ID가 복사되었습니다.'
                        );
                    }).catch(err => {
                        console.error('Failed to copy: ', err);
                    });
                }
            });
        }
    }

    /**
     * 유저 정보를 불러와서 표시
     */
    async loadUserInfo() {
        let userId = this.authManager.getUserId();

        // 1. 유저 ID가 아직 없다면 로그인 시도 (이미 진행 중이면 기존 프로미스 대기)
        if (!userId) {
            try {
                this._log('User ID missing, attempting to resolve auth...');
                const user = await this.authManager.login();
                userId = user.uid;
            } catch (e) {
                this._error('Auth resolution failed', e);
            }
        }

        if (!userId) {
            // 로그인 최종 실패 시
            if (this.userNameDisplay) {
                this.userNameDisplay.textContent = localization ?
                    localization.get('user_not_logged_in') : '로그인되지 않음';
            }
            if (this.userIdDisplay) {
                this.userIdDisplay.textContent = '-';
            }
            if (this.btnEditName) this.btnEditName.style.display = 'none';
            if (this.btnCopyUid) this.btnCopyUid.style.display = 'none';
            if (this.onLoaded) this.onLoaded(false);
            return;
        }

        // 2. 유저 정보 표시
        if (this.userIdDisplay) {
            this.userIdDisplay.textContent = userId;
        }

        // 캐시 확인 및 즉시 표시
        const cachedName = localStorage.getItem(STORAGE_KEYS.USER_NAME);
        let displayName = cachedName || userId;

        if (this.userNameDisplay) this.userNameDisplay.textContent = displayName;
        if (this.btnEditName) this.btnEditName.style.display = 'inline-block';
        if (this.btnCopyUid) this.btnCopyUid.style.display = 'inline-block';

        // 3. 서버에서 최신 정보(이름) 가져와 동기화 시도 (비동기)
        try {
            const entry = await supabaseManager.getUserEntry(userId);
            if (entry && entry.name) {
                if (this.userNameDisplay) this.userNameDisplay.textContent = entry.name;
                localStorage.setItem(STORAGE_KEYS.USER_NAME, entry.name);
            }
        } catch (e) {
            // 조용히 실패 (캐시된 데이터 유지)
        } finally {
            if (this.onLoaded) this.onLoaded(true);
        }
    }

    _log(msg) {
        console.log(`[Settings] ${msg}`);
    }

    _error(msg, e) {
        console.error(`[Settings ERROR] ${msg}`, e);
    }

    /**
     * 언어 설정 섹션 동적 생성
     */
    createLanguageSection() {
        if (!this.modal) return;

        // 유저 정보 섹션 다음에 언어 설정 섹션 삽입
        if (!this.userInfoSection) return;

        // 이미 생성되었는지 확인
        if (document.getElementById('language-section')) return;

        const langSection = document.createElement('div');
        langSection.id = 'language-section';
        langSection.className = 'settings-section';

        langSection.innerHTML = `
            <h3 class="settings-section-title" data-i18n="language_setting">언어 설정</h3>
            <div class="settings-row">
                <button id="btn-lang-ko" class="btn-lang ${localization.lang === 'ko' ? 'active' : ''}">한국어</button>
                <button id="btn-lang-en" class="btn-lang ${localization.lang === 'en' ? 'active' : ''}">English</button>
            </div>
        `;

        this.userInfoSection.after(langSection);

        // 이벤트 바인딩
        const btnKo = document.getElementById('btn-lang-ko');
        const btnEn = document.getElementById('btn-lang-en');

        if (btnKo) {
            btnKo.onclick = () => this.setLanguage('ko');
        }
        if (btnEn) {
            btnEn.onclick = () => this.setLanguage('en');
        }
    }

    setLanguage(lang) {
        if (localization.lang === lang) return;

        if (soundManager) soundManager.playSFX('click');

        localization.lang = lang;
        localization.apply();

        this.updateLanguageUI();

        // 팝업 타이틀이나 다른 요소들이 localization.apply()로 갱신됨
        // StartScreen이나 MainMenu 등 게임 내 다른 UI도 갱신되어야 함
        // Localization.apply()가 전역적으로 data-i18n 속성을 가진 요소를 업데이트하므로 자동 적용됨.
        if (this.callbacks && this.callbacks.onLanguageChange) {
            this.callbacks.onLanguageChange();
        }
    }

    updateLanguageUI() {
        const btnKo = document.getElementById('btn-lang-ko');
        const btnEn = document.getElementById('btn-lang-en');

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

    /**
     * 이름 변경 다이얼로그 열기
     */
    async openNameChangeDialog() {
        const userId = this.authManager.getUserId();
        const currentName = this.userNameDisplay ? this.userNameDisplay.textContent : '';

        if (!userId) {
            alert('로그인이 필요합니다.');
            return;
        }

        // LeaderboardPopup에서 처리하도록 이벤트 전달
        // 또는 여기서 직접 처리
        if (this.callbacks && this.callbacks.onNameChange) {
            const newName = await this.callbacks.onNameChange(currentName);
            this._log(`Name change result: ${newName}`);

            // 이름 변경이 성공했다면(문자열 반환) UI 강제 업데이트
            if (typeof newName === 'string') {
                if (!this.userNameDisplay) {
                    this.userNameDisplay = document.getElementById('user-name-display');
                }
                
                if (this.userNameDisplay) {
                    this.userNameDisplay.textContent = newName;
                    this._log('UI updated with new name');
                } else {
                    this._error('userNameDisplay element not found for update');
                }
            } else {
                // 기존 방식 (캐시 리로드) - 실패했거나 취소했을 때
                this.loadUserInfo();
            }
        }
    }

    setCallbacks(callbacks) {
        this.callbacks = callbacks;
    }

    bindEvents() {
        // Trigger button (Open) - Usually 'btn-settings'
        const btnSettings = document.getElementById('btn-settings');
        if (btnSettings) {
            btnSettings.onclick = () => {
                if (soundManager) soundManager.playSFX('click');
                this.show();
            };
        }

        if (this.btnClose) {
            this.btnClose.onclick = () => {
                if (soundManager) soundManager.playSFX('click');
                this.hide();
            };
        }

        if (this.btnToggleSound) {
            this.btnToggleSound.onclick = () => {
                if (this.callbacks && this.callbacks.onSoundToggle) {
                    this.callbacks.onSoundToggle();
                }
            };
        }

        if (this.btnTerms) {
            this.btnTerms.onclick = () => {
                if (this.callbacks && this.callbacks.getLink && this.popupManager) {
                    const url = this.callbacks.getLink('terms');
                    if (url) {
                        const title = localization ? localization.get('btn_terms') : '이용약관';
                        this.popupManager.webViewPopup.show(url, title);
                    }
                }
            };
        }

        if (this.btnPrivacy) {
            this.btnPrivacy.onclick = () => {
                if (this.callbacks && this.callbacks.getLink && this.popupManager) {
                    const url = this.callbacks.getLink('privacy');
                    if (url) {
                        const title = localization ? localization.get('btn_privacy') : '개인정보처리방침';
                        this.popupManager.webViewPopup.show(url, title);
                    }
                }
            };
        }

        if (this.btnDeleteAccount) {
            this.btnDeleteAccount.onclick = () => {
                if (soundManager) soundManager.playSFX('click');
                if (this.callbacks && this.callbacks.onDeleteAccount) {
                    this.callbacks.onDeleteAccount();
                }
            };
        }
    }

    show() {
        // 버전 정보 업데이트
        if (this.versionInfo) {
            this.versionInfo.textContent = `v${CONFIG.version}`;
        }

        // 유저 정보 표시 (로컬 동기 처리)
        this.loadUserInfo();
        this.createLanguageSection(); // Ensure created
        this.updateLanguageUI();

        // Localization 적용
        if (localization) {
            localization.apply();
        }

        if (this.popupManager) this.popupManager.showPopup(this.modal);
    }

    hide() {
        if (this.popupManager) this.popupManager.hidePopup(this.modal);
    }

    updateSoundButtons() {
        const isSoundEnabled = soundManager.isSoundEnabled;
        if (this.btnToggleSound) {
            if (isSoundEnabled) {
                this.btnToggleSound.classList.add('active');
            } else {
                this.btnToggleSound.classList.remove('active');
            }
        }
    }
}

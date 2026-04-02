import BasePopup from './BasePopup.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { localization } from '../../config/Localization.js';
import { AnalyticsEvents } from '../../config/Constants.js';
import { soundService } from '../../services/SoundService.js';
import CONFIG from '../../config/Config.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import { persistenceService } from '../../services/PersistenceService.js';

export default class ConsentPopup extends BasePopup {
    constructor(popupManager) {
        super('consent-modal', popupManager);
        this.storageKey = STORAGE_KEYS.CONSENT;

        this.linkToS = 'terms_en.html';
        this.linkPrivacy = 'privacy_en.html';

        this.onComplete = null;
        this.viewLinkCallback = null;

        // 필수 동의 팝업이므로 바깥 클릭으로 닫히지 않게 설정
        this.closeOnOutsideClick = false;
    }

    getTemplate() {
        return `
            <div id="consent-modal" class="modal-overlay" style="display: none">
                <div class="modal-content consent-content">
                    <h2 data-i18n="consent_title">약관 동의</h2>
                    <p class="consent-desc" data-i18n="consent_desc">
                        게임 이용을 위해 아래 항목에 동의가 필요합니다.
                    </p>

                    <div class="consent-list">
                        <div class="consent-item">
                            <label class="checkbox-container">
                                <input type="checkbox" id="check-tos" />
                                <span class="checkmark"></span>
                                <span class="label-text" data-i18n="term_svc">(필수) 이용약관 동의</span>
                            </label>
                            <button class="btn-text-link" id="btn-view-tos" data-i18n="btn_view">[보기]</button>
                        </div>

                        <div class="consent-item">
                            <label class="checkbox-container">
                                <input type="checkbox" id="check-privacy" />
                                <span class="checkmark"></span>
                                <span class="label-text" data-i18n="term_privacy">(필수) 개인정보 처리방침 동의</span>
                            </label>
                            <button class="btn-text-link" id="btn-view-privacy" data-i18n="btn_view">[보기]</button>
                        </div>

                        <div class="consent-item">
                            <label class="checkbox-container">
                                <input type="checkbox" id="check-marketing" />
                                <span class="checkmark"></span>
                                <span class="label-text" data-i18n="term_marketing">(선택) 마케팅 정보 수신 동의</span>
                            </label>
                        </div>
                    </div>

                    <div class="modal-buttons vertical">
                        <button id="btn-consent-confirm" class="game-btn theme-cyan disabled modal-btn-lg" data-i18n="btn_agree_all">
                            동의하고 시작하기
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    onMount() {
        this.btnConfirm = this.qs('#btn-consent-confirm');
        this.chkToS = /** @type {HTMLInputElement | null} */ (this.qs('#check-tos'));
        this.chkPrivacy = /** @type {HTMLInputElement | null} */ (this.qs('#check-privacy'));
        this.chkMarketing = /** @type {HTMLInputElement | null} */ (this.qs('#check-marketing'));

        if (localization) {
            localization.apply(this.element);
        }

        this.initLinks();
        super.onMount();
    }

    initLinks() {
        if (!localization) return;
        const lang = localization.lang;
        if (lang === 'ko') {
            this.linkPrivacy = 'privacy_ko.html';
            this.linkToS = 'terms_ko.html';
        } else {
            this.linkPrivacy = 'privacy_en.html';
            this.linkToS = 'terms_en.html';
        }
    }

    hasConsented() {
        const val = persistenceService.getItem(this.storageKey);
        return val === true || val === 'true';
    }

    bindEvents() {
        if (this.chkToS) {
            this.chkToS.onchange = () => this.updateConfirmButton();
        }
        if (this.chkPrivacy) {
            this.chkPrivacy.onchange = () => this.updateConfirmButton();
        }

        const btnViewToS = this.qs('#btn-view-tos');
        if (btnViewToS) {
            this.addListener(btnViewToS, 'click', () => {
                AnalyticsService.logEvent(AnalyticsEvents.SETTINGS_LINK_CLICK, {
                    type: 'tos'
                });
                const title = localization ? localization.get('btn_terms') : '이용약관';
                if (this.viewLinkCallback) {
                    this.viewLinkCallback(this.linkToS, title);
                } else {
                    window.open(this.linkToS, '_blank');
                }
            });
        }

        const btnViewPrivacy = this.qs('#btn-view-privacy');
        if (btnViewPrivacy) {
            this.addListener(btnViewPrivacy, 'click', () => {
                AnalyticsService.logEvent(AnalyticsEvents.SETTINGS_LINK_CLICK, {
                    type: 'privacy'
                });
                const title = localization ? localization.get('btn_privacy') : '개인정보처리방침';
                if (this.viewLinkCallback) {
                    this.viewLinkCallback(this.linkPrivacy, title);
                } else {
                    window.open(this.linkPrivacy, '_blank');
                }
            });
        }

        if (this.btnConfirm) {
            this.addListener(this.btnConfirm, 'click', () => {
                if (this.canConfirm()) {
                    this.confirm();
                }
            });
        }

        const rows = this.qsa('.consent-item');
        rows.forEach((row) => {
            const checkbox = row.querySelector('input[type="checkbox"]');
            if (!checkbox) return;

            row.onclick = (e) => {
                const target = /** @type {HTMLElement} */ (e.target);
                if (target.closest('.btn-text-link')) return;
                if (
                    target.tagName.toLowerCase() === 'input' ||
                    target.closest('.checkbox-container')
                ) {
                    return;
                }

                const input = /** @type {HTMLInputElement} */ (checkbox);
                input.checked = !input.checked;
                input.dispatchEvent(new Event('change'));
            };
        });
    }

    canConfirm() {
        return !!(this.chkToS && this.chkToS.checked && this.chkPrivacy && this.chkPrivacy.checked);
    }

    updateConfirmButton() {
        if (!this.btnConfirm) return;

        if (this.canConfirm()) {
            this.btnConfirm.classList.remove('disabled');
            this.btnConfirm.style.opacity = '1';
            this.btnConfirm.style.pointerEvents = 'auto';
        } else {
            this.btnConfirm.classList.add('disabled');
            this.btnConfirm.style.opacity = '0.5';
            this.btnConfirm.style.pointerEvents = 'none';
        }
    }

    show(onComplete, viewLinkCallback = null) {
        this.onComplete = onComplete;
        this.viewLinkCallback = viewLinkCallback;

        this.logAnalyticsEvent(AnalyticsEvents.CONSENT_VIEW);
        super.show();

        if (this.element) {
            this.updateConfirmButton();
        }
    }

    confirm() {
        this.logAnalyticsEvent(AnalyticsEvents.CONSENT_AGREE);
        soundService.resumeContext(); // 사용자 제스처 시점에 사운드 컨텍스트 재개

        if (!CONFIG.testNewUserMode) {
            persistenceService.setItem(this.storageKey, 'true');

            if (this.chkMarketing) {
                persistenceService.setItem(
                    STORAGE_KEYS.CONSENT_MARKETING,
                    this.chkMarketing.checked ? 'true' : 'false'
                );
            }
        }

        this.hide(() => {
            if (this.onComplete) {
                this.onComplete();
            }
        });
    }
}

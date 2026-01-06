import BaseComponent from '../BaseComponent.js';
import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { localization } from '../../config/Localization.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

export default class ConsentPopup extends BaseComponent {
    constructor(popupManager) {
        super('consent-modal');
        this.popupManager = popupManager;
        this.storageKey = STORAGE_KEYS.CONSENT;

        this.btnConfirm = this.qs('#btn-consent-confirm');
        this.chkToS = /** @type {HTMLInputElement | null} */ (this.qs('#check-tos'));
        this.chkPrivacy = /** @type {HTMLInputElement | null} */ (this.qs('#check-privacy'));
        this.chkMarketing = /** @type {HTMLInputElement | null} */ (this.qs('#check-marketing'));

        this.linkToS = 'terms_en.html';
        this.linkPrivacy = 'privacy_en.html';

        this.onComplete = null;
        this.viewLinkCallback = null;

        this.mount();
    }

    onMount() {
        this.initLinks();
        this.bindEvents();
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
        return localStorage.getItem(this.storageKey) === 'true';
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
            btnViewToS.onclick = () => {
                const title = localization ? localization.get('btn_terms') : '이용약관';
                if (this.viewLinkCallback) {
                    this.viewLinkCallback(this.linkToS, title);
                } else {
                    window.open(this.linkToS, '_blank');
                }
            };
        }

        const btnViewPrivacy = this.qs('#btn-view-privacy');
        if (btnViewPrivacy) {
            btnViewPrivacy.onclick = () => {
                const title = localization ? localization.get('btn_privacy') : '개인정보처리방침';
                if (this.viewLinkCallback) {
                    this.viewLinkCallback(this.linkPrivacy, title);
                } else {
                    window.open(this.linkPrivacy, '_blank');
                }
            };
        }

        if (this.btnConfirm) {
            this.btnConfirm.onclick = () => {
                if (this.canConfirm()) {
                    this.confirm();
                }
            };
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

        AnalyticsManager.logConsentView();
        super.show();

        if (this.element) {
            if (this.popupManager) this.popupManager.showPopup(this.element);
            this.updateConfirmButton();
        }
    }

    confirm() {
        AnalyticsManager.logConsentAgree();
        localStorage.setItem(this.storageKey, 'true');

        if (this.chkMarketing) {
            localStorage.setItem(
                STORAGE_KEYS.CONSENT_MARKETING,
                this.chkMarketing.checked ? 'true' : 'false'
            );
        }

        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element, () => {
                if (this.onComplete) this.onComplete();
            });
        } else {
            this.hide();
            if (this.onComplete) this.onComplete();
        }
    }
}

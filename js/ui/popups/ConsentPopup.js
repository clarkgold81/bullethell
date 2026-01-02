import STORAGE_KEYS from '../../utils/StorageKeys.js';
import { localization } from '../../config/Localization.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

export default class ConsentPopup {
    constructor(popupManager) {
        this.popupManager = popupManager;
        this.storageKey = STORAGE_KEYS.CONSENT;
        this.modal = document.getElementById('consent-modal');
        this.btnConfirm = document.getElementById('btn-consent-confirm');

        this.chkToS = document.getElementById('check-tos');
        this.chkPrivacy = document.getElementById('check-privacy');
        this.chkMarketing = document.getElementById('check-marketing');

        this.linkToS = 'terms_en.html';
        this.linkPrivacy = 'privacy_en.html';

        this.onComplete = null;
        this.viewLinkCallback = null;
    }

    initLinks() {
        if (!localization) return;
        const lang = localization.lang; // 'ko' or 'en'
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

    show(onComplete, viewLinkCallback = null) {
        if (!this.modal) return;

        // Ensure links are fresh
        this.initLinks();

        if (this.popupManager) this.popupManager.showPopup(this.modal);
        this.onComplete = onComplete;
        this.viewLinkCallback = viewLinkCallback;

        this.bindEvents();
        this.updateConfirmButton();
    }

    bindEvents() {
        if (this.chkToS) {
            this.chkToS.onchange = () => this.updateConfirmButton();
        }
        if (this.chkPrivacy) {
            this.chkPrivacy.onchange = () => this.updateConfirmButton();
        }

        const btnViewToS = document.getElementById('btn-view-tos');
        if (btnViewToS) {
            btnViewToS.onclick = () => {
                const title = localization ? localization.get('btn_terms') : '이용약관';
                console.log(`[ConsentPopup] Viewing Terms: ${this.linkToS}`);
                if (this.viewLinkCallback) {
                    this.viewLinkCallback(this.linkToS, title);
                } else {
                    window.open(this.linkToS, '_blank');
                }
            };
        }

        const btnViewPrivacy = document.getElementById('btn-view-privacy');
        if (btnViewPrivacy) {
            btnViewPrivacy.onclick = () => {
                const title = localization ? localization.get('btn_privacy') : '개인정보처리방침';
                console.log(`[ConsentPopup] Viewing Privacy: ${this.linkPrivacy}`);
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

        // Make entire row clickable for better UX
        if (this.modal) {
            const rows = this.modal.querySelectorAll('.consent-item');
            rows.forEach(row => {
                const checkbox = row.querySelector('input[type="checkbox"]');
                if (!checkbox) return;

                row.onclick = (e) => {
                    const target = e.target;

                    // 1. If clicked 'View' button, do nothing (let button handler work)
                    if (target.closest('.btn-text-link')) return;

                    // 2. If clicked the label/checkbox itself, do nothing (default behavior works)
                    if (target.tagName.toLowerCase() === 'input' || target.closest('.checkbox-container')) {
                        return;
                    }

                    // 3. Otherwise (clicked on whitespace/padding), toggle checkbox manually
                    checkbox.checked = !checkbox.checked;

                    // Trigger change to update "Confirm" button state
                    checkbox.dispatchEvent(new Event('change'));
                };
            });
        }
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

    confirm() {
        AnalyticsManager.logConsentAgree();
        localStorage.setItem(this.storageKey, 'true');

        // Save Marketing Consent
        if (this.chkMarketing) {
            localStorage.setItem(STORAGE_KEYS.CONSENT_MARKETING, this.chkMarketing.checked ? 'true' : 'false');
        }

        if (this.popupManager) {
            this.popupManager.hidePopup(this.modal, () => {
                if (this.onComplete) this.onComplete();
            });
        } else {
            this.modal?.classList.add('hidden');
            if (this.onComplete) this.onComplete();
        }
    }
}

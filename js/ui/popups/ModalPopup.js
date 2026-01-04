import BaseComponent from '../BaseComponent.js';
import { soundManager } from '../../services/SoundManager.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

/**
 * 일반 확인/취소 모달 팝업
 */
export default class ModalPopup extends BaseComponent {
    constructor(popupManager) {
        super('modal-container');
        this.popupManager = popupManager;

        this.titleEl = this.qs('#modal-title');
        this.messageEl = this.qs('#modal-message');
        this.btnConfirm = this.qs('#btn-modal-confirm');
        this.btnCancel = this.qs('#btn-modal-cancel');

        this.callbacks = { onConfirm: null, onCancel: null };

        this.mount();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.btnConfirm.onclick = () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.MODAL_CONFIRM);
                if (this.callbacks.onConfirm) this.callbacks.onConfirm();
                this.hide();
            };
        }
        if (this.btnCancel) {
            this.btnCancel.onclick = () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                AnalyticsManager.logEvent(AnalyticsEvents.MODAL_CANCEL);
                if (this.callbacks.onCancel) this.callbacks.onCancel();
                this.hide();
            };
        }
    }

    /**
     * @param {Object} data
     * @param {string} data.title
     * @param {string} data.message
     * @param {Function} [data.onConfirm]
     * @param {Function} [data.onCancel]
     */
    show(data) {
        if (!data) return;
        this.callbacks.onConfirm = data.onConfirm || null;
        this.callbacks.onCancel = data.onCancel || null;

        super.show(data);

        if (this.popupManager && this.element) {
            this.popupManager.showPopup(this.element);
        }
    }

    render(data) {
        if (!data) return;
        if (this.titleEl) this.titleEl.textContent = data.title;
        if (this.messageEl) this.messageEl.textContent = data.message;
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element);
        } else {
            super.hide();
        }
    }
}

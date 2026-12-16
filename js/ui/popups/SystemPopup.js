import BasePopup from './BasePopup.js';
import { soundService } from '../../services/SoundService.js';
import { delay } from '../../utils/AsyncUtils.js';
import { SoundKeys } from '../../config/Constants.js';
import { localization } from '../../config/Localization.js';

export default class SystemPopup extends BasePopup {
    constructor(popupManager) {
        super('system-popup', popupManager);
        this.titleEl = this.qs('#sys-popup-title');
        this.msgEl = this.qs('#sys-popup-msg');
        this.inputContainer = this.qs('#sys-popup-input-container');
        this.inputEl = /** @type {HTMLInputElement | null} */ (this.qs('#sys-popup-input'));
        this.errorEl = this.qs('#sys-popup-error');

        this.btnCancel = this.qs('#btn-sys-cancel');
        this.btnConfirm = this.qs('#btn-sys-confirm');

        this.onConfirm = null;
        this.onCancel = null;
        this.validator = null;
        this.keepOpen = false;

        // 시스템 알림 팝업이므로 바깥 클릭으로 닫히지 않게 설정 (확인/취소 명시적 선택 유도)
        this.closeOnOutsideClick = false;

        this.mount();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.addListener(this.btnConfirm, 'click', () => {
                this.playClickSound();
                const inputValue = this.inputEl ? this.inputEl.value : null;

                if (this.validator && inputValue !== null) {
                    const result = this.validator(inputValue);
                    if (!result.valid) {
                        this.showError(result.msg || 'Invalid input');
                        return;
                    }
                }

                if (this.onConfirm) this.onConfirm(inputValue);

                if (!this.keepOpen) {
                    this.hide();
                }
            });
        }

        if (this.btnCancel) {
            this.addListener(this.btnCancel, 'click', () => {
                this.playClickSound();
                if (this.onCancel) this.onCancel();
                this.hide();
            });
        }
    }

    reset() {
        if (this.titleEl) this.titleEl.style.display = 'none';
        if (this.inputContainer) this.inputContainer.style.display = 'none';
        if (this.btnCancel) this.btnCancel.style.display = 'none';
        if (this.inputEl) this.inputEl.value = '';
        if (this.errorEl) {
            this.errorEl.style.display = 'none';
            this.errorEl.textContent = '';
        }
        this.onConfirm = null;
        this.onCancel = null;
        this.validator = null;
    }

    showError(msg) {
        if (this.errorEl) {
            this.errorEl.textContent = msg;
            this.errorEl.style.display = 'block';
        }
    }

    render(options = {}) {
        this.reset();
        this.keepOpen = !!options.keepOpen;

        if (this.element) {
            if (this.msgEl) this.msgEl.innerHTML = options.message || '';

            if (options.title && this.titleEl) {
                this.titleEl.textContent = options.title;
                this.titleEl.style.display = 'block';
            }

            if (options.type === 'prompt') {
                if (this.inputContainer) {
                    this.inputContainer.style.display = 'block';
                    if (this.inputEl) {
                        this.inputEl.value = options.defaultValue || '';
                        if (options.maxLength) {
                            this.inputEl.maxLength = options.maxLength;
                        } else {
                            this.inputEl.removeAttribute('maxlength');
                        }

                        (async () => {
                            await delay(100);
                            if (this.inputEl) {
                                this.inputEl.focus();
                                this.inputEl.select();
                            }
                        })();
                    }
                }
                if (this.btnCancel) {
                    this.btnCancel.style.display = options.hideCancelButton
                        ? 'none'
                        : 'inline-block';
                }
            } else if (options.type === 'confirm') {
                if (this.btnCancel) this.btnCancel.style.display = 'inline-block';
            }

            this.onConfirm = options.onConfirm || null;
            this.onCancel = options.onCancel || null;
            this.validator = options.validator || null;

            if (this.btnConfirm) {
                if (options.useAdButton) {
                    this.btnConfirm.innerHTML = `📺 ${localization.get('btn_confirm')}`;
                } else {
                    this.btnConfirm.textContent = localization.get('btn_confirm');
                }
            }
            if (this.btnCancel) {
                this.btnCancel.textContent = localization.get('btn_cancel');
            }
        }
    }

    show(options = {}) {
        super.show(options);
    }

    hide() {
        super.hide();
    }

    isActive() {
        return this.element ? !this.element.classList.contains('hidden') : false;
    }

    async showAlert(message, title = localization.get('alert_title')) {
        return new Promise((resolve) => {
            this.show({
                type: 'alert',
                title: title,
                message: message,
                onConfirm: () => resolve(),
                onCancel: () => resolve()
            });
        });
    }

    async showConfirm(message, title = localization.get('btn_confirm'), useAdButton = false) {
        return new Promise((resolve) => {
            this.show({
                type: 'confirm',
                title: title,
                message: message,
                useAdButton: useAdButton,
                onConfirm: () => resolve(true),
                onCancel: () => resolve(false)
            });
        });
    }

    async showPrompt(
        message,
        defaultValue = '',
        title = localization.get('btn_confirm'),
        validator = undefined,
        keepOpen = false,
        maxLength = undefined,
        hideCancelButton = false,
        useAdButton = false
    ) {
        return new Promise((resolve) => {
            this.show({
                type: 'prompt',
                title: title,
                message: message,
                defaultValue: defaultValue,
                validator: validator,
                keepOpen: keepOpen,
                maxLength: maxLength,
                hideCancelButton: hideCancelButton,
                useAdButton: useAdButton,
                onConfirm: (val) => resolve(val),
                onCancel: () => resolve(null)
            });
        });
    }
}

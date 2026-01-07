import BaseComponent from '../BaseComponent.js';
import { soundManager } from '../../services/SoundManager.js';
import { delay } from '../../utils/AsyncUtils.js';
import { SoundKeys } from '../../config/Constants.js';

export default class SystemPopup extends BaseComponent {
    constructor(popupManager) {
        super('system-popup');
        this.popupManager = popupManager;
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

        this.mount();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.addListener(this.btnConfirm, 'click', () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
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
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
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
                if (this.btnCancel) this.btnCancel.style.display = 'inline-block';
            } else if (options.type === 'confirm') {
                if (this.btnCancel) this.btnCancel.style.display = 'inline-block';
            }

            this.onConfirm = options.onConfirm || null;
            this.onCancel = options.onCancel || null;
            this.validator = options.validator || null;

            if (this.btnConfirm) {
                if (options.useAdButton) {
                    this.btnConfirm.innerHTML = `<img src='./assets/ui/icon_play.png' class='icon-inline' alt='▶'> 확인`;
                } else {
                    this.btnConfirm.textContent = '확인';
                }
            }
        }
    }

    show(options = {}) {
        super.show(options);
        if (this.popupManager && this.element) {
            this.popupManager.showPopup(this.element);
        }
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element);
        }
    }

    isActive() {
        return this.element ? !this.element.classList.contains('hidden') : false;
    }

    async showAlert(message, title = '알림') {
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

    async showConfirm(message, title = '확인', useAdButton = false) {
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
        title = '입력',
        validator = undefined,
        keepOpen = false,
        maxLength = undefined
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
                onConfirm: (val) => resolve(val),
                onCancel: () => resolve(null)
            });
        });
    }
}

import { soundManager } from '../../services/SoundManager.js';

export default class SystemPopup {
    constructor(popupManager) {
        this.popupManager = popupManager;
        this.modal = document.getElementById('system-popup');
        this.titleEl = document.getElementById('sys-popup-title');
        this.msgEl = document.getElementById('sys-popup-msg');
        this.inputContainer = document.getElementById('sys-popup-input-container');
        /** @type {HTMLInputElement} */
        this.inputEl = (/** @type {any} */ (document.getElementById('sys-popup-input')));
        this.errorEl = document.getElementById('sys-popup-error');
        console.log('SystemPopup: Initialized. ErrorEl:', this.errorEl); // Debug

        this.btnCancel = document.getElementById('btn-sys-cancel');
        this.btnConfirm = document.getElementById('btn-sys-confirm');

        this.onConfirm = null;
        this.onCancel = null;
        this.validator = null;

        this.bindEvents();
    }

    bindEvents() {
        if (this.btnConfirm) {
            this.btnConfirm.addEventListener('click', () => {
                if (soundManager) soundManager.playSFX('click');
                const inputValue = this.inputEl ? this.inputEl.value : null;

                // Validation Logic
                if (this.validator && inputValue !== null) {
                    const result = this.validator(inputValue);
                    if (!result.valid) {
                        this.showError(result.msg || 'Invalid input');
                        return; // Stop if invalid
                    }
                }

                if (this.onConfirm) this.onConfirm(inputValue);

                // keepOpen 플래그가 있으면 닫지 않음 (수동으로 닫아야 함)
                if (!this.keepOpen) {
                    this.hide();
                }
            });
        }

        if (this.btnCancel) {
            this.btnCancel.addEventListener('click', () => {
                if (soundManager) soundManager.playSFX('click');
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

    show(options = {}) {
        this.reset();
        this.keepOpen = !!options.keepOpen;


        if (this.modal) {
            // Set content
            if (this.msgEl) this.msgEl.innerHTML = options.message || ''; // Allow HTML for line breaks

            // Title
            if (options.title && this.titleEl) {
                this.titleEl.textContent = options.title;
                this.titleEl.style.display = 'block';
            }

            // Type specific setup
            if (options.type === 'prompt') {
                if (this.inputContainer) {
                    this.inputContainer.style.display = 'block';
                    if (this.inputEl) {
                        this.inputEl.value = options.defaultValue || '';

                        // MaxLength setting
                        if (options.maxLength) {
                            this.inputEl.maxLength = options.maxLength;
                        } else {
                            this.inputEl.removeAttribute('maxlength');
                        }

                        // Focus later
                        setTimeout(() => {
                            if (this.inputEl) {
                                this.inputEl.focus();
                                this.inputEl.select(); // 전체 선택
                            }
                        }, 100);
                    }
                }
                if (this.btnCancel) this.btnCancel.style.display = 'inline-block';
            } else if (options.type === 'confirm') {
                if (this.btnCancel) this.btnCancel.style.display = 'inline-block';
            }

            this.onConfirm = options.onConfirm || null;
            this.onCancel = options.onCancel || null;
            this.validator = options.validator || null; // Store validator

            // 버튼 텍스트/아이콘 처리
            if (this.btnConfirm) {
                if (options.useAdButton) {
                    this.btnConfirm.innerHTML = `<img src='./assets/ui/icon_play.png' class='icon-inline' alt='▶'> 확인`;
                } else {
                    this.btnConfirm.textContent = '확인';
                }
            }

            this.popupManager.showPopup(this.modal);
        }
    }

    hide() {
        if (this.modal) {
            this.popupManager.hidePopup(this.modal);
        }
    }

    isActive() {
        return this.modal ? !this.modal.classList.contains('hidden') : false;
    }

    // Convenience methods matching browser API style (but async/callback based)

    /**
     * @param {string} message 
     * @param {string} title
     * @returns Promise
     */
    async showAlert(message, title = '알림') {
        return new Promise((resolve) => {
            this.show({
                type: 'alert',
                title: title,
                message: message,
                onConfirm: () => resolve(),
                onCancel: () => resolve() // Alert closing is same as confirm
            });
        });
    }

    /**
     * @param {string} message 
     * @param {string} title
     * @param {boolean} useAdButton
     * @returns Promise<boolean>
     */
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

    /**
     * @param {string} message 
     * @param {string} defaultValue
     * @param {string} title
     * @param {Function} validator
     * @param {boolean} keepOpen
     * @param {number} maxLength
     * @returns Promise<string|null> returns value or null if cancelled
     */
    async showPrompt(message, defaultValue = '', title = '입력', validator = undefined, keepOpen = false, maxLength = undefined) {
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

import { soundManager } from '../../services/SoundManager.js';

export default class WebViewPopup {
    constructor(popupManager) {
        this.popupManager = popupManager;
        this.modal = document.getElementById('webview-modal');
        this.frame = document.getElementById('webview-frame');
        this.infoTitle = document.getElementById('webview-title');
        this.btnClose = document.getElementById('btn-webview-close');

        this.bindEvents();
    }

    bindEvents() {
        if (this.btnClose) {
            this.btnClose.onclick = () => {
                if (soundManager) soundManager.playSFX('click');
                this.hide();
            };
        }

        if (this.modal) {
            this.modal.addEventListener('click', (e) => {
                if (e.target === this.modal) {
                    this.hide();
                }
            });
        }
    }

    show(url, title) {
        console.log(`[WebViewPopup] show: ${url} (${title})`);
        if (!this.modal || !this.frame) return;

        if (this.infoTitle && title) {
            this.infoTitle.textContent = title;
        }

        this.frame.src = url;
        if (this.popupManager) this.popupManager.showPopup(this.modal);
    }

    hide() {
        if (this.modal) {
            if (this.popupManager) {
                this.popupManager.hidePopup(this.modal, () => {
                    if (this.frame) {
                        // Clear src after animation to prevent flickering while hiding
                        this.frame.src = 'about:blank';
                    }
                });
            } else {
                this.modal.classList.add('hidden');
                if (this.frame) this.frame.src = 'about:blank';
            }
        }
    }
}

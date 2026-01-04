import BaseComponent from '../BaseComponent.js';
import { soundManager } from '../../services/SoundManager.js';

export default class WebViewPopup extends BaseComponent {
    constructor(popupManager) {
        super('webview-modal');
        this.popupManager = popupManager;
        this.frame = /** @type {HTMLIFrameElement | null} */ (this.qs('#webview-frame'));
        this.infoTitle = this.qs('#webview-title');
        this.btnClose = this.qs('#btn-webview-close');

        this.mount();
    }

    bindEvents() {
        if (this.btnClose) {
            const onClose = () => {
                if (soundManager) soundManager.playSFX('click');
                this.hide();
            };
            this.btnClose.addEventListener('click', onClose);
            this.addUnsubscribe(() => this.btnClose.removeEventListener('click', onClose));
        }

        if (this.element) {
            const onBgClick = (e) => {
                if (e.target === this.element) {
                    this.hide();
                }
            };
            this.element.addEventListener('click', onBgClick);
            this.addUnsubscribe(() => this.element.removeEventListener('click', onBgClick));
        }
    }

    render(data) {
        if (!data) return;
        const { url, title } = data;

        if (this.infoTitle && title) {
            this.infoTitle.textContent = title;
        }

        if (this.frame && url) {
            this.frame.src = url;
        }
    }

    show(url, title) {
        super.show({ url, title });
        if (this.popupManager && this.element) {
            this.popupManager.showPopup(this.element);
        }
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element, () => {
                if (this.frame) {
                    this.frame.src = 'about:blank';
                }
            });
        }
    }
}

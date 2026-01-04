import BaseComponent from '../BaseComponent.js';
import { soundManager } from '../../services/SoundManager.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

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
            this.bindFastClick(this.btnClose, () => {
                if (soundManager) soundManager.playSFX(SoundKeys.CLICK);
                this.hide();
            });
        }

        if (this.element) {
            this.addListener(this.element, 'click', (e) => {
                if (e.target === this.element) {
                    this.hide();
                }
            });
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
            AnalyticsManager.logEvent(AnalyticsEvents.WEBVIEW_OPEN, { url, title });
        }
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element, () => {
                AnalyticsManager.logEvent(AnalyticsEvents.WEBVIEW_CLOSE);
                if (this.frame) {
                    this.frame.src = 'about:blank';
                }
            });
        }
    }
}

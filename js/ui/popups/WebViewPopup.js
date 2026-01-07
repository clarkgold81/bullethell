import BaseComponent from '../BaseComponent.js';
import { localization } from '../../config/Localization.js';
import { soundManager } from '../../services/SoundManager.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';
import AnalyticsManager from '../../services/AnalyticsManager.js';

export default class WebViewPopup extends BaseComponent {
    constructor(popupManager) {
        super('webview-modal');
        this.popupManager = popupManager;
    }

    getTemplate() {
        return `
            <div id="webview-modal" class="modal-overlay" style="display: none">
                <div class="modal-content webview-content">
                    <div class="webview-header">
                        <h2 id="webview-title">Terms</h2>
                        <button id="btn-webview-close" class="btn-rect-utility" data-i18n="btn_close" style="width: auto; min-width: 80px; padding: 10px">
                            닫기
                        </button>
                    </div>
                    <div class="webview-body">
                        <iframe id="webview-frame" src="about:blank" frameborder="0" style="width: 100%; height: 100%; border: none"></iframe>
                    </div>
                </div>
            </div>
        `;
    }

    onMount() {
        this.frame = /** @type {HTMLIFrameElement | null} */ (this.qs('#webview-frame'));
        this.infoTitle = this.qs('#webview-title');
        this.btnClose = this.qs('#btn-webview-close');

        if (localization) {
            localization.apply(this.element);
        }

        super.onMount();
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
        }
    }

    hide() {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element, () => {
                AnalyticsManager.logEvent(AnalyticsEvents.WEBVIEW_CLOSE);
                this.destroy(); // 리소스 완전 삭제
            });
        }
    }
}

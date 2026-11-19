import BasePopup from './BasePopup.js';
import { localization } from '../../config/Localization.js';
import { SoundKeys, AnalyticsEvents } from '../../config/Constants.js';

export default class WebViewPopup extends BasePopup {
    constructor(popupManager) {
        super('webview-modal', popupManager);
    }

    getTemplate() {
        return `
            <div id="webview-modal" class="modal-overlay" style="display: none">
                <div class="modal-content webview-content">
                    <h2 id="webview-title">Terms</h2>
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

        if (localization) {
            localization.apply(this.element);
        }

        super.onMount();
    }

    bindEvents() {
        // 닫기 버튼 제거됨 - 바깥 영역 클릭 및 뒤로가기로 닫기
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
    }

    hide() {
        super.hide(() => {
            this.logAnalyticsEvent(AnalyticsEvents.WEBVIEW_CLOSE);
            this.destroy(); // 리소스 완전 삭제
        });
    }

    destroy() {
        super.destroy();
        // popupManager의 참조를 null로 만들지 않습니다. (인스턴스 재사용을 위함)
    }
}

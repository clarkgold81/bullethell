import BaseComponent from '../BaseComponent.js';
import { localization } from '../../config/Localization.js';

/**
 * 로딩 화면 컴포넌트
 */
export default class LoadingScreen extends BaseComponent {
    constructor() {
        super('loading-screen');
        this.loadingTextDiv = this.qs('.loading-text');
        this.mount();
    }

    show() {
        if (this.loadingTextDiv && localization) {
            this.loadingTextDiv.textContent = localization.getRandom('loading_messages');
        }
        super.show();
    }

    // super.hide() defines simple hiding, which is fine here.
}

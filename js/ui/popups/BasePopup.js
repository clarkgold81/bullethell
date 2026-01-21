import BaseComponent from '../BaseComponent.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import { soundManager } from '../../services/SoundManager.js';
import { SoundKeys } from '../../config/Constants.js';

/**
 * BasePopup.js
 * 모든 팝업의 공통 기반 클래스입니다.
 * PopupManager와의 연동 및 공통 애니메이션, 효과음을 관리합니다.
 */
export default class BasePopup extends BaseComponent {
    /**
     * @param {string} elementId - 대상 DOM 요소의 ID
     * @param {import('../managers/PopupManager.js').default} popupManager - 팝업 매니저 인스턴스
     */
    constructor(elementId, popupManager) {
        super(elementId);
        this.popupManager = popupManager;
    }

    /**
     * 팝업을 표시합니다.
     * @override
     * @param {any} [data] - 렌더링에 필요한 데이터
     */
    show(data) {
        // BaseComponent.show()는 create()와 mount()를 호출하고 'hidden' 클래스를 제거합니다.
        super.show(data);

        if (this.popupManager && this.element) {
            this.popupManager.showPopup(this.element);
        }
    }

    /**
     * 팝업을 숨깁니다.
     * @override
     * @param {Function} [onHidden] - 팝업이 완전히 숨겨진 후 호출될 콜백
     */
    hide(onHidden = null) {
        if (this.popupManager && this.element) {
            this.popupManager.hidePopup(this.element, () => {
                super.hide();
                if (onHidden) onHidden();
            });
        } else {
            super.hide();
            if (onHidden) onHidden();
        }
    }

    /**
     * 클릭 효과음을 재생합니다.
     */
    playClickSound() {
        if (soundManager) {
            soundManager.playSFX(SoundKeys.CLICK);
        }
    }

    /**
     * 분석 이벤트를 기록합니다.
     * @param {string} eventName
     * @param {Object} [params]
     */
    logAnalyticsEvent(eventName, params) {
        AnalyticsService.logEvent(eventName, params);
    }
}

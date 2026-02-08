import BaseComponent from '../BaseComponent.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import { soundService } from '../../services/SoundService.js';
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

        /** @type {boolean} 바깥 영역 클릭 시 닫기 여부 */
        this.closeOnOutsideClick = true;

        /** @type {boolean} 현재 팝업이 닫히는 중인지 여부 (중복 클릭 방지) */
        this._isClosing = false;
    }

    /**
     * @override
     */
    onMount() {
        super.onMount();
        this._bindOutsideClick();
    }

    /**
     * 바깥 영역(오버레이) 클릭 이벤트 바인딩
     * @private
     */
    _bindOutsideClick() {
        if (!this.element) return;

        // 팝업 오버레이 영역 클릭 감지
        this.addListener(this.element, 'click', (e) => {
            if (!this.closeOnOutsideClick || this._isClosing) return;

            // 클릭된 대상이 정확히 오버레이(this.element)이고, 하위 컨텐츠가 아닐 때만 닫음
            if (e.target === this.element) {
                this.logger.log(
                    `[BasePopup] Outside click detected on ${this.elementId}. Closing...`
                );
                this.playClickSound();
                this.hide();
            }
        });
    }

    /**
     * 팝업을 표시합니다.
     * @override
     * @param {any} [data] - 렌더링에 필요한 데이터
     */
    show(data) {
        this._isClosing = false;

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
        if (this._isClosing) return;
        this._isClosing = true;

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
        if (soundService) {
            soundService.playSFX(SoundKeys.CLICK);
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

import { Logger } from '../../utils/Logger.js';
import AnalyticsService from '../../services/AnalyticsService.js';
import { AnalyticsEvents } from '../../config/Constants.js';

/**
 * UIUtils.js
 * UI 관련 공통 유틸리티 함수 모음
 *
 * 클래스 구조로 리팩토링되었으며, 모든 로깅은 표준 Logger를 사용합니다.
 */
export class UIUtils {
    constructor() {
        this.logger = new Logger('UIUtils');
    }

    /**
     * 요소에 터치 및 마우스 즉시 반응 이벤트를 바인딩합니다.
     * @param {HTMLElement|null} element - 이벤트를 바인딩할 DOM 요소
     * @param {Function} callback - 실행할 콜백 함수 (Promise 반환 가능)
     */
    bindFastClick(element, callback) {
        if (!element) return;

        const el = /** @type {any} */ (element);

        if (el._fastClickHandler) {
            el.removeEventListener('touchstart', el._fastClickHandler, false);
            el.removeEventListener('mousedown', el._fastClickHandler);
            el.removeEventListener('click', el._fastClickHandler);
        }

        const handler = async (e) => {
            // 이미 인터랙션 중이면 무시
            if (el._isInteracting) {
                this.logger.log('Already interacting, ignoring click');
                AnalyticsService.logEvent(AnalyticsEvents.BUTTON_DOUBLE_CLICK_PREVENTED, {
                    elementId: el.id || 'unknown'
                });
                return;
            }

            if (e.type === 'touchstart') {
                try {
                    e.preventDefault();
                } catch (err) {}
            }

            // 인터랙션 시작
            el._isInteracting = true;
            el.style.pointerEvents = 'none';

            try {
                // 콜백 실행 및 결과 대기 (Promise 지원)
                const result = callback(e);
                if (result instanceof Promise) {
                    await result;
                } else {
                    // 동기 콜백인 경우 최소 데드타임(300ms) 적용
                    await new Promise((resolve) => setTimeout(resolve, 300));
                }
            } catch (err) {
                this.logger.error('Error in fast click callback:', err);
            } finally {
                // 인터랙션 종료
                el._isInteracting = false;
                el.style.pointerEvents = '';
            }
        };

        el._fastClickHandler = handler;
        el.addEventListener('touchstart', handler, { passive: false });
        el.addEventListener('mousedown', handler);
        el.addEventListener('click', handler);
    }

    /**
     * DOM 요소를 생성하고 속성을 설정합니다.
     * @param {string} tag
     * @param {object} attributes
     * @returns {HTMLElement}
     */
    createElement(tag, attributes = {}) {
        this.logger.log(`Creating element: ${tag}`, attributes);
        const element = document.createElement(tag);
        Object.entries(attributes).forEach(([key, value]) => {
            if (key === 'className') {
                element.className = value;
            } else if (key === 'innerHTML') {
                element.innerHTML = value;
            } else {
                element.setAttribute(key, value);
            }
        });
        return element;
    }
}

// 기존 객체 스타일 호환성 유지
const defaultInstance = new UIUtils();
export const uiUtils = defaultInstance; // 싱글톤 패턴처럼 사용 가능
export const bindFastClick = defaultInstance.bindFastClick.bind(defaultInstance);

export default UIUtils;

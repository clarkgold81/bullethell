import { uiUtils } from './utils/UIUtils.js';
import { eventBus } from '../core/EventEmitter.js';
import { LoggerFactory } from '../utils/LoggerFactory.js';
import AnalyticsService from '../services/AnalyticsService.js';
import { AnalyticsEvents } from '../config/Constants.js';

/**
 * BaseComponent.js
 * 모든 DOM 기반 UI 컴포넌트 및 팝업의 공통 기반 클래스입니다.
 * DOM 추상화 및 생명주기(Lifecycle) 관리를 담당합니다.
 */
export default class BaseComponent {
    /**
     * @param {string} elementId - 대상 DOM 요소의 ID
     */
    constructor(elementId) {
        this.logger = LoggerFactory.create(this.constructor.name);
        /** @type {string} */
        this.elementId = elementId;

        /** @type {HTMLElement | null} */
        this.element = document.getElementById(elementId);

        /** @type {boolean} */
        this.isMounted = false;

        /** @type {Function[]} */
        this._eventUnsubs = [];
    }

    /**
     * 자식 클래스에서 HTML 템플릿을 정의합니다. (동적 생성용)
     * @returns {string}
     */
    getTemplate() {
        return '';
    }

    /**
     * 템플릿을 기반으로 요소를 생성하고 부모 요소에 삽입합니다.
     * @param {HTMLElement | null} [parent] - 부모 요소 (기본값: #game-container 혹은 body)
     * @returns {HTMLElement | null}
     */
    create(parent = null) {
        if (this.element) return this.element;

        const template = this.getTemplate();
        if (!template) return null;

        const container = parent || document.getElementById('game-container') || document.body;
        const wrapper = document.createElement('div');
        wrapper.innerHTML = template.trim();

        const newEl = /** @type {HTMLElement} */ (wrapper.firstElementChild);
        if (!newEl) return null;

        // ID가 부여되어 있지 않다면 생성자에서 받은 ID 적용
        if (!newEl.id) {
            newEl.id = this.elementId;
        }

        container.appendChild(newEl);
        this.element = newEl;

        return this.element;
    }

    /**
     * 컴포넌트를 활성화하고 이벤트를 바인딩합니다.
     */
    mount() {
        if (this.isMounted || !this.element) return;
        this.onMount();
        this.isMounted = true;
    }

    /**
     * 컴포넌트의 자원을 해제합니다.
     */
    unmount() {
        if (!this.isMounted) return;
        this.onUnmount();
        this._unsubscribeAll();
        this.isMounted = false;
    }

    /**
     * DOM 요소를 제거하고 모든 자원을 해제합니다 (Permanent Destruction)
     */
    destroy() {
        this.unmount();
        if (this.element) {
            this.element.remove();
            this.element = null;
        }
    }

    /**
     * 생명주기: DOM 연결 및 초기화 시점에 수행할 작업
     */
    onMount() {
        this.bindEvents();
    }

    /**
     * 생명주기: 파기 시점에 수행할 작업
     */
    onUnmount() {}

    /**
     * 이벤트 바인딩 로직 (자식 클래스에서 오버라이드)
     */
    bindEvents() {}

    /**
     * 화면 갱신 로직
     * @param {any} [data] - 렌더링에 필요한 데이터
     */
    render(data) {}

    /**
     * 화면에 표시
     * @param {any} [data] - 표시 시점에 전달할 데이터
     */
    show(data) {
        // 요소가 없는 경우 동적 생성을 시도합니다.
        if (!this.element) {
            this.create();
        }

        if (this.element) {
            this.element.classList.remove('hidden');
            this.element.style.display = ''; // CSS에 정의된 원래 display가 적용되도록 리셋
            this.mount();
            this.render(data);
        }
    }

    /**
     * 화면에서 숨김
     */
    hide() {
        if (this.element) {
            this.element.classList.add('hidden');
            this.element.style.display = 'none';
        }
    }

    /**
     * 이벤트 리스너를 추가하고 컴포넌트 파기 시 자동으로 제거되도록 등록합니다.
     * @param {HTMLElement|Window|Document|null} target - 이벤트 대상
     * @param {string} type - 이벤트 타입
     * @param {Function} handler - 핸들러 함수 ( Promise 반환 가능)
     * @param {boolean|AddEventListenerOptions} [options] - 옵션
     */
    addListener(target, type, handler, options) {
        if (!target) return;

        // 클릭 또는 터치 이벤트에 대해 중복 실행 방지 래핑
        let finalHandler = handler;
        if (type === 'click' || type === 'touchstart') {
            const el = /** @type {any} */ (target);
            finalHandler = async (e) => {
                if (el._isInteracting) {
                    AnalyticsService.logEvent(AnalyticsEvents.BUTTON_DOUBLE_CLICK_PREVENTED, {
                        elementId: el.id || 'unknown'
                    });
                    return;
                }

                el._isInteracting = true;
                if (el.style) el.style.pointerEvents = 'none';

                try {
                    const result = handler(e);
                    if (result instanceof Promise) {
                        await result;
                    } else {
                        // 동기 동작의 경우에도 최소 데드타임 적용
                        await new Promise((resolve) => setTimeout(resolve, 300));
                    }
                } catch (err) {
                    this.logger.error(`Error in ${type} event handler:`, err);
                } finally {
                    el._isInteracting = false;
                    if (el.style) el.style.pointerEvents = '';
                }
            };
        }

        target.addEventListener(type, /** @type {any} */ (finalHandler), options);
        this.addUnsubscribe(() =>
            target.removeEventListener(type, /** @type {any} */ (finalHandler), options)
        );
    }

    /**
     * UIUtils.bindFastClick을 래핑하여 컴포넌트에서 간편하게 사용합니다.
     * @param {HTMLElement|string|null} selectorOrEl - 요소 또는 셀렉터
     * @param {Function} callback - 콜백 함수
     */
    bindFastClick(selectorOrEl, callback) {
        const el = typeof selectorOrEl === 'string' ? this.qs(selectorOrEl) : selectorOrEl;
        if (!el) return;

        // UIUtils가 이미 내부적으로 중복 방지를 하므로 addUnsubscribe 등록 없이 바로 호출
        // (BaseComponent 상속 구조에서 일관성을 위해 제공)
        uiUtils.bindFastClick(el, callback);
    }

    /**
     * 이벤트 버스 구독 등을 관리하기 위한 유틸리티
     * @param {Function} unsubFn - 구독 해제 함수
     */
    addUnsubscribe(unsubFn) {
        this._eventUnsubs.push(unsubFn);
    }

    _unsubscribeAll() {
        this._eventUnsubs.forEach((unsub) => {
            if (typeof unsub === 'function') unsub();
        });
        this._eventUnsubs = [];
    }

    /**
     * 이벤트 버스 구독을 간편하게 처리하고 해제를 자동 관리합니다.
     * @param {string} eventName
     * @param {Function} handler
     */
    subscribeEvent(eventName, handler) {
        this.addUnsubscribe(eventBus.on(eventName, handler));
    }

    /**
     * 쿼리 셀렉터 단축어
     * @param {string} selector
     * @returns {HTMLElement | null}
     */
    qs(selector) {
        return this.element
            ? /** @type {HTMLElement} */ (this.element.querySelector(selector))
            : null;
    }

    /**
     * 쿼리 셀렉터 올 단축어
     * @param {string} selector
     * @returns {NodeListOf<HTMLElement>}
     */
    qsa(selector) {
        return this.element
            ? /** @type {NodeListOf<HTMLElement>} */ (this.element.querySelectorAll(selector))
            : /** @type {any} */ ([]);
    }
}

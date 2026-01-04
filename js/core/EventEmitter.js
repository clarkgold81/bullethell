/**
 * EventEmitter.js
 * 중앙 집중식 이벤트 버스를 위한 발행-구독(Pub-Sub) 유틸리티 클래스
 */
export default class EventEmitter {
    constructor() {
        /** @type {Map<string, Set<Function>>} */
        this.events = new Map();
    }

    /**
     * 이벤트 구독 (Subscribe)
     * @param {string} eventName 이벤트 이름
     * @param {Function} callback 실행할 콜백 함수
     * @returns {Function} 구독 해제(Unsubscribe) 함수
     */
    on(eventName, callback) {
        if (!this.events.has(eventName)) {
            this.events.set(eventName, new Set());
        }
        this.events.get(eventName).add(callback);

        // 구독 해제를 위한 클로저 반환
        return () => this.off(eventName, callback);
    }

    /**
     * 이벤트 1회성 구독
     * @param {string} eventName
     * @param {Function} callback
     */
    once(eventName, callback) {
        const wrapper = (...args) => {
            callback(...args);
            this.off(eventName, wrapper);
        };
        return this.on(eventName, wrapper);
    }

    /**
     * 이벤트 구독 해제
     * @param {string} eventName
     * @param {Function} callback
     */
    off(eventName, callback) {
        if (!this.events.has(eventName)) return;
        const listeners = this.events.get(eventName);
        listeners.delete(callback);
        if (listeners.size === 0) {
            this.events.delete(eventName);
        }
    }

    /**
     * 이벤트 발행 (Publish/Emit)
     * @param {string} eventName 이벤트 이름
     * @param {any} data 전달할 데이터
     */
    emit(eventName, data) {
        if (!this.events.has(eventName)) return;

        // 실행 도중 구독 해제가 발생해도 안전하도록 복사본 순회
        const listeners = [...this.events.get(eventName)];
        listeners.forEach((callback) => {
            try {
                callback(data);
            } catch (error) {
                console.error(`[EventEmitter] Error in listener for "${eventName}":`, error);
            }
        });
    }

    /**
     * 리스너 존재 여부 확인
     * @param {string} eventName
     * @returns {boolean}
     */
    hasListener(eventName) {
        return this.events.has(eventName) && this.events.get(eventName).size > 0;
    }

    /**
     * 모든 리스너 제거
     */
    removeAllListeners() {
        this.events.clear();
    }
}

// 싱글톤 인스턴스 (필요 시 전역 버스로 사용)
export const eventBus = new EventEmitter();

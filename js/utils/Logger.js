/**
 * Logger.js
 * 통합 로깅 유틸리티
 *
 * 모든 클래스에서 일관된 로깅을 제공합니다.
 * 클래스명을 포함한 로그 메시지를 출력합니다.
 *
 * @example
 * const logger = new Logger('MyClass');
 * logger.log('Initialized'); // [MyClass] Initialized
 * logger.warn('Warning message'); // [MyClass] Warning message
 * logger.error('Error occurred', error); // [MyClass] Error occurred + error object
 */
export class Logger {
    /**
     * @param {string} className - 로그에 표시될 클래스명
     */
    constructor(className) {
        this.className = className;
    }

    /**
     * 일반 로그 메시지 출력
     * @param {string} msg - 로그 메시지
     * @param {...any} args - 추가 파라미터
     */
    log(msg, ...args) {
        console.log(`[${this.className}] ${msg}`, ...args);
    }

    /**
     * 경고 메시지 출력
     * @param {string} msg - 경고 메시지
     * @param {...any} args - 추가 파라미터
     */
    warn(msg, ...args) {
        console.warn(`[${this.className}] ${msg}`, ...args);
    }

    /**
     * 에러 메시지 출력
     * @param {string} msg - 에러 메시지
     * @param {...any} args - 추가 파라미터/에러 객체
     */
    error(msg, ...args) {
        console.error(`[${this.className}] ${msg}`, ...args);
    }
}

export default Logger;

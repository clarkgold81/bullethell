import { Logger } from './Logger.js';
import CONFIG from '../config/Config.js';

/**
 * LoggerFactory
 * Logger 인스턴스 생성을 캡슐화하는 팩토리 클래스입니다.
 * 팩토리 패턴을 적용하여 향후 로깅 전략 변경 시 유연성을 제공합니다.
 */
export class LoggerFactory {
    /**
     * 지정된 클래스 이름에 대한 Logger 인스턴스를 생성합니다.
     * @param {string} className - 로거를 요청하는 클래스/모듈의 이름
     * @returns {Logger} 생성된 Logger 인스턴스
     */
    static create(className) {
        // 향후 확장 포인트:
        // if (CONFIG.ENV === 'TEST') return new NullLogger();
        // if (CONFIG.PLATFORM === 'SERVER') return new ServerLogger(className);

        return new Logger(className);
    }
}

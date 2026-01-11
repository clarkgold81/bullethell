import { LoggerFactory } from '../utils/LoggerFactory.js';
import BaseSingleton from './BaseSingleton.js';

/**
 * BaseManager.js
 * 모든 Manager 클래스의 Base 클래스
 *
 * BaseSingleton을 상속받아 Singleton 기능을 제공하며,
 * 공통 메서드(reset, update, draw)와 Logger를 제공합니다.
 */
export class BaseManager extends BaseSingleton {
    /**
     * @param {string} className - Logger에 사용될 클래스명
     */
    constructor(className) {
        super();
        this.logger = LoggerFactory.create(className);
    }

    /**
     * 상태 초기화
     * 서브클래스에서 오버라이드하여 사용
     */
    reset() {
        // Override in subclass
    }

    /**
     * 프레임 업데이트
     * 서브클래스에서 오버라이드하여 사용
     * @param {number} dt - Delta time (프레임 간 경과 시간)
     */
    update(dt) {
        // Override in subclass
    }

    /**
     * 렌더링
     * 서브클래스에서 오버라이드하여 사용
     * @param {CanvasRenderingContext2D} ctx - Canvas 2D context
     */
    draw(ctx) {
        // Override in subclass
    }
}

export default BaseManager;

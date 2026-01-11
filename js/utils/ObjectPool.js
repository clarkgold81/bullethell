import { Logger } from './Logger.js';

/**
 * ObjectPool.js
 *
 * 객체 풀 (Object Pool)
 * 객체의 재사용을 위한 풀 관리 클래스입니다.
 * 모든 로깅은 표준 Logger를 사용합니다.
 */
export class ObjectPool {
    /**
     * @param {Function} createFn - 새 객체를 생성하는 함수
     * @param {Function|null} [resetFn=null] - 객체를 초기화하는 함수
     * @param {number} [initialSize=100] - 초기 풀 크기
     * @param {number} [maxSize=500] - 최대 보관 가능한 객체 수
     */
    constructor(createFn, resetFn = null, initialSize = 100, maxSize = 500) {
        this.logger = new Logger('ObjectPool');
        this.createFn = createFn;

        // resetFn이 숫자로 들어오는 경우(기존 생성자 시그니처 대응 등)를 위한 방어 로직
        if (typeof resetFn === 'number') {
            initialSize = resetFn;
            this.resetFn = null;
        } else {
            this.resetFn = resetFn;
        }

        this.pool = [];
        this.maxSize = maxSize;

        this.expand(initialSize);
    }

    /**
     * 풀을 지정된 개수만큼 확장합니다.
     * @param {number} count
     */
    expand(count) {
        if (count <= 0) return;
        this.logger.log(`Expanding pool by ${count}. Total before: ${this.pool.length}`);
        for (let i = 0; i < count; i++) {
            this.pool.push(this.createFn());
        }
    }

    /**
     * 풀에서 객체를 가져옵니다. 풀이 비어있으면 새로 생성합니다.
     * @param  {...any} args - resetFn에 전달할 인자들
     * @returns {any}
     */
    get(...args) {
        let item = this.pool.pop();
        if (!item) {
            this.logger.log('Pool empty, creating new instance.');
            item = this.createFn();
        }

        item._inPool = false;

        if (typeof this.resetFn === 'function') {
            this.resetFn(item, ...args);
        }
        return item;
    }

    /**
     * 사용이 끝난 객체를 풀로 반환합니다.
     * @param {any} item
     */
    release(item) {
        if (!item) return;

        if (item._inPool) {
            this.logger.warn('Attempted to release an item already in the pool.');
            return;
        }

        if (this.pool.length < this.maxSize) {
            item._inPool = true;
            this.pool.push(item);
        } else {
            this.logger.log('Pool reached maxSize, discarding item.');
        }
    }
}

export default ObjectPool;

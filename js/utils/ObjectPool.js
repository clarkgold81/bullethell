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
     * [Embedded Optimization] Hard Cap enforced.
     */
    expand(count) {
        // [Safety] 힙 메모리 폭주 방지
        const HARD_MAX = 5000;
        if (this.pool.length + count > HARD_MAX) {
            // console.warn('ObjectPool: Hard max reached. Refusing to expand.'); // Remove for prod speed? Keep for safety.
            count = HARD_MAX - this.pool.length;
        }
        if (count <= 0) return;

        for (let i = 0; i < count; i++) {
            this.pool.push(this.createFn());
        }
    }

    /**
     * 풀에서 객체를 가져옵니다.
     * [Embedded Optimization] Removed logging for hot path.
     */
    get(...args) {
        let item = this.pool.pop();
        if (!item) {
            // 풀이 비었으면 생성 시도 (expand 호출 대신 직접 생성)
            // 단, MaxSize를 넘으면 null을 리턴하거나 경고 후 생성
            // 여기서는 성능을 위해 그냥 생성하되, 로그 제거
            item = this.createFn();
        }

        item._inPool = false;
        if (this.resetFn) this.resetFn(item, ...args);
        return item;
    }

    /**
     * 사용이 끝난 객체를 풀로 반환합니다.
     * [Embedded Optimization] Removed logging for hot path.
     */
    release(item) {
        if (!item) return;

        // Fast check without logging
        if (item._inPool) return;

        if (this.pool.length < this.maxSize) {
            item._inPool = true;
            this.pool.push(item);
        }
        // else: discard silently to save memory
    }
}

export default ObjectPool;

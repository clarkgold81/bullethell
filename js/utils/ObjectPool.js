/**
 * 객체 풀 (Object Pool)
 * 객체의 재사용을 위한 풀 관리 클래스
 */

export default class ObjectPool {
    constructor(createFn, resetFn = null, initialSize = 100, maxSize = 500) {
        this.createFn = createFn;
        this.resetFn = resetFn;
        this.pool = [];
        this.maxSize = maxSize;
        this.expand(initialSize);
    }

    expand(count) {
        for (let i = 0; i < count; i++) {
            this.pool.push(this.createFn());
        }
    }

    get(...args) {
        let item = this.pool.pop();
        if (!item) {
            item = this.createFn();
        }

        // [Opt] 풀 상태 플래그 해제
        item._inPool = false;

        if (this.resetFn) {
            this.resetFn(item, ...args);
        }
        return item;
    }

    release(item) {
        if (!item) return;

        // [Opt] O(N) includes 대신 O(1) 플래그 체크
        if (item._inPool) {
            console.warn('[ObjectPool] Attempted to release an item already in the pool.');
            return;
        }

        // 메모리 최적화: 풀이 너무 커지면 객체를 버림
        if (this.pool.length < this.maxSize) {
            item._inPool = true;
            this.pool.push(item);
        }
    }
}

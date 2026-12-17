/**
 * 근접 회피(graze) 보너스 점수 계산기.
 * 총알을 아슬아슬하게 피할 때마다 basePoints × 연쇄 단계만큼 점수를 준다.
 * 직전 회피로부터 chainWindowMs 안에 다시 스치면 연쇄 단계가 1 오르고(최대 maxChain),
 * 그보다 늦으면 1단계부터 다시 시작한다.
 */
export default class GrazeScorer {
    /**
     * @param {{ basePoints?: number, chainWindowMs?: number, maxChain?: number }} [options]
     */
    constructor({ basePoints = 50, chainWindowMs = 1500, maxChain = 5 } = {}) {
        this.basePoints = basePoints;
        this.chainWindowMs = chainWindowMs;
        this.maxChain = maxChain;
        this.reset();
    }

    reset() {
        this.total = 0;
        this.chain = 0;
        this.lastAt = -Infinity;
    }

    /**
     * 이번 프레임에 새로 생긴 근접 회피를 반영한다.
     * @param {number} count 새 근접 회피 횟수
     * @param {number} nowMs 현재 시각(ms)
     * @returns {{ points: number, chain: number, total: number }}
     */
    register(count, nowMs) {
        let points = 0;
        for (let i = 0; i < count; i++) {
            this.chain = nowMs - this.lastAt <= this.chainWindowMs ? Math.min(this.chain + 1, this.maxChain) : 1;
            this.lastAt = nowMs;
            points += this.basePoints * this.chain;
        }
        this.total += points;
        return { points, chain: this.chain, total: this.total };
    }

    /**
     * 연쇄가 끊겼는지(창이 지났는지) 확인하고 끊겼으면 단계를 0으로 되돌린다.
     * @param {number} nowMs
     * @returns {boolean} 이번 호출로 연쇄가 끊겼으면 true
     */
    expire(nowMs) {
        if (this.chain > 0 && nowMs - this.lastAt > this.chainWindowMs) {
            this.chain = 0;
            return true;
        }
        return false;
    }
}

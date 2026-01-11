import { Logger } from './Logger.js';

/**
 * AsyncUtils.js
 * 비동기 처리를 위한 유틸리티 함수 모음
 *
 * 정적 메서드를 제공하는 클래스 구조로 리팩토링되었으며,
 * 모든 로깅은 표준 Logger를 사용합니다.
 */
export class AsyncUtils {
    static logger = new Logger('AsyncUtils');

    /**
     * 지정된 시간(ms) 동안 대기하는 Promise를 반환합니다.
     * @param {number} ms
     * @returns {Promise<void>}
     */
    static delay(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    /**
     * 프레임 기반 대기 (requestAnimationFrame)
     * @param {number} frames
     * @returns {Promise<void>}
     */
    static waitFrames(frames) {
        return new Promise((resolve) => {
            let count = 0;
            const step = () => {
                if (++count >= frames) resolve();
                else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
        });
    }

    /**
     * 비동기 함수 실행을 재시도합니다.
     * @param {Function} fn - 실행할 비동기 함수
     * @param {number} retries - 최대 재시도 횟수
     * @param {number} delayMs - 재시도 간격(ms)
     * @returns {Promise<any>}
     */
    static async retry(fn, retries = 3, delayMs = 1000) {
        let lastError;
        for (let i = 0; i < retries; i++) {
            try {
                return await fn();
            } catch (e) {
                lastError = e;
                this.logger.error(`Retry failed (${i + 1}/${retries}):`, e);
                if (i < retries - 1) {
                    await this.delay(delayMs);
                }
            }
        }
        throw lastError;
    }
}

// 기존 개별 export 스타일과의 호환성을 위해 추가 (선택 사항)
export const delay = AsyncUtils.delay;
export const waitFrames = AsyncUtils.waitFrames;

export default AsyncUtils;

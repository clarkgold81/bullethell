/**
 * AsyncUtils.js
 * 비동기 처리를 위한 유틸리티 함수 모음
 */

/**
 * 지정된 시간(ms) 동안 대기하는 Promise를 반환합니다.
 * @param {number} ms
 * @returns {Promise<void>}
 */
export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 프레임 기반 대기 (requestAnimationFrame)
 * @param {number} frames
 * @returns {Promise<void>}
 */
export const waitFrames = (frames) => {
    return new Promise((resolve) => {
        let count = 0;
        const step = () => {
            if (++count >= frames) resolve();
            else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    });
};

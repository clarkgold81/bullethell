import { LoggerFactory } from '../utils/LoggerFactory.js';

/**
 * BaseState.js
 * 모든 게임 상태의 부모 클래스입니다.
 */
export default class BaseState {
    constructor(game) {
        /** @type {import('../core/Game.js').default} */
        this.game = game;
        this.logger = LoggerFactory.create(this.constructor.name);
    }

    /** 상태 진입 시 호출 */
    onEnter(data) {}

    /** 상태 탈출 시 호출 */
    onExit() {}

    /** 매 프레임 업데이트 */
    update(dt, timeScale) {}

    /** 매 프레임 그리기 */
    draw(ctx) {}

    /** 입력 처리 */
    handleInput(event) {}
}

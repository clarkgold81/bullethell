/**
 * BaseState.js
 * 모든 게임 상태의 부모 클래스입니다.
 */
export default class BaseState {
    constructor(game) {
        this.game = game;
    }

    onEnter() {}
    onExit() {}
    update(dt, timeScale) {}
    draw(ctx) {}
}

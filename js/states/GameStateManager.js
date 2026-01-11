/**
 * GameStateManager.js
 * 게임의 상태 전환 및 현재 상태의 로직 실행을 관리합니다.
 */
import GameState from './GameState.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';
import { BaseManager } from '../core/BaseManager.js';

export default class GameStateManager extends BaseManager {
    constructor(game) {
        super('GameStateManager');
        this.game = game;
        this.states = new Map();
        this.currentState = null;
        this.currentStateKey = null;
    }

    addState(key, stateInstance) {
        this.states.set(key, stateInstance);
    }

    /**
     * 상태 변경
     * @param {string} key GameState에 정의된 키
     * @param {any} [data] 상태 진입 시 전달할 데이터
     */
    changeState(key, data) {
        if (this.currentStateKey === key) return;

        if (this.currentState) {
            this.currentState.onExit();
        }

        const nextState = this.states.get(key);
        if (nextState) {
            this.logger.log(`[State] Transition: ${this.currentStateKey} -> ${key}`);
            const prevStateKey = this.currentStateKey;

            this.currentState = nextState;
            this.currentStateKey = key;
            this.game.state = key; // 기존 state 변수와 동기화

            this.currentState.onEnter(data);

            // 상태 변경 이벤트 발행
            eventBus.emit(EVENTS.GAME.STATE_CHANGED, {
                from: prevStateKey,
                to: key,
                data: data
            });
        } else {
            this.logger.warn(`[State] State not found: ${key}`);
        }
    }

    /**
     * 입력 이벤트 처리 위임
     */
    handleInput(event) {
        if (this.currentState) {
            this.currentState.handleInput(event);
        }
    }

    update(dt, timeScale) {
        if (this.currentState) {
            this.currentState.update(dt, timeScale);
        }
    }

    draw(ctx) {
        if (this.currentState) {
            this.currentState.draw(ctx);
        }
    }
}

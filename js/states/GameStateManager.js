/**
 * GameStateManager.js
 * 게임의 상태 전환 및 현재 상태의 로직 실행을 관리합니다.
 */
import GameState from './GameState.js';
import { eventBus } from '../core/EventEmitter.js';
import { EVENTS } from '../config/Events.js';

export default class GameStateManager {
    constructor(game) {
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
     */
    changeState(key) {
        if (this.currentStateKey === key) return;

        if (this.currentState) {
            this.currentState.onExit();
        }

        const nextState = this.states.get(key);
        if (nextState) {
            console.log(`[State] Transition: ${this.currentStateKey} -> ${key}`);
            this.currentState = nextState;
            this.currentStateKey = key;
            this.game.state = key; // 기존 state 변수와 동기화
            this.currentState.onEnter();

            // 상태 변경 이벤트 발행
            eventBus.emit(EVENTS.GAME.STATE_CHANGED, {
                from: this.currentStateKey, // 이전 상태는 이미 갱신되었으므로 주의 (기능 추가 시 개선 필요)
                to: key
            });
        } else {
            console.warn(`[State] State not found: ${key}`);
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

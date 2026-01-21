import { LoggerFactory } from '../utils/LoggerFactory.js';

/**
 * Registry.js
 * 서비스 로케이터 패턴을 구현하여 모든 매니저와 서비스를 중앙 관리합니다.
 * 의존성 주입(DI)을 용이하게 하고 Game.js의 생성자 비대화를 방지합니다.
 */
export class Registry {
    constructor() {
        this._services = new Map();
        this._factories = new Map();
        this._creating = new Set(); // 순환 의존성 감지용
        this.logger = LoggerFactory.create('Registry');
    }

    /**
     * 서비스를 등록합니다.
     * @param {string} name
     * @param {any} instance
     */
    register(name, instance) {
        if (this._services.has(name)) {
            this.logger.warn(`서비스 '${name}'가 이미 등록되어 있습니다. 덮어씁니다.`);
        }
        this._services.set(name, instance);
        // 인스턴스가 직접 등록되면 팩토리는 제거함
        this._factories.delete(name);
        return instance;
    }

    /**
     * 서비스 팩토리를 등록합니다. get() 호출 시점에 서비스가 생성됩니다.
     * @param {string} name
     * @param {Function} factoryFn
     */
    registerFactory(name, factoryFn) {
        if (this._services.has(name) || this._factories.has(name)) {
            this.logger.warn(`서비스 또는 팩토리 '${name}'가 이미 등록되어 있습니다. 덮어씁니다.`);
        }
        this._factories.set(name, factoryFn);
    }

    /**
     * 서비스를 가져옵니다.
     * @param {string} name
     * @returns {any}
     */
    get(name) {
        // 1. 이미 인스턴스가 있으면 반환
        if (this._services.has(name)) {
            return this._services.get(name);
        }

        // 2. 순환 의존성 감지
        if (this._creating.has(name)) {
            const error = `순환 의존성 감지: '${name}' 서비스가 자기 자신을 참조하고 있습니다.`;
            this.logger.error(error);
            throw new Error(`[Registry] ${error}`);
        }

        // 3. 인스턴스는 없지만 팩토리가 있으면 생성
        if (this._factories.has(name)) {
            this._creating.add(name); // 생성 시작 표시

            try {
                const factory = this._factories.get(name);
                const instance = factory();
                this._services.set(name, instance);
                this._factories.delete(name); // 생성 후 팩토리 제거
                return instance;
            } catch (error) {
                this.logger.error(`서비스 '${name}' 생성 중 오류 발생:`, error);
                throw error;
            } finally {
                this._creating.delete(name); // 생성 완료 (성공/실패 무관)
            }
        }

        // 4. 둘 다 없으면 에러
        this.logger.error(`서비스 '${name}'를 찾을 수 없습니다.`);
        throw new Error(`[Registry] 서비스 '${name}'를 찾을 수 없습니다.`);
    }

    /**
     * 서비스 또는 팩토리 존재 여부를 확인합니다.
     * @param {string} name
     * @returns {boolean}
     */
    has(name) {
        return this._services.has(name) || this._factories.has(name);
    }

    /**
     * 모든 서비스를 삭제합니다 (테스트용)
     */
    clear() {
        this._services.clear();
        this._factories.clear();
        this._creating.clear();
    }
}

// 싱글톤 인스턴스 수출
export const registry = new Registry();
export default registry;

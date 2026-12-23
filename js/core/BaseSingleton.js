/**
 * BaseSingleton.js
 * Singleton 패턴을 위한 Base 클래스
 *
 * 모든 Singleton 클래스는 이 클래스를 상속받아 사용합니다.
 * 각 서브클래스는 독립적인 Singleton 인스턴스를 유지합니다.
 */
export class BaseSingleton {
    static instance = null;

    constructor() {
        const ClassName = /** @type {typeof BaseSingleton} */ (this.constructor);

        // 이미 인스턴스가 존재하면 기존 인스턴스 반환
        if (ClassName.instance) {
            return ClassName.instance;
        }

        // 새 인스턴스를 static 속성에 저장
        ClassName.instance = this;
    }
}

export default BaseSingleton;

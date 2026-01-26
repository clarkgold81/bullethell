import BaseSingleton from '../../core/BaseSingleton.js';
import { Logger } from '../../utils/Logger.js';

/**
 * SafeAreaUtil.js
 * Safe Area 관련 유틸리티
 *
 * BaseSingleton을 상속받아 싱글톤으로 관리되며,
 * 모바일 기기의 노치, 홈 바 등을 고려한 안전 영역을 계산 및 관리합니다.
 */
export class SafeAreaUtil extends BaseSingleton {
    constructor() {
        super();
        if (this.initialized) return SafeAreaUtil.instance;

        this.logger = new Logger('SafeAreaUtil');
        this.initialized = true;
        this.logger.log('SafeAreaUtil Initialized');
    }

    /**
     * 현재 기기의 Safe Area Insets 값을 반환합니다.
     * @returns {object} Safe Area Insets 객체 (top, right, bottom, left)
     */
    getInsets() {
        const div = document.createElement('div');
        div.style.position = 'fixed';
        div.style.left = '0';
        div.style.top = '0';
        div.style.width = '0';
        div.style.height = '0';
        div.style.zIndex = '-9999';
        div.style.visibility = 'hidden';

        // Fallback 및 Modern Standard
        div.style.paddingTop = 'env(safe-area-inset-top, constant(safe-area-inset-top))';
        div.style.paddingRight = 'env(safe-area-inset-right, constant(safe-area-inset-right))';
        div.style.paddingBottom = 'env(safe-area-inset-bottom, constant(safe-area-inset-bottom))';
        div.style.paddingLeft = 'env(safe-area-inset-left, constant(safe-area-inset-left))';

        document.documentElement.appendChild(div);
        const computed = getComputedStyle(div);
        const insets = {
            top: parseFloat(computed.paddingTop) || 0,
            right: parseFloat(computed.paddingRight) || 0,
            bottom: parseFloat(computed.paddingBottom) || 0,
            left: parseFloat(computed.paddingLeft) || 0
        };

        if (document.documentElement.contains(div)) {
            document.documentElement.removeChild(div);
        }

        return insets;
    }

    /**
     * Safe Area 값을 업데이트하고 로그를 기록합니다.
     */
    updateSafeArea() {
        const insets = this.getInsets();
        this.logger.log('Updating Safe Area Insets:', insets);

        // 필요 시 CSS 변수로 다시 적용하는 로직 추가 가능
        // document.documentElement.style.setProperty('--safe-top', `${insets.top}px`);

        return insets;
    }
}

// 기존 함수형 API 호환성 유지
export const getSafeAreaInsets = () => {
    const instance = new SafeAreaUtil();
    return instance.getInsets();
};

export default SafeAreaUtil;

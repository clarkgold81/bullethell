/**
 * Safe Area 관련 유틸리티
 * 모바일 기기의 노치, 홈 바 등을 고려한 안전 영역을 계산합니다.
 */

/**
 * 현재 기기의 Safe Area Insets 값을 반환합니다.
 * CSS의 env(safe-area-inset-*) 값을 JavaScript에서 읽어옵니다.
 * 
 * @returns Safe Area Insets 객체 (픽셀 단위)
 */
export function getSafeAreaInsets() {
    // Computed Style을 통해 env() 값을 읽어오려면, 해당 값을 사용하는 가상 요소를 만들거나
    // document.documentElement의 스타일을 확인해야 하는데, env()는 직접 읽기 어려울 수 있음.
    // 하지만 가장 확실한 방법은 CSS 변수로 미리 선언해두고 JS에서 읽는 것입니다.
    // 혹은 임시 요소를 만들어 padding을 env()로 설정하고 계산된 값을 읽어옵니다.

    const div = document.createElement('div');
    // Ensure the element is not affected by other styles but can still read environment variables
    div.style.position = 'fixed'; // absolute might be affected by parents
    div.style.left = '0';
    div.style.top = '0';
    div.style.width = '0';
    div.style.height = '0';
    div.style.zIndex = '-9999';
    div.style.visibility = 'hidden';

    // Fallback for older WebKit (iOS < 11.2)
    div.style.paddingTop = 'constant(safe-area-inset-top)';
    div.style.paddingRight = 'constant(safe-area-inset-right)';
    div.style.paddingBottom = 'constant(safe-area-inset-bottom)';
    div.style.paddingLeft = 'constant(safe-area-inset-left)';

    // Modern Standard
    // Setting this second overrides the first if supported
    div.style.paddingTop = 'env(safe-area-inset-top)';
    div.style.paddingRight = 'env(safe-area-inset-right)';
    div.style.paddingBottom = 'env(safe-area-inset-bottom)';
    div.style.paddingLeft = 'env(safe-area-inset-left)';

    // Appending to documentElement (html) is safer than body in some contexts
    document.documentElement.appendChild(div);

    // Force a reflow just in case (though getComputedStyle usually does this)
    void div.offsetHeight;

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

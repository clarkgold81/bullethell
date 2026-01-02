/**
 * UI 관련 공통 유틸리티 함수 모음
 */
export const UIUtils = {
    /**
     * 요소에 터치 및 마우스 즉시 반응 이벤트를 바인딩합니다.
     * 모바일에서는 touchstart (딜레이 없음), PC에서는 mousedown을 사용합니다.
     * 
     * @param {HTMLElement|null} element - 이벤트를 바인딩할 DOM 요소
     * @param {Function} callback - 실행할 콜백 함수 (Event 객체를 인자로 받음)
     */
    bindFastClick(element, callback) {
        if (!element) return;

        const handler = (e) => {
            // 중복 실행 방지 (터치 후 가상 마우스 이벤트 등)
            if (e.type === 'touchstart') {
                e.preventDefault(); // 마우스 이뮬레이션 및 딜레이 방지
            }
            callback(e);
        };

        // Passive: false는 preventDefault() 호출을 위해 필수
        element.addEventListener('touchstart', handler, { passive: false });
        element.addEventListener('mousedown', handler);
    }
};

/**
 * HapticService.js
 * 모바일 진동(Haptic Feedback)을 관리하는 클래스
 * 브라우저 정책(User Interactions)을 준수하며 안전하게 진동을 호출합니다.
 */

export class HapticService {
    static instance;

    constructor() {
        if (HapticService.instance) {
            return HapticService.instance;
        }
        HapticService.instance = this;

        this.hasInteracted = false;
        this.initInteractionListeners();
    }

    initInteractionListeners() {
        const unlock = () => {
            this.hasInteracted = true;
            // 리스너 제거
            ['touchstart', 'click', 'keydown'].forEach((evt) => {
                document.removeEventListener(evt, unlock);
            });
        };

        // 사용자 상호작용 감지
        ['touchstart', 'click', 'keydown'].forEach((evt) => {
            document.addEventListener(evt, unlock, { once: true, capture: true });
        });
    }

    /**
     * 진동 실행
     * @param {number|number[]} duration 진동 시간 (ms) 또는 패턴 배열
     */
    vibrate(duration) {
        if (!navigator.vibrate) return;

        // 사용자 인터랙션 체크 (User Activation API or Custom Flag)
        const isUserActive = navigator.userActivation
            ? navigator.userActivation.hasBeenActive
            : this.hasInteracted;

        if (isUserActive) {
            try {
                navigator.vibrate(duration);
            } catch (e) {
                // 특정 브라우저/기기 오류 무시
            }
        }
    }

    // --- 프리셋 ---

    /**
     * 가벼운 터치 피드백 (버튼 클릭 등)
     */
    light() {
        this.vibrate(10);
    }

    /**
     * 중간 충격 (실드 방어, 아이템 획득 등)
     */
    medium() {
        this.vibrate(50);
    }

    /**
     * 강한 충격 (피격, 게임 오버)
     */
    heavy() {
        this.vibrate(400);
    }
}

export const hapticService = new HapticService();
export default HapticService;

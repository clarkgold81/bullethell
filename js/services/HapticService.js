/**
 * HapticService.js
 * 모바일 진동(Haptic Feedback)을 관리하는 클래스
 * 브라우저 정책(User Interactions)을 준수하며 안전하게 진동을 호출합니다.
 */
import { Device } from '@apps-in-toss/web-framework';
import CONFIG from '../config/Config.js';

const DOM_BUTTON_SELECTOR =
    'button, [role="button"], .btn, .btn-square-item, .icon-btn, .close-btn, .consent-row, .daily-mission-trigger';

export class HapticService {
    static instance;

    constructor() {
        if (HapticService.instance) {
            return HapticService.instance;
        }
        HapticService.instance = this;

        this.hasInteracted = false;
        this.initInteractionListeners();
        this.initButtonHapticListeners();
    }

    initInteractionListeners() {
        if (typeof document === 'undefined') return;

        const events = ['pointerdown', 'touchstart', 'click', 'keydown'];
        const unlock = () => {
            this.hasInteracted = true;
            events.forEach((evt) => {
                document.removeEventListener(evt, unlock, { capture: true });
            });
        };

        // 사용자 상호작용 감지
        events.forEach((evt) => {
            document.addEventListener(evt, unlock, { once: true, capture: true });
        });
    }

    /**
     * DOM 버튼 누름 시 가벼운 햅틱 피드백을 전역으로 연결합니다.
     */
    initButtonHapticListeners() {
        if (typeof document === 'undefined') return;

        document.addEventListener(
            'pointerdown',
            (e) => {
                const target = /** @type {Element|null} */ (e.target);
                const button = target?.closest?.(DOM_BUTTON_SELECTOR);
                if (!button) return;
                if (
                    /** @type {HTMLButtonElement} */ (button).disabled ||
                    button.getAttribute('aria-disabled') === 'true'
                ) {
                    return;
                }
                this.hasInteracted = true;
                this.light();
            },
            { passive: true }
        );
    }

    /**
     * 진동 실행
     * @param {number|number[]} duration 진동 시간 (ms) 또는 패턴 배열
     * @param {'tickWeak'|'tap'|'basicMedium'|'error'} [tossType='tickWeak'] Toss 햅틱 타입
     */
    vibrate(duration, tossType = 'tickWeak') {
        if (!this.hasInteracted) return;

        if (CONFIG.PLATFORM === 'TOSS' && typeof Device?.triggerHaptic === 'function') {
            Device.triggerHaptic({ type: tossType }).catch(() => {});
            return;
        }

        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            navigator.vibrate(duration);
        }
    }

    // --- 프리셋 ---

    /**
     * 가벼운 터치 피드백 (버튼 클릭 등)
     */
    light() {
        this.vibrate(10, 'tickWeak');
    }

    /**
     * 중간 충격 (실드 방어, 아이템 획득 등)
     */
    medium() {
        this.vibrate(50, 'basicMedium');
    }

    /**
     * 강한 충격 (피격, 게임 오버)
     */
    heavy() {
        this.vibrate(400, 'error');
    }
}

export const hapticService = new HapticService();
export default HapticService;

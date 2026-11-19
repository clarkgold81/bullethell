import BaseComponent from '../BaseComponent.js';
import { localization } from '../../config/Localization.js';
import { gsap } from 'gsap';

/**
 * 로딩 화면 컴포넌트
 */
export default class LoadingScreen extends BaseComponent {
    constructor() {
        super('loading-screen');
        this.msgDiv = this.qs('.msg');
        this.dotsSpan = this.qs('.dots');
        this.animations = [];
        this.mount();
        this.startAnimations();
    }

    startAnimations() {
        // 기존 애니메이션 정리
        this.stopAnimations();

        // 말줄임표(...) 애니메이션
        if (this.dotsSpan) {
            const dotsAnim = { count: 0 };
            this.animations.push(
                gsap.to(dotsAnim, {
                    count: 3,
                    duration: 1.5,
                    repeat: -1,
                    ease: 'steps(3)',
                    onUpdate: () => {
                        const num = Math.floor(dotsAnim.count);
                        this.dotsSpan.textContent = '.'.repeat(num + 1);
                    }
                })
            );
        }
    }

    stopAnimations() {
        this.animations.forEach((anim) => anim.kill());
        this.animations = [];
    }

    show() {
        if (this.msgDiv && localization) {
            this.msgDiv.textContent = localization.getRandom('loading_messages');
        }
        this.startAnimations();
        super.show();
    }

    hide() {
        super.hide();
        this.stopAnimations();

        // 로딩 화면은 최초 1회만 사용되므로 DOM에서 완전히 제거하여 리소스 해제
        if (this.element) {
            this.unmount();
            this.element.remove();
            this.element = null;
            this.msgDiv = null;
            this.dotsSpan = null;
        }
    }
}

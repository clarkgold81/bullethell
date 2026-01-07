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

        const core = this.qs('.loader-core');
        const orbit = this.qs('.loader-orbit:not(.loader-orbit-inner)');
        const orbitInner = this.qs('.loader-orbit-inner');

        if (core) {
            this.animations.push(
                gsap.to(core, {
                    scale: 1.1,
                    opacity: 1,
                    duration: 1,
                    repeat: -1,
                    yoyo: true,
                    ease: 'power1.inOut'
                })
            );
        }

        if (orbit) {
            this.animations.push(
                gsap.to(orbit, {
                    rotation: 360,
                    duration: 1.2,
                    repeat: -1,
                    ease: 'none'
                })
            );
        }

        if (orbitInner) {
            this.animations.push(
                gsap.to(orbitInner, {
                    rotation: -360,
                    duration: 1.2,
                    repeat: -1,
                    ease: 'none'
                })
            );
        }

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

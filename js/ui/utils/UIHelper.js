import gsap from 'gsap';
import { Logger } from '../../utils/Logger.js';
import { eventBus } from '../../core/EventEmitter.js';
import { EVENTS } from '../../config/Events.js';

/**
 * UIHelper.js
 * 공통 UI 컴포넌트 유틸리티
 *
 * 정적 클래스로 유지되며, Logger를 통해 UI 동작을 로깅합니다.
 * Toast 메시지, Loading Overlay 등 재사용 가능한 UI 컴포넌트를 제공합니다.
 */
export class UIHelper {
    static currentToast = null;
    static loadingOverlay = null;
    static logger = new Logger('UIHelper');

    /**
     * Toast 메시지 표시
     * @param {string} message - 표시할 메시지
     * @param {number} duration - 표시 시간 (ms, 기본 3000ms)
     */
    static showToast(message, duration = 3000) {
        UIHelper.logger.log('Showing toast', { message, duration });

        // 기존 Toast 제거
        if (UIHelper.currentToast) {
            gsap.killTweensOf(UIHelper.currentToast);
            if (UIHelper.currentToast.parentNode) {
                UIHelper.currentToast.parentNode.removeChild(UIHelper.currentToast);
            }
            UIHelper.currentToast = null;
        }

        const toast = document.createElement('div');
        toast.className = 'ui-toast';
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed;
            bottom: 100px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(0, 0, 0, 0.85);
            color: white;
            padding: 14px 36px;
            border-radius: 30px;
            z-index: 100000;
            font-size: 14px;
            pointer-events: none;
            border: 1px solid rgba(255,255,255,0.2);
            box-shadow: 0 4px 15px rgba(0,0,0,0.5);
            font-family: sans-serif;
            text-align: center;
            min-width: 280px;
        `;

        UIHelper.currentToast = toast;
        document.body.appendChild(toast);

        // GSAP 애니메이션: fade-in
        gsap.fromTo(
            toast,
            { opacity: 0, y: 20 },
            { opacity: 1, y: 0, duration: 0.3, ease: 'power2.out' }
        );

        // duration 후 fade-out 후 제거
        gsap.delayedCall(duration / 1000, () => {
            gsap.to(toast, {
                opacity: 0,
                y: -20,
                duration: 0.3,
                ease: 'power2.in',
                onComplete: () => {
                    if (toast.parentNode) {
                        toast.parentNode.removeChild(toast);
                    }
                    if (UIHelper.currentToast === toast) {
                        UIHelper.currentToast = null;
                    }
                }
            });
        });
    }

    /**
     * Toast 메시지 즉시 숨김
     */
    static hideToast() {
        if (UIHelper.currentToast) {
            UIHelper.logger.log('Hiding toast immediately');
            gsap.killTweensOf(UIHelper.currentToast);
            if (UIHelper.currentToast.parentNode) {
                UIHelper.currentToast.parentNode.removeChild(UIHelper.currentToast);
            }
            UIHelper.currentToast = null;
        }
    }

    /**
     * Loading Overlay 표시
     */
    static showLoadingOverlay() {
        // 이미 표시 중이면 중복 생성 방지
        if (UIHelper.loadingOverlay) return;

        UIHelper.logger.log('Showing loading overlay');

        UIHelper.loadingOverlay = document.createElement('div');
        UIHelper.loadingOverlay.className = 'ui-loading-overlay';
        UIHelper.loadingOverlay.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(3, 3, 8, 0.7);
            z-index: 99998;
            display: flex;
            justify-content: center;
            align-items: center;
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
        `;

        // 게임 로딩 화면과 동일한 스피너 구조
        UIHelper.loadingOverlay.innerHTML = `
            <div class="loader-container">
                <div class="loader-core"></div>
                <div class="loader-orbit">
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                </div>
                <div class="loader-orbit loader-orbit-inner">
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                    <div class="loader-bullet"></div>
                </div>
            </div>
        `;

        document.body.appendChild(UIHelper.loadingOverlay);

        // GSAP 애니메이션 시작
        const core = UIHelper.loadingOverlay.querySelector('.loader-core');
        const orbit = UIHelper.loadingOverlay.querySelector(
            '.loader-orbit:not(.loader-orbit-inner)'
        );
        const orbitInner = UIHelper.loadingOverlay.querySelector('.loader-orbit-inner');

        if (core) {
            gsap.to(core, {
                scale: 1.1,
                opacity: 1,
                duration: 1,
                repeat: -1,
                yoyo: true,
                ease: 'power1.inOut'
            });
        }

        if (orbit) {
            gsap.to(orbit, {
                rotation: 360,
                duration: 1,
                repeat: -1,
                ease: 'none'
            });
        }

        if (orbitInner) {
            gsap.to(orbitInner, {
                rotation: -360,
                duration: 1.5,
                repeat: -1,
                ease: 'none'
            });
        }
    }

    /**
     * Loading Overlay 숨김
     */
    static hideLoadingOverlay() {
        if (UIHelper.loadingOverlay) {
            UIHelper.logger.log('Hiding loading overlay');
            // 모든 GSAP 애니메이션 중지
            gsap.killTweensOf(UIHelper.loadingOverlay.querySelectorAll('*'));

            if (UIHelper.loadingOverlay.parentNode) {
                UIHelper.loadingOverlay.parentNode.removeChild(UIHelper.loadingOverlay);
            }
            UIHelper.loadingOverlay = null;
        }
    }

    /**
     * [PWA] 신규 업데이트 배포 시 로딩 오버레이 표시
     */
    /**
     * [PWA] 신규 업데이트 배포 시 로딩 오버레이 표시
     */
    static showUpdateOverlay(title = 'Updating...', message = '새로운 버전을 불러오고 있습니다.') {
        // 기존에 혹시 남아있을지 모를 오버레이 강제 제거
        const existing = document.getElementById('pwa-update-overlay');
        if (existing) existing.remove();

        UIHelper.logger.log('Showing PWA update overlay', { title, message });

        // 최상위 컨테이너 탐색 (game-container가 있으면 그 안에, 없으면 body)
        const container = document.getElementById('game-container') || document.body;

        const overlay = document.createElement('div');
        overlay.id = 'pwa-update-overlay';

        // 투명도 100% (완전 차단) 및 최우선 순위 설정
        overlay.style.cssText = `
            position: fixed !important; 
            top: 0 !important; 
            left: 0 !important; 
            width: 100% !important; 
            height: 100% !important;
            background: #000000 !important; 
            z-index: 9999999 !important;
            display: flex !important; 
            flex-direction: column !important; 
            justify-content: center !important; 
            align-items: center !important;
            color: #00f2ff !important; 
            font-family: sans-serif !important;
            text-align: center !important;
            pointer-events: all !important;
            opacity: 1 !important;
            visibility: visible !important;
        `;

        overlay.innerHTML = `
            <div style="font-size: 32px; font-weight: bold; margin-bottom: 24px; text-shadow: 0 0 15px #00f2ff; color: #00f2ff;">${title}</div>
            <div style="font-size: 18px; color: #ffffff; line-height: 1.6; margin-bottom: 40px; max-width: 80%;">${message}</div>
            <div class="loader-container" style="transform: scale(1.5); display: flex !important;">
                <div class="loader-core" style="background: #00f2ff; width: 15px; height: 15px;"></div>
                <div class="loader-orbit" style="border-top-color: #00f2ff; border-left-color: #00f2ff; animation: ui-update-spin-v2 1s linear infinite;"></div>
            </div>
            <style>
                @keyframes ui-update-spin-v2 {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
            </style>
        `;

        container.appendChild(overlay);
    }
}

// 이벤트 리스너 등록 (AdService에서 발행하는 로딩 이벤트 수신)
eventBus.on(EVENTS.UI.SHOW_LOADING, () => {
    UIHelper.showLoadingOverlay();
});

eventBus.on(EVENTS.UI.HIDE_LOADING, () => {
    UIHelper.hideLoadingOverlay();
});

export default UIHelper;

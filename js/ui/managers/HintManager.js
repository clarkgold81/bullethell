import VersionManager from '../../config/VersionManager.js';
import CONFIG from '../../config/Config.js';
import { delay } from '../../utils/AsyncUtils.js';

/**
 * 힌트 관리 클래스
 * 시작 화면 상단의 힌트 배너 시스템을 전담 관리하는 매니저 클래스입니다.
 * 힌트가 하나씩 등장하여 잠시 멈췄다가 퇴장하는 애니메이션 사이클을 구현합니다.
 */
export default class HintManager {
    constructor(localization) {
        this.localization = localization;
        this.hintBanner = document.getElementById('hint-banner');
        this.hintTextElement = document.getElementById('hint-text');

        this.hints = ['hint_1', 'hint_2', 'hint_3', 'hint_4', 'hint_5', 'hint_6'];

        if (VersionManager.isFeatureEnabled('itemGauge')) {
            this.hints.push('hint_7');
        }

        this.hints.push('hint_8');

        this.hintIndex = 0;
        this.isCycling = false;

        // 애니메이션 종료 시 다음 힌트 실행을 위한 이벤트 바인딩
        if (this.hintTextElement) {
            this.hintTextElement.addEventListener('animationend', () => {
                this.onAnimationEnd();
            });
        }
    }

    /**
     * 힌트 순환 주기를 시작합니다.
     */
    startCycle() {
        if (this.isCycling) return;
        this.isCycling = true;

        // 즉시 보여주지 않고 설정된 간격 후 시작
        this.scheduleNextHint(CONFIG.ui.hintInterval);
    }

    async scheduleNextHint(delayTime = 5000) {
        if (!this.isCycling) return;

        await delay(delayTime);
        if (this.isCycling) this.showRandomHint();
    }

    /**
     * 랜덤 힌트를 표시하고 애니메이션을 트리거합니다.
     */
    showRandomHint() {
        if (!this.hintTextElement || !this.isCycling) return;

        // 배너 표시
        if (this.hintBanner) this.hintBanner.classList.add('visible');

        // 랜덤 인덱스 선택
        this.hintIndex = Math.floor(Math.random() * this.hints.length);

        // 현재 인덱스의 힌트 텍스트 설정
        const hintKey = this.hints[this.hintIndex];
        this.hintTextElement.textContent = this.localization.get(hintKey);

        // 애니메이션 클래스 초기화 및 재적용 (Reflow 강제)
        this.hintTextElement.classList.remove('animate-hint');
        void this.hintTextElement.offsetWidth;
        this.hintTextElement.classList.add('animate-hint');
    }

    /**
     * 애니메이션 종료 시 호출되는 콜백입니다.
     */
    onAnimationEnd() {
        // 배너 숨김
        if (this.hintBanner) this.hintBanner.classList.remove('visible');

        if (this.isCycling) {
            // 다음 힌트 스케줄링 (고정 1초)
            this.scheduleNextHint(CONFIG.ui.hintInterval);
        }
    }

    /**
     * 힌트 순환 주기를 중단합니다.
     */
    stopCycle() {
        this.isCycling = false;
        if (this.hintBanner) this.hintBanner.classList.remove('visible');
        if (this.hintTextElement) {
            this.hintTextElement.classList.remove('animate-hint');
        }
    }

    /**
     * 특정 힌트 표시 요청 시 해당 인덱스로 점프
     */
    showHint(hintKey) {
        const index = this.hints.indexOf(hintKey);
        if (index !== -1) {
            this.hintIndex = index;
            if (this.isCycling && this.hintTextElement) {
                // Manually trigger display logic
                if (this.hintBanner) this.hintBanner.classList.add('visible');
                this.hintTextElement.textContent = this.localization.get(hintKey);
                this.hintTextElement.classList.remove('animate-hint');
                void this.hintTextElement.offsetWidth;
                this.hintTextElement.classList.add('animate-hint');
            }
        }
    }

    /**
     * 특정 힌트를 강조하며 사이클을 시작합니다.
     */
    showTempHint(hintKey, duration = 3000) {
        this.showHint(hintKey);
        this.startCycle();
    }
}

import { BaseManager } from '../../core/BaseManager.js';

/**
 * 힌트 관리 클래스
 * 시작 화면 상단의 힌트 배너를 정적으로 표시합니다.
 * 로테이션/슬라이드 연출은 산만함 문제로 제거 — 기본 힌트 1개를 그대로 보여줍니다.
 */
export default class HintManager extends BaseManager {
    constructor(localization) {
        super('HintManager');
        this.localization = localization;
        this.hintBanner = document.getElementById('hint-banner');
        this.hintTextElement = document.getElementById('hint-text');
        this.isCycling = false;
    }

    /**
     * 기본 힌트를 정적으로 표시합니다.
     */
    startCycle() {
        if (this.isCycling) return;
        this.isCycling = true;
        if (this.hintTextElement && this.localization) {
            this.hintTextElement.textContent = this.localization.get('hint_initial');
        }
        if (this.hintBanner) this.hintBanner.classList.add('visible');
    }

    /**
     * 힌트 배너를 숨깁니다.
     */
    stopCycle() {
        this.isCycling = false;
        if (this.hintBanner) this.hintBanner.classList.remove('visible');
    }

    /**
     * 특정 힌트 키의 텍스트를 표시합니다.
     */
    showHint(hintKey) {
        if (!this.hintTextElement || !this.localization) return;
        this.hintTextElement.textContent = this.localization.get(hintKey);
        if (this.hintBanner) this.hintBanner.classList.add('visible');
    }

    /**
     * 특정 힌트를 강조합니다. (정적 표시 — duration 인자는 API 호환을 위해 유지)
     */
    showTempHint(hintKey) {
        this.showHint(hintKey);
    }
}

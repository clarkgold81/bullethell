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
        this.currentHintIndex = -1;
        this.cycleTimer = null;
        this.renderHint = null;
    }

    setRenderer(renderHint) {
        this.renderHint = typeof renderHint === 'function' ? renderHint : null;
        if (this.isCycling) this._renderCurrentHint();
    }

    _renderCurrentHint() {
        const key = this.currentHintIndex < 0 ? 'hint_initial' : `hint_${this.currentHintIndex + 1}`;
        const text = this.localization?.get(key) || '';
        if (this.hintTextElement) this.hintTextElement.textContent = text;
        this.renderHint?.(text);
        if (this.hintBanner) this.hintBanner.classList.add('visible');
    }

    /**
     * 기본 힌트를 정적으로 표시합니다.
     */
    startCycle() {
        if (this.isCycling) return;
        this.isCycling = true;
        this.currentHintIndex = -1;
        this._renderCurrentHint();
        this.cycleTimer = window.setInterval(() => {
            this.currentHintIndex = (this.currentHintIndex + 1) % 6;
            this._renderCurrentHint();
        }, 5000);
    }

    /**
     * 힌트 배너를 숨깁니다.
     */
    stopCycle() {
        this.isCycling = false;
        if (this.cycleTimer !== null) {
            window.clearInterval(this.cycleTimer);
            this.cycleTimer = null;
        }
        if (this.hintBanner) this.hintBanner.classList.remove('visible');
    }

    /**
     * 특정 힌트 키의 텍스트를 표시합니다.
     */
    showHint(hintKey) {
        if (!this.localization) return;
        const text = this.localization.get(hintKey);
        if (this.hintTextElement) this.hintTextElement.textContent = text;
        this.renderHint?.(text);
        if (this.hintBanner) this.hintBanner.classList.add('visible');
    }

    /**
     * 특정 힌트를 강조합니다. (정적 표시 — duration 인자는 API 호환을 위해 유지)
     */
    showTempHint(hintKey) {
        this.showHint(hintKey);
    }
}

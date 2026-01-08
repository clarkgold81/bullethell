import AnalyticsManager from '../services/AnalyticsManager.js';
import { AnalyticsEvents } from '../config/Constants.js';

/**
 * ErrorBoundary.js
 * 전역 에러 처리 및 복구 전략을 담당하는 클래스
 */
export default class ErrorBoundary {
    constructor(gameInstance) {
        /** @type {import('./Game.js').default} */
        this.game = gameInstance;

        this.errorCount = 0;
        this.lastErrorTime = 0;
        this.MAX_ERRORS_PER_MINUTE = 5;
        this.isFatal = false;

        // 중복 에러 방지 (디바운스)
        this.lastErrorMessage = '';
        this.lastMessageTime = 0;
        this.DEBOUNCE_MS = 1000;

        this.setupGlobalHandlers();
    }

    /**
     * 전역 에러 핸들러 설정
     */
    setupGlobalHandlers() {
        // 동기 에러 핸들러
        this.errorHandler = (event) => {
            event.preventDefault(); // 기본 에러 표시 방지
            this.handleError(event.error || new Error(event.message), 'RUNTIME_ERROR', {
                filename: event.filename,
                lineno: event.lineno,
                colno: event.colno
            });
        };

        // 비동기 에러 핸들러 (Promise rejection)
        this.rejectionHandler = (event) => {
            event.preventDefault();
            this.handleError(event.reason, 'UNHANDLED_REJECTION');
        };

        window.addEventListener('error', this.errorHandler);
        window.addEventListener('unhandledrejection', this.rejectionHandler);

        console.log('[ErrorBoundary] Global error handlers initialized');
    }

    /**
     * 에러 처리 메인 로직
     */
    handleError(error, type, context = {}) {
        const message = error?.message || String(error);
        const now = Date.now();

        // 동일 에러 메시지 디바운스 (1초 이내 동일 메시지 무시)
        if (message === this.lastErrorMessage && now - this.lastMessageTime < this.DEBOUNCE_MS) {
            return;
        }

        this.lastErrorMessage = message;
        this.lastMessageTime = now;

        console.error(`[ErrorBoundary] ${type}:`, error, context);
        this.lastError = error;

        // 에러 빈도 체크 (DDoS 방지)
        if (this.isErrorFlood()) {
            console.error('[ErrorBoundary] Error flood detected!');
            this.handleCriticalFailure();
            return;
        }

        // 분석 로깅
        try {
            AnalyticsManager.logEvent(AnalyticsEvents.ERROR || 'ERROR', {
                type,
                message: error?.message || String(error),
                stack: error?.stack?.substring(0, 500),
                ...context
            });
        } catch (e) {
            console.warn('[ErrorBoundary] Failed to log analytics:', e);
        }

        // 에러 유형별 복구 전략
        if (this.canRecover(error)) {
            this.recoverFromError(error, type);
        } else {
            this.showErrorDialog(error, type);
        }
    }

    /**
     * 에러 빈도가 과도한지 체크
     */
    isErrorFlood() {
        const now = Date.now();

        // 1분 경과 시 카운터 리셋
        if (now - this.lastErrorTime > 60000) {
            this.errorCount = 0;
        }

        this.errorCount++;
        this.lastErrorTime = now;

        return this.errorCount > this.MAX_ERRORS_PER_MINUTE;
    }

    /**
     * 복구 가능한 에러인지 판단
     */
    canRecover(error) {
        const errorMessage = error?.message || String(error);

        // 복구 가능한 에러 유형
        const recoverablePatterns = [
            'NetworkError',
            'TimeoutError',
            'QuotaExceededError',
            'Failed to fetch',
            'Network request failed'
        ];

        return recoverablePatterns.some((pattern) => errorMessage.includes(pattern));
    }

    /**
     * 에러에서 복구 시도
     */
    recoverFromError(error, type) {
        console.warn('[ErrorBoundary] Attempting recovery from:', type);

        // 사용자에게 알림 (간단히 콘솔 로그로 처리)
        // TODO: 향후 Toast UI 컴포넌트 추가 시 활성화
        console.log('[ErrorBoundary] 일시적인 오류가 발생했습니다. 계속 진행합니다.');
    }
    /**
     * 에러 다이얼로그 표시
     */
    showErrorDialog(error, type) {
        const errorMessage = error?.message || '알 수 없는 오류';

        console.error('[ErrorBoundary] Showing error dialog for:', type, errorMessage);

        // 팝업 매니저가 있으면 사용
        if (this.game?.uiManager?.popupManager?.systemPopup) {
            this.game.uiManager.popupManager.systemPopup.show({
                title: '오류 발생',
                message: `예상치 못한 오류가 발생했습니다.\n\n${errorMessage}\n\n앱을 다시 시작하시겠습니까?`,
                confirmText: '재시작',
                cancelText: '계속',
                onConfirm: () => {
                    console.log('[ErrorBoundary] User chose to reload');
                    window.location.reload();
                },
                onCancel: () => {
                    console.log('[ErrorBoundary] User chose to continue');
                }
            });
        } else {
            // Fallback: native confirm
            const shouldReload = confirm(
                `오류가 발생했습니다.\n\n${errorMessage}\n\n페이지를 새로고침하시겠습니까?`
            );
            if (shouldReload) {
                window.location.reload();
            }
        }
    }

    /**
     * 심각한 실패 처리 (에러가 너무 많을 때)
     */
    handleCriticalFailure() {
        console.error('[ErrorBoundary] Critical failure - forcing reload');
        this.isFatal = true;

        // 게임 인스턴스 정리
        if (this.game && typeof this.game.destroy === 'function') {
            this.game.destroy();
        }

        try {
            AnalyticsManager.logEvent(AnalyticsEvents.CRITICAL_FAILURE || 'CRITICAL_FAILURE');
        } catch (e) {
            // 무시
        }

        // 강제 리로드
        setTimeout(() => {
            window.location.reload();
        }, 1000);
    }

    /**
     * 정리
     */
    destroy() {
        if (this.errorHandler) {
            window.removeEventListener('error', this.errorHandler);
        }
        if (this.rejectionHandler) {
            window.removeEventListener('unhandledrejection', this.rejectionHandler);
        }
        this.game = null;
    }
}

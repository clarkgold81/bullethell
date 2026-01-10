import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ErrorBoundary from '../../..js/../js/ErrorBoundary.js';

describe('ErrorBoundary', () => {
    let errorBoundary;
    let mockGame;

    beforeEach(() => {
        // Mock Game
        mockGame = {
            destroy: vi.fn(),
            uiManager: {
                popupManager: {
                    systemPopup: {
                        show: vi.fn()
                    }
                }
            }
        };

        errorBoundary = new ErrorBoundary(mockGame);

        // Console mock to prevent noise
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.spyOn(window, 'alert').mockImplementation(() => {});
    });

    afterEach(() => {
        if (errorBoundary) {
            errorBoundary.destroy();
        }
        vi.restoreAllMocks();
    });

    it('?„ì—­ ?ëŸ¬ê°€ ë°œìƒ?˜ë©´ ì²˜ë¦¬?˜ì–´???œë‹¤', () => {
        const error = new Error('Test Error');
        const event = new ErrorEvent('error', { error });

        // ì´ˆê¸°??(?´ì „ ?ŒìŠ¤?¸ë‚˜ ?˜ê²½ ?ëŸ¬ ë°©ì?)
        errorBoundary.errorCount = 0;

        window.dispatchEvent(event);

        expect(errorBoundary.errorCount).toBeGreaterThanOrEqual(1);
        expect(errorBoundary.lastError).toBe(error);
    });

    it('?™ì¼???ëŸ¬ ë©”ì‹œì§€??ì§§ì? ?œê°„ ?´ì— ì¤‘ë³µ ì²˜ë¦¬?˜ì? ?Šì•„???œë‹¤ (?”ë°”?´ìŠ¤)', () => {
        const error = new Error('Repeated Error');

        errorBoundary.handleError(error);
        errorBoundary.handleError(error);
        errorBoundary.handleError(error);

        expect(errorBoundary.errorCount).toBe(1);
    });

    it('?ëŸ¬ê°€ ?¨ì‹œê°„ì— ??£¼?˜ë©´ ì¹˜ëª…???íƒœë¡?ê°„ì£¼?˜ê³  ê²Œì„???•ì??´ì•¼ ?œë‹¤', () => {
        // ?œë¡œ ?¤ë¥¸ ?ëŸ¬ ë©”ì‹œì§€ë¡???£¼ ? ë„ (?”ë°”?´ìŠ¤ ?°íšŒ)
        for (let i = 0; i < 15; i++) {
            errorBoundary.handleError(new Error(`Error ${i}`));
        }

        expect(errorBoundary.isFatal).toBe(true);
        expect(mockGame.destroy).toHaveBeenCalled();
    });

    it('unhandledrejection ?´ë²¤?¸ë„ ìº¡ì²˜?´ì•¼ ?œë‹¤', () => {
        const reason = 'Promise Rejected';
        const event = new PromiseRejectionEvent('unhandledrejection', {
            promise: Promise.resolve(),
            reason
        });

        window.dispatchEvent(event);

        expect(errorBoundary.errorCount).toBe(1);
        // Error ê°ì²´ê°€ ?„ë‹Œ ê²½ìš° ë¬¸ì?´ë¡œ ë³€?˜ë˜???€?¥ë¨
        expect(errorBoundary.lastError).toContain(reason);
    });
});

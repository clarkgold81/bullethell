import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ErrorBoundary from '@/core/ErrorBoundary.js';

vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    },
    default: vi.fn().mockImplementation(() => ({
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    }))
}));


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

    it('??�� ??���� �߻�??�� ó��??��????��', () => {
        const error = new Error('Test Error');
        const event = new ErrorEvent('error', { error });

        // �ʱ�??(??�� ??��??�� ??�� ??�� ��??)
        errorBoundary.errorCount = 0;

        window.dispatchEvent(event);

        expect(errorBoundary.errorCount).toBeGreaterThanOrEqual(1);
        expect(errorBoundary.lastError).toBe(error);
    });

    it('??��????�� �޽���??ª?? ??�� ??�� �ߺ� ó��???? ??��????�� (??��??��)', () => {
        const error = new Error('Repeated Error');

        errorBoundary.handleError(error);
        errorBoundary.handleError(error);
        errorBoundary.handleError(error);

        expect(errorBoundary.errorCount).toBe(1);
    });

    it('??���� ??�ð��� ??????�� ġ��????��??����??�� ����????????�� ??��', () => {
        // ??�� ??�� ??�� �޽���?????? ??�� (??��??�� ??ȸ)
        for (let i = 0; i < 15; i++) {
            errorBoundary.handleError(new Error(`Error ${i}`));
        }

        expect(errorBoundary.isFatal).toBe(true);
        expect(mockGame.destroy).toHaveBeenCalled();
    });

    it('unhandledrejection ??��??�� ĸó??�� ??��', () => {
        const reason = 'Promise Rejected';
        const event = new PromiseRejectionEvent('unhandledrejection', {
            promise: Promise.resolve(),
            reason
        });

        window.dispatchEvent(event);

        expect(errorBoundary.errorCount).toBe(1);
        // Error ��ü�� ??�� ��� ����??�� ��??��??????��
        expect(errorBoundary.lastError).toContain(reason);
    });
});



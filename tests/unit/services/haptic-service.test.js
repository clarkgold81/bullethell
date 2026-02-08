import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HapticService } from '@/services/HapticService.js';

describe('Services/HapticService', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        HapticService.instance = null;

        // navigator.vibrate Mock - stubGlobal 사용
        vi.stubGlobal('navigator', {
            vibrate: vi.fn().mockReturnValue(true),
            userActivation: { hasBeenActive: false }
        });

        // document Mock
        vi.stubGlobal('document', {
            addEventListener: vi.fn(),
            removeEventListener: vi.fn()
        });
    });

    it('vibrate()는 상호작용이 없을 때 실행되지 않아야 한다', () => {
        const service = new HapticService();
        service.vibrate(100);
        expect(navigator.vibrate).not.toHaveBeenCalled();
    });

    it('hasInteracted가 true일 때 vibrate()가 실행되어야 한다', () => {
        const service = new HapticService();
        service.hasInteracted = true;
        service.vibrate(200);
        expect(navigator.vibrate).toHaveBeenCalledWith(200);
    });

    it('light() 프리셋이 10ms 진동을 호출해야 한다', () => {
        const service = new HapticService();
        service.hasInteracted = true;
        service.light();
        expect(navigator.vibrate).toHaveBeenCalledWith(10);
    });
});

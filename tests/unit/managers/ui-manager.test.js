import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 1. Mock Dependencies (BEFORE importing UIManager)
vi.mock('@/ui/components/HUD.js', () => ({
    default: class {
        constructor() {
            this.applySafeArea = vi.fn();
            this.render = vi.fn();
            this.setActive = vi.fn();
            this.destroy = vi.fn();
        }
    }
}));
vi.mock('@/ui/components/LoadingScreen.js', () => ({
    default: class {
        constructor() {
            this.show = vi.fn();
            this.hide = vi.fn();
            this.destroy = vi.fn();
        }
    }
}));
vi.mock('@/ui/components/StartMessage.js', () => ({
    default: class {
        constructor() {
            this.show = vi.fn();
            this.update = vi.fn();
            this.draw = vi.fn();
            this.destroy = vi.fn();
        }
    }
}));
vi.mock('@/ui/managers/PopupManager.js', () => ({
    default: class {
        constructor() {
            this.setUIManager = vi.fn();
            this.init = vi.fn();
            this.destroy = vi.fn();
            this.showModal = vi.fn();
        }
    }
}));
vi.mock('@/utils/dev/PerformanceMonitor.js', () => ({
    default: class {
        constructor() {
            this.setVisible = vi.fn();
            this.update = vi.fn();
            this.draw = vi.fn();
            this.destroy = vi.fn();
        }
    }
}));

// Mock @apps-in-toss/web-framework
vi.mock('@apps-in-toss/web-framework', () => ({
    getSafeAreaInsets: vi.fn(),
    SafeAreaInsets: {
        get: vi.fn()
    }
}));

// Mock SoundManager
vi.mock('@/services/SoundManager.js', () => ({
    soundManager: {
        playSFX: vi.fn(),
        playBGM: vi.fn(),
        stopBGM: vi.fn(),
        loadSounds: vi.fn().mockResolvedValue(),
        resumeContext: vi.fn(),
        suspendContext: vi.fn()
    }
}));

// Mock local SafeAreaUtil
vi.mock('@/utils/SafeAreaUtil.js', () => ({
    getSafeAreaInsets: vi.fn()
}));

// 2. Import UIManager
import UIManager from '@/ui/managers/UIManager.js';
import { getSafeAreaInsets, SafeAreaInsets } from '@apps-in-toss/web-framework';
import { getSafeAreaInsets as getLocalSafeAreaInsets } from '@/utils/SafeAreaUtil.js';

describe('UIManager - SafeArea Optimization', () => {
    let uiManager;
    let applySafeAreaSpy;

    beforeEach(() => {
        // Mock default return values
        const defaultInsets = { top: 0, bottom: 0, left: 0, right: 0 };
        vi.mocked(getSafeAreaInsets).mockReturnValue(defaultInsets);
        vi.mocked(SafeAreaInsets.get).mockReturnValue(defaultInsets);
        vi.mocked(getLocalSafeAreaInsets).mockReturnValue(defaultInsets);

        // Spy on prototype BEFORE instantiation to catch constructor call
        applySafeAreaSpy = vi.spyOn(UIManager.prototype, 'applySafeArea');

        uiManager = new UIManager();
    });

    afterEach(() => {
        if (uiManager) {
            uiManager.destroy();
        }
        applySafeAreaSpy.mockRestore();
        vi.restoreAllMocks();
    });

    it('insets 값이 동일하면 applySafeArea를 반복호출하지 않아야 한다 (최적화)', () => {
        const insets = { top: 10, bottom: 20, left: 0, right: 0 };

        // 동일한 Mock 설정
        vi.mocked(getSafeAreaInsets).mockReturnValue(insets);
        vi.mocked(SafeAreaInsets.get).mockReturnValue(insets);
        vi.mocked(getLocalSafeAreaInsets).mockReturnValue(insets);

        // 스파이 초기화 (생성자 호출분 무시)
        applySafeAreaSpy.mockClear();
        uiManager._lastInsetsStr = null;

        // 첫 번째 호출: 초기 상태는 null이므로 실행됨
        uiManager.initSafeArea();
        expect(applySafeAreaSpy).toHaveBeenCalledTimes(1);

        // 두 번째 호출: 이전 값과 동일하므로 무시되어야 함
        uiManager.initSafeArea();
        expect(applySafeAreaSpy).toHaveBeenCalledTimes(1);
    });

    it('insets 값이 변경되면 applySafeArea가 호출되어야 한다', () => {
        const insets1 = { top: 10, bottom: 20, left: 0, right: 0 };
        const insets2 = { top: 15, bottom: 20, left: 0, right: 0 };

        applySafeAreaSpy.mockClear();
        uiManager._lastInsetsStr = null;

        // 첫 번째 값 설정 후 호출
        vi.mocked(getSafeAreaInsets).mockReturnValue(insets1);
        vi.mocked(SafeAreaInsets.get).mockReturnValue(insets1);
        uiManager.initSafeArea();

        // 두 번째 값 설정 후 호출
        vi.mocked(getSafeAreaInsets).mockReturnValue(insets2);
        vi.mocked(SafeAreaInsets.get).mockReturnValue(insets2);
        uiManager.initSafeArea();

        expect(applySafeAreaSpy).toHaveBeenCalledTimes(2);
    });
});
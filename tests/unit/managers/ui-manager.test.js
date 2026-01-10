import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// 1. Mock Dependencies (BEFORE importing UIManager)
vi.mock('../components/HUD.js', () => ({
    default: class {
        constructor() {
            this.applySafeArea = vi.fn();
            this.render = vi.fn();
            this.setActive = vi.fn();
            this.destroy = vi.fn();
        }
    }
}));
vi.mock('../components/LoadingScreen.js', () => ({
    default: class {
        constructor() {
            this.show = vi.fn();
            this.hide = vi.fn();
            this.destroy = vi.fn();
        }
    }
}));
vi.mock('../components/StartMessage.js', () => ({
    default: class {
        constructor() {
            this.show = vi.fn();
            this.update = vi.fn();
            this.draw = vi.fn();
            this.destroy = vi.fn();
        }
    }
}));
vi.mock('./PopupManager.js', () => ({
    default: class {
        constructor() {
            this.setUIManager = vi.fn();
            this.init = vi.fn();
            this.destroy = vi.fn();
            this.showModal = vi.fn();
        }
    }
}));
vi.mock('../../utils/dev/PerformanceMonitor.js', () => ({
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

// Mock local SafeAreaUtil
vi.mock('../../utils/SafeAreaUtil.js', () => ({
    getSafeAreaInsets: vi.fn()
}));

// 2. Import UIManager
import UIManager from '../../..js/../js/UIManager.js';
import { getSafeAreaInsets, SafeAreaInsets } from '@apps-in-toss/web-framework';
import { getSafeAreaInsets as getLocalSafeAreaInsets } from '../../..js/../utils/SafeAreaUtil.js';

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

    it('insets ê°’ì´ ê¸°ì¡´ê³??™ì¼?˜ë©´ applySafeAreaë¥??¸ì¶œ?˜ì? ?Šì•„???œë‹¤ (ê°€??ë¡œì§)', () => {
        const insets = { top: 10, bottom: 20, left: 0, right: 0 };

        // ?˜ì¡´??Mock ?¤ì •
        vi.mocked(getSafeAreaInsets).mockReturnValue(insets);
        vi.mocked(SafeAreaInsets.get).mockReturnValue(insets);
        vi.mocked(getLocalSafeAreaInsets).mockReturnValue(insets);

        // ?´ì „ ?¸ì¶œ ê¸°ë¡ ?´ë¦¬??(?ì„±?ì—???¸ì¶œ??ê²?ë¬´ì‹œ)
        applySafeAreaSpy.mockClear();
        uiManager._lastInsetsStr = null;

        // ì²?ë²ˆì§¸ ?¸ì¶œ: ì´ˆê¸° ?íƒœ??null?´ë?ë¡??¤í–‰??
        uiManager.initSafeArea();
        expect(applySafeAreaSpy).toHaveBeenCalledTimes(1);

        // ??ë²ˆì§¸ ?¸ì¶œ: ê°’ì´ ?™ì¼?˜ë?ë¡??¤í–‰?˜ì? ?Šì•„????
        uiManager.initSafeArea();
        expect(applySafeAreaSpy).toHaveBeenCalledTimes(1);
    });

    it('insets ê°’ì´ ë³€ê²½ë˜ë©?applySafeAreaë¥??¸ì¶œ?´ì•¼ ?œë‹¤', () => {
        const insets1 = { top: 10, bottom: 20, left: 0, right: 0 };
        const insets2 = { top: 15, bottom: 20, left: 0, right: 0 };

        applySafeAreaSpy.mockClear();
        uiManager._lastInsetsStr = null;

        // ì²?ë²ˆì§¸ ê°’ìœ¼ë¡?Mock
        vi.mocked(getSafeAreaInsets).mockReturnValue(insets1);
        vi.mocked(SafeAreaInsets.get).mockReturnValue(insets1);
        uiManager.initSafeArea();

        // ??ë²ˆì§¸ ê°’ìœ¼ë¡?Mock ë³€ê²?
        vi.mocked(getSafeAreaInsets).mockReturnValue(insets2);
        vi.mocked(SafeAreaInsets.get).mockReturnValue(insets2);
        uiManager.initSafeArea();

        expect(applySafeAreaSpy).toHaveBeenCalledTimes(2);
    });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../js/services/AnalyticsService.js', () => ({
    default: { logEvent: vi.fn() }
}));

vi.mock('../../../js/services/HapticService.js', () => ({
    hapticService: { light: vi.fn() }
}));

vi.mock('../../../js/ui/utils/UIUtils.js', () => ({
    UIUtils: class {},
    uiUtils: {
        bindFastClick: (element, callback) => {
            element.addEventListener('click', callback);
        }
    }
}));

vi.mock('../../../js/ui/utils/UIHelper.js', () => ({
    default: {
        showToast: vi.fn()
    }
}));

vi.mock('gsap', () => ({
    gsap: {
        fromTo: vi.fn(),
        killTweensOf: vi.fn(),
        set: vi.fn(),
        to: vi.fn(),
        delayedCall: vi.fn()
    }
}));

import StartScreen from '../../../js/ui/StartScreen.js';
import UIHelper from '../../../js/ui/utils/UIHelper.js';

describe('StartScreen - Shield Icon Badge and Start Button Layout', () => {
    let screen;
    let callbacks;
    let localization;

    beforeEach(() => {
        document.body.innerHTML = `
            <div id="start-screen">
                <div class="player-wrapper">
                    <div id="player-placeholder" class="player-placeholder"></div>
                    <button id="btn-shield-booster" class="shield-badge-button" type="button" aria-label="Shield Booster">
                        <span class="shield-badge-icon">🛡️</span>
                        <span class="shield-badge-tag">AD</span>
                    </button>
                </div>
                <div class="button-group">
                    <button id="btn-start" class="game-btn theme-cyan">Start Game</button>
                    <button id="btn-leaderboard" class="game-btn theme-gold"><span data-i18n="btn_leaderboard">리더보드</span></button>
                </div>
                <div id="energy-panel" class="energy-panel">
                    <div id="energy-status">
                        <span class="energy-unit"></span>
                    </div>
                    <button id="btn-energy-ad"></button>
                    <div id="energy-recharge"><span></span></div>
                    <div id="energy-feedback"></div>
                </div>
            </div>
        `;

        callbacks = {
            canStart: vi.fn(() => true),
            onStart: vi.fn(),
            onClick: vi.fn(),
            isShieldEquipped: vi.fn(() => false),
            onShieldAd: vi.fn(),
            getEnergyStatus: vi.fn(() => ({ energy: 2, maxEnergy: 2, secondsUntilRecharge: 0 }))
        };

        localization = {
            get: vi.fn((key) => {
                const map = {
                    btn_start: 'Start Game',
                    btn_shield_equip: '실드 장착 (광고)',
                    shield_equipped: '실드 장착됨',
                    shield_already_equipped: '이미 실드가 장착되어 있습니다.',
                    shield_equipped_toast: '실드가 장착되었습니다! 1회 피격 방어',
                    btn_leaderboard: '리더보드'
                };
                return map[key] || key;
            })
        };

        screen = new StartScreen('start-screen', callbacks, localization);
    });

    afterEach(() => {
        screen?.destroy();
        document.body.innerHTML = '';
        vi.clearAllMocks();
    });

    it('실드 미장착 상태에서 아이콘 배지 클릭 시 광고 콜백(onShieldAd)을 호출하고 성공 시 is-equipped 클래스가 추가되어야 한다', async () => {
        callbacks.onShieldAd.mockResolvedValue(true);
        callbacks.isShieldEquipped.mockReturnValue(false);

        const btnShield = document.getElementById('btn-shield-booster');
        expect(btnShield.classList.contains('is-equipped')).toBe(false);

        // Click shield badge
        btnShield.dispatchEvent(new MouseEvent('click'));
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(callbacks.onShieldAd).toHaveBeenCalledOnce();
        expect(UIHelper.showToast).toHaveBeenCalledWith('실드가 장착되었습니다! 1회 피격 방어');

        // 상태 반영
        callbacks.isShieldEquipped.mockReturnValue(true);
        screen.updateShieldStatus();
        expect(btnShield.classList.contains('is-equipped')).toBe(true);
    });

    it('이미 실드가 장착된 상태에서 클릭 시 광고를 요청하지 않고 이미 장착 토스트를 표시해야 한다', async () => {
        callbacks.isShieldEquipped.mockReturnValue(true);
        screen.updateShieldStatus();

        const btnShield = document.getElementById('btn-shield-booster');
        expect(btnShield.classList.contains('is-equipped')).toBe(true);

        btnShield.dispatchEvent(new MouseEvent('click'));
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(callbacks.onShieldAd).not.toHaveBeenCalled();
        expect(UIHelper.showToast).toHaveBeenCalledWith('이미 실드가 장착되어 있습니다.');
    });
});

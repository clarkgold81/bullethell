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
            element.addEventListener('mousedown', callback);
        }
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

describe('StartScreen energy feedback', () => {
    let screen;
    let callbacks;

    beforeEach(() => {
        vi.useFakeTimers();
        document.body.innerHTML = `
            <div id="start-screen">
                <button id="btn-start"></button>
                <div id="energy-panel">
                    <div id="energy-status">
                        <span class="energy-unit"></span>
                        <span class="energy-unit"></span>
                        <span class="energy-unit"></span>
                    </div>
                    <button id="btn-energy-ad"></button>
                    <div id="energy-recharge"><span></span></div>
                    <div id="energy-feedback" aria-hidden="true"></div>
                </div>
            </div>
        `;

        callbacks = {
            canStart: vi.fn(() => false),
            getEnergyStatus: vi.fn(() => ({
                energy: 0,
                maxEnergy: 3,
                secondsUntilRecharge: 60
            })),
            onClick: vi.fn(),
            onStart: vi.fn()
        };
        const localization = {
            get: vi.fn((key) => {
                const messages = {
                    energy_accessibility: 'Energy {energy}/{max}',
                    energy_recharge: 'Next recharge in {time}',
                    btn_energy_ad: 'Watch an ad to recharge',
                    energy_empty_message: 'Out of energy. Tap + to recharge.'
                };
                return messages[key];
            })
        };
        screen = new StartScreen('start-screen', callbacks, localization);
    });

    afterEach(() => {
        screen?.destroy();
        vi.useRealTimers();
        document.body.innerHTML = '';
    });

    it('explains why starting is blocked and directs the player to energy recharge', async () => {
        document.getElementById('btn-start').dispatchEvent(new MouseEvent('mousedown'));
        await vi.advanceTimersByTimeAsync(300);

        const feedback = document.getElementById('energy-feedback');
        expect(callbacks.onClick).toHaveBeenCalledOnce();
        expect(callbacks.onStart).not.toHaveBeenCalled();
        expect(feedback.textContent).toBe('Out of energy. Tap + to recharge.');
        expect(feedback.getAttribute('aria-hidden')).toBe('false');
        expect(feedback.classList.contains('is-visible')).toBe(true);
        expect(document.getElementById('energy-panel').classList.contains('is-depleted')).toBe(
            true
        );
    });
});

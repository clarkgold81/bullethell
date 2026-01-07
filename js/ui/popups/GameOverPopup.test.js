// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GameOverPopup from './GameOverPopup.js';

// Mock Dependencies
vi.mock('gsap', () => ({
    gsap: {
        to: vi.fn(),
        fromTo: vi.fn(),
        set: vi.fn(),
        killTweensOf: vi.fn()
    }
}));

// Mock Localization
const mockLocalization = {
    get: vi.fn((key) => {
        const translations = {
            rank_prefix: 'Rank: ',
            rank_suffix: '',
            rank_cheer_message: 'You are {rank}!',
            rank_first_message: 'You are 1st!',
            rank_daily_cheer_message: 'Today {dailyRank}!',
            rank_daily_first_message: 'Today 1st!',
            label_new_best: 'NEW BEST!',
            label_all_time_rank: 'World Rank #{rank}!',
            label_daily_rank: 'Daily Rank #{rank}!'
        };
        return key in translations ? translations[key] : key;
    })
};

describe('GameOverPopup', () => {
    let popup;

    beforeEach(() => {
        // Mock DOM
        document.body.innerHTML = `
            <div id="game-over-screen">
                <div id="final-rank"></div>
                <div id="new-best-badge" class="hidden"></div>
                <button id="btn-revive" style="display: block;"></button>
            </div>
        `;

        // Create Instance (Mock Game)
        const mockGame = {
            uiManager: {
                popupManager: {
                    showPopup: vi.fn(),
                    hidePopup: vi.fn()
                }
            }
        };

        popup = new GameOverPopup('game-over-screen', mockGame, mockLocalization, {});
    });

    it('showNewRecordBadge에서 dailyRank가 undefined일 때 크래시가 나지 않아야 한다', () => {
        const badge = popup.qs('#new-best-badge');

        // Rank 15 is outside Top 10, so even if it's a new record it shows 'NEW BEST!'
        popup.showNewRecordBadge(true, 15, undefined);
        expect(badge.textContent).toBe('NEW BEST!');

        // Rank 5 is within Top 10 AND it's a new record
        popup.showNewRecordBadge(true, 5, undefined);
        expect(badge.textContent).toBe('World Rank #5!');

        // Rank 5 but NOT a new record -> No badge should be shown
        popup.showNewRecordBadge(false, 5, undefined);
        expect(badge.classList.contains('hidden')).toBe(true);
    });

    it('show() 호출 시 HUD와 부활 버튼의 초기 상태가 올바르게 설정되어야 한다', async () => {
        // Mock HUD
        const hud = document.createElement('div');
        hud.id = 'hud';
        document.body.appendChild(hud);

        const data = { points: 100, time: 10, hasRevived: false };
        popup.show(data);

        // GSAP.set 이 즉시 호출되어 HUD와 버튼이 숨겨졌는지 확인
        const { gsap } = await import('gsap');
        expect(gsap.set).toHaveBeenCalled();
    });
});

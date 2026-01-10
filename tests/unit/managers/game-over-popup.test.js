// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GameOverPopup from '../../..js/../js/GameOverPopup.js';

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
            label_daily_best: 'DAILY BEST!',
            label_all_time_rank: 'World Rank #{rank}!',
            label_daily_rank: 'Daily Rank #{rank}!',
            game_over_title: 'GAME OVER',
            game_over_title_no_revive: 'FINAL RESULT'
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

        const mockPopupManager = mockGame.uiManager.popupManager;

        popup = new GameOverPopup(
            'game-over-screen',
            mockPopupManager,
            mockGame,
            mockLocalization,
            {}
        );
    });

    it('showNewRecordBadge ë©”ì„œ?œê? rank?€ dailyRank???°ë¼ ?ì ˆ???ìŠ¤?¸ë? ë°˜í™˜?´ì•¼ ?œë‹¤', () => {
        // 1. ?„ì²´ ??‚¹ 10???´ë‚´
        popup.showNewRecordBadge(5, undefined);
        expect(popup.qs('#new-best-badge').textContent).toBe('World Rank #5!');

        // 2. ?„ì²´ ??‚¹ 10??ë°?(NEW BEST!)
        popup.showNewRecordBadge(15, undefined);
        expect(popup.qs('#new-best-badge').textContent).toBe('NEW BEST!');

        // 3. ?¼ì¼ ??‚¹ 10???´ë‚´
        popup.showNewRecordBadge(0, 3);
        expect(popup.qs('#new-best-badge').textContent).toBe('Daily Rank #3!');

        // 4. ?¼ì¼ ??‚¹ 10??ë°?(DAILY BEST!)
        popup.showNewRecordBadge(0, 11);
        expect(popup.qs('#new-best-badge').textContent).toBe('DAILY BEST!');
    });

    it('show() ?¸ì¶œ ???ì—…???¬ë°”ë¥´ê²Œ ?œì‹œ?˜ì–´???œë‹¤', () => {
        const data = { points: 100, time: 10, hasRevived: false };
        popup.show(data);

        expect(popup.game.uiManager.popupManager.showPopup).toHaveBeenCalled();
    });
});

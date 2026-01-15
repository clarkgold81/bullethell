// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GameOverPopup from '@/ui/popups/GameOverPopup.js';

// Mock Dependencies
vi.mock('gsap', () => ({
    gsap: {
        to: vi.fn(),
        fromTo: vi.fn(),
        set: vi.fn(),
        killTweensOf: vi.fn(),
        timeline: vi.fn(() => ({
            to: vi.fn()
        }))
    }
}));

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
            game_over_title_no_revive: 'FINAL RESULT',
            revive_question: '부활하시겠습니까?'
        };
        return key in translations ? translations[key] : key;
    })
};

describe('GameOverPopup', () => {
    let popup;

    beforeEach(() => {
        // Mock DOM
        document.body.innerHTML =
            '<div id="game-over-screen"><div id="final-rank"></div><div id="new-best-badge" class="hidden"></div><button id="btn-revive" style="display: block;"></button></div>';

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

    it('showNewRecordBadge 메서드는 rank와 dailyRank값에 따라 적절한 텍스트를 반환해야 한다', () => {
        // 1. 전체 랭크 10위 (경계값) - 뱃지 표시
        popup.showNewRecordBadge({
            currentScoreRank: 10,
            isNewRecord: false
        });
        expect(popup.qs('#new-best-badge').classList.contains('hidden')).toBe(false);
        expect(popup.qs('#new-best-badge').textContent).toBe('World Rank #10!');

        // 2. 전체 랭크 11위 (경계값 초과) - 뱃지 숨김
        popup.showNewRecordBadge({
            currentScoreRank: 11,
            isNewRecord: false
        });
        expect(popup.qs('#new-best-badge').classList.contains('hidden')).toBe(true);

        // 3. 전체 랭크 90위 신기록 아님 - 뱃지 숨김
        popup.showNewRecordBadge({
            currentScoreRank: 90,
            isNewRecord: false
        });
        expect(popup.qs('#new-best-badge').classList.contains('hidden')).toBe(true);

        // 4. 전체 랭크 90위 신기록 - 뱃지 표시 (NEW BEST!)
        popup.showNewRecordBadge({
            currentScoreRank: 90,
            isNewRecord: true
        });
        expect(popup.qs('#new-best-badge').classList.contains('hidden')).toBe(false);
        expect(popup.qs('#new-best-badge').textContent).toBe('NEW BEST!');

        // 5. 일일 랭크 10위 (경계값) - 뱃지 표시
        popup.showNewRecordBadge({
            currentScoreRank: 0,
            currentScoreDailyRank: 10,
            isDailyNewRecord: false
        });
        expect(popup.qs('#new-best-badge').classList.contains('hidden')).toBe(false);
        expect(popup.qs('#new-best-badge').textContent).toBe('Daily Rank #10!');

        // 6. 일일 랭크 11위 (경계값 초과) - 뱃지 숨김
        popup.showNewRecordBadge({
            currentScoreRank: 0,
            currentScoreDailyRank: 11,
            isDailyNewRecord: false
        });
        expect(popup.qs('#new-best-badge').classList.contains('hidden')).toBe(true);

        // 7. 일일 랭크 50위 일일 신기록 - 뱃지 표시 (DAILY BEST!)
        popup.showNewRecordBadge({
            currentScoreRank: 0,
            currentScoreDailyRank: 50,
            isDailyNewRecord: true
        });
        expect(popup.qs('#new-best-badge').classList.contains('hidden')).toBe(false);
        expect(popup.qs('#new-best-badge').textContent).toBe('DAILY BEST!');
    });

    it('show() 호출 시 팝업매니저의 showPopup이 호출되어야 한다', () => {
        const data = { points: 100, time: 10, hasRevived: false };
        popup.show(data);

        expect(popup.game.uiManager.popupManager.showPopup).toHaveBeenCalled();
    });

    describe('부활 버튼 클릭', () => {
        beforeEach(() => {
            // Mock DOM 구조 추가
            document.body.innerHTML = `
                <div id="game-over-screen">
                    <h2>GAME OVER</h2>
                    <div id="final-rank"></div>
                    <div id="new-best-badge" class="hidden"></div>
                    <div id="final-points"></div>
                    <button id="btn-revive" style="display: block;">부활하기</button>
                    <button id="btn-home" style="display: block;">홈으로</button>
                    <div class="virtual-timer"></div>
                </div>
            `;

            const mockGame = {
                uiManager: {
                    popupManager: {
                        showPopup: vi.fn(),
                        hidePopup: vi.fn()
                    },
                    hud: { killTweens: vi.fn() }
                }
            };

            const mockCallbacks = {
                onRevive: vi.fn()
            };

            popup = new GameOverPopup(
                'game-over-screen',
                mockGame.uiManager.popupManager,
                mockGame,
                mockLocalization,
                mockCallbacks
            );
        });

        it('부활 버튼 클릭 시 카운트다운 타이머를 멈춰야 한다', () => {
            // Given: 팝업이 표시되고 카운트다운이 시작됨
            const data = { points: 100, time: 10, hasRevived: false };
            popup.show(data);

            // 카운트다운 타이머가 실행 중임을 확인
            expect(popup.reviveCountdownTimer).not.toBeNull();

            // When: 부활 버튼 클릭 (bindFastClick은 mousedown 이벤트 사용)
            const btnRevive = document.getElementById('btn-revive');
            const mousedownEvent = new MouseEvent('mousedown', { bubbles: true });
            btnRevive.dispatchEvent(mousedownEvent);

            // Then: 카운트다운 타이머가 멈춰야 함
            expect(popup.reviveCountdownTimer).toBeNull();
        });

        it('부활 버튼 클릭 시 타이머 텍스트가 즉시 사라지고 버튼이 반투명해져야 한다', () => {
            // Given: 팝업이 표시됨
            const data = { points: 100, time: 10, hasRevived: false };
            popup.show(data);

            const timerEl = document.querySelector('.virtual-timer');
            const btnRevive = document.getElementById('btn-revive');

            expect(timerEl.innerHTML).not.toBe('');

            // When: 부활 버튼 클릭
            const mousedownEvent = new MouseEvent('mousedown', { bubbles: true });
            btnRevive.dispatchEvent(mousedownEvent);

            // Then: 타이머 텍스트가 사라지고 버튼 스타일이 변경되어야 함
            expect(timerEl.innerHTML).toBe('');
            expect(btnRevive.style.opacity).toBe('0.5');
            expect(btnRevive.style.pointerEvents).toBe('none');
        });

        it('부활 버튼 클릭 시 onRevive 콜백이 호출되어야 한다', () => {
            // Given: 팝업이 표시됨
            const data = { points: 100, time: 10, hasRevived: false };
            popup.show(data);

            // When: 부활 버튼 클릭 (bindFastClick은 mousedown 이벤트 사용)
            const btnRevive = document.getElementById('btn-revive');
            const mousedownEvent = new MouseEvent('mousedown', { bubbles: true });
            btnRevive.dispatchEvent(mousedownEvent);

            // Then: onRevive 콜백이 호출되어야 함
            expect(popup.callbacks.onRevive).toHaveBeenCalled();
        });
    });
});

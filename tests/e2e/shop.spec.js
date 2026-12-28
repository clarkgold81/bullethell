import { test, expect, LOBBY } from './fixtures.js';

/** 코인 1000개를 가진 데일리 미션 저장값을 만든다. */
function coinStorage(coins) {
    const dateKey = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).format(new Date(Date.now() - 9 * 60 * 60 * 1000));
    return {
        flash_dodge_daily_missions: JSON.stringify({
            dateKey,
            missionIds: ['survive_once_30', 'graze_total_20', 'plays_total_3'],
            progress: {},
            claimed: {},
            coins,
            coinBoostExpiresAt: null,
            shieldCharges: 0,
            allClaimedShieldGranted: false,
            dailyFreeShieldClaimed: false
        })
    };
}

test.describe('샵 코어 도형 스킨', () => {
    test('구매하면 코인이 차감되고 장착되며 새로고침 후에도 유지된다', async ({ page, game }) => {
        await game.openLobby({ storage: coinStorage(1000) });
        await game.tap(LOBBY.shop);

        const modal = page.locator('#shop-modal');
        await expect(modal).toBeVisible();
        await page.locator('[data-buy-skin="diamond"]').click();

        await expect.poll(async () => (await game.state()).coins).toBe(700);
        await expect.poll(async () => (await game.state()).coreSkin).toBe('diamond');
        await expect(page.locator('.shop-skin-card.is-equipped')).toContainText('에메랄드 다이아');

        await page.locator('#btn-shop-close').click();
        await expect(modal).toBeHidden();

        await page.reload();
        await game.waitForLobby();
        expect((await game.state()).coreSkin).toBe('diamond');
        game.expectNoErrors();
    });

    test('코인이 부족하면 구매되지 않는다', async ({ page, game }) => {
        await game.openLobby({ storage: coinStorage(100) });
        await game.tap(LOBBY.shop);

        await page.locator('[data-buy-skin="star"]').click();

        await expect(page.locator('.shop-message')).toContainText('코인이 부족해요');
        expect((await game.state()).coins).toBe(100);
        expect((await game.state()).coreSkin).toBeUndefined();
        game.expectNoErrors();
    });
});

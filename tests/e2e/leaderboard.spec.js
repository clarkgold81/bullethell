import { test, expect, LOBBY } from './fixtures.js';

const modal = (page) => page.locator('#leaderboard-modal');
const list = (page) => page.locator('#log-list-container');

async function openLeaderboard(page, game) {
    await game.tap(LOBBY.leaderboard);
    await expect(modal(page)).toBeVisible();
}

test.describe('리더보드', () => {
    test('일간 탭이 먼저 열리고, 탭을 오가면 목록이 바뀐다', async ({ page, game }) => {
        await game.openLobby();
        await openLeaderboard(page, game);

        const daily = page.locator('#lb-tab-daily');
        const all = page.locator('#lb-tab-all');
        await expect(daily).toHaveClass(/active/);
        await expect(list(page)).toContainText('일간1');
        await expect(page.locator('#my-rank-container')).toContainText('테스터');

        await all.click();
        await expect(all).toHaveClass(/active/);
        await expect(daily).not.toHaveClass(/active/);
        await expect(list(page)).toContainText('전체1');
        await expect(list(page)).not.toContainText('일간1');

        await daily.click();
        await expect(list(page)).toContainText('일간1');

        // 같은 탭을 다시 누르거나 빠르게 오가도 마지막 탭의 내용이 남는다
        await daily.click();
        for (let i = 0; i < 4; i++) {
            await all.click();
            await daily.click();
        }
        await expect(list(page)).toContainText('일간1');
        await expect(list(page)).not.toContainText('전체1');
        game.expectNoErrors();
    });

    test('목록을 끝까지 스크롤할 수 있다', async ({ page, game }) => {
        await game.openLobby();
        await openLeaderboard(page, game);
        await expect(list(page)).toContainText('일간1');

        await list(page).hover();
        await page.mouse.wheel(0, 5000);
        await expect.poll(() => list(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
        game.expectNoErrors();
    });

    test('닫기 버튼과 뒤로가기로 닫고 다시 열 수 있다', async ({ page, game }) => {
        await game.openLobby();

        await openLeaderboard(page, game);
        await page.locator('#btn-leaderboard-close').click();
        await expect(modal(page)).toBeHidden();

        await openLeaderboard(page, game);
        await page.evaluate(() => window.game.backButtonHandler.onBackPress(false));
        await expect(modal(page)).toBeHidden();

        await openLeaderboard(page, game);
        await expect(list(page)).toContainText('일간1');
        game.expectNoErrors();
    });

    test('기록이 하나도 없어도 열린다', async ({ page, game, backend }) => {
        backend.daily = [];
        backend.all = [];
        backend.myScore = 0;
        await game.openLobby();
        await openLeaderboard(page, game);

        await expect(list(page)).not.toContainText('Loading');
        await page.locator('#lb-tab-all').click();
        await expect(list(page).locator('.loading-text')).toHaveCount(0);
        game.expectNoErrors();
    });

    test('서버가 실패해도 화면이 멈추지 않고 닫을 수 있다', async ({ page, game, backend }) => {
        backend.failLeaderboard = true;
        await game.openLobby();
        await openLeaderboard(page, game);

        await expect(list(page).locator('.loading-text')).toHaveCount(0);
        await page.locator('#btn-leaderboard-close').click();
        await expect(modal(page)).toBeHidden();
        // 일부러 낸 서버 오류만 허용한다
        game.expectNoErrors([/500/, /e2e failure/, /리더보드/, /순위/]);
    });

    test('로비 진입 시 어제 순위 보상을 알려 주고 한 번만 지급한다', async ({ page, game, backend }) => {
        backend.reward = { canClaim: true, coins: 30, rank: 2 };
        await game.openLobby();

        await expect(page.locator('#sys-popup-msg')).toContainText('30');
        await page.locator('#btn-sys-confirm').click();
        await expect(page.locator('#system-popup')).toBeHidden();
        await expect.poll(async () => (await game.state()).coins).toBe(30);

        await openLeaderboard(page, game);
        await expect(list(page)).toContainText('일간1');
        await expect(page.locator('.daily-rank-reward-btn')).toHaveCount(0);
        expect(backend.rpcCalls('claim_daily_rank_reward')).toHaveLength(1);
        game.expectNoErrors();
    });

    test('로비 이후에 생긴 보상은 리더보드 배너에서 한 번만 받는다', async ({ page, game, backend }) => {
        await game.openLobby();
        backend.reward = { canClaim: true, coins: 30, rank: 2 };
        await openLeaderboard(page, game);

        const claim = page.locator('.daily-rank-reward-btn');
        await expect(claim).toContainText('30');
        await claim.click();
        await expect(claim).toHaveCount(0);
        await expect.poll(async () => (await game.state()).coins).toBe(30);
        expect(backend.rpcCalls('claim_daily_rank_reward')).toHaveLength(1);

        await page.locator('#btn-leaderboard-close').click();
        await expect(modal(page)).toBeHidden();
        await openLeaderboard(page, game);
        await expect(list(page)).toContainText('일간1');
        await expect(claim).toHaveCount(0);
        game.expectNoErrors();
    });
});

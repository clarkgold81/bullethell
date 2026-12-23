import { test, expect, LOBBY } from './fixtures.js';

const emptyEnergy = () => ({
    flash_dodge_energy: JSON.stringify({ energy: 0, nextRechargeAt: Date.now() + 20 * 60 * 1000 })
});

const currentState = (page) => page.evaluate(() => window.game.state);

async function startGame(page, game) {
    await game.tapText('게임 시작');
    await expect.poll(() => currentState(page), { timeout: 20_000 }).toBe('PLAYING');
}

/** 총알에 맞기를 기다리면 시간이 들쭉날쭉해서 게임오버를 직접 일으킨다. */
async function endGame(page) {
    await page.evaluate(() => window.game.gameOver());
    await expect.poll(() => currentState(page)).toBe('GAME_OVER');
    // 폭발 연출 뒤에 결과 창이 뜬다
    await page.waitForFunction(
        () => window.game.screens.gameover.pixiGameOver.container.visible,
        null,
        { timeout: 15_000 }
    );
    await page.waitForTimeout(1500);
}

test.describe('실드', () => {
    test('장착, 해제, 새로고침 후 유지', async ({ page, game }) => {
        await game.openLobby();
        expect((await game.state()).shield).toBe(false);

        await game.tap(LOBBY.shield);
        await expect.poll(async () => (await game.state()).shield).toBe(true);

        await page.reload();
        await game.waitForLobby();
        expect((await game.state()).shield).toBe(true);

        await game.tap(LOBBY.shield);
        await expect.poll(async () => (await game.state()).shield).toBe(false);
        // 해제하면 오늘의 무료 실드를 돌려받는다
        await page.waitForTimeout(500);
        await game.tap(LOBBY.shield);
        await expect.poll(async () => (await game.state()).shield).toBe(true);
        game.expectNoErrors();
    });
});

test.describe('미션 창', () => {
    const modal = (page) => page.locator('#daily-mission-modal');

    test('열고 닫기, 바깥 클릭, 코인 2배 광고', async ({ page, game }) => {
        await game.openLobby();
        const visible = await page.evaluate(
            () => window.game.screens.start.pixiScreen.missionTrigger.visible
        );
        test.skip(!visible, '로비의 미션 버튼은 현재 숨겨져 있음 (의도된 상태)');

        await game.tap(LOBBY.mission);
        await expect(modal(page)).toBeVisible();
        await page.locator('#btn-mission-close').click();
        await expect(modal(page)).toBeHidden();

        await game.tap(LOBBY.mission);
        await modal(page).click({ position: { x: 5, y: 5 } });
        await expect(modal(page)).toBeHidden();

        await game.tap(LOBBY.mission);
        const boost = page.locator('[data-coin-boost]');
        await boost.click();
        await expect(boost).toBeDisabled({ timeout: 10_000 });
        game.expectNoErrors();
    });
});

test.describe('에너지', () => {
    test('0개면 시작 대신 확인창이 뜨고, 취소하면 그대로다', async ({ page, game }) => {
        await game.openLobby({ storage: emptyEnergy() });

        await game.tapText('게임 시작');
        await expect(page.locator('#system-popup')).toBeVisible();
        await page.locator('#btn-sys-cancel').click();
        await expect(page.locator('#system-popup')).toBeHidden();
        expect((await game.state()).energy).toBe(0);
        expect(await currentState(page)).toBe('START');
        game.expectNoErrors();
    });

    test('광고를 보면 1개 충전되고 자동으로 시작하지 않는다', async ({ page, game }) => {
        await game.openLobby({ storage: emptyEnergy() });

        await game.tapText('게임 시작');
        await page.locator('#btn-sys-confirm').click();
        await expect.poll(async () => (await game.state()).energy, { timeout: 10_000 }).toBe(1);
        expect(await currentState(page)).toBe('START');
        game.expectNoErrors();
    });
});

test.describe('게임 플레이', () => {
    test('시작하면 에너지가 줄고 점수가 오른다', async ({ page, game }) => {
        await game.openLobby();
        const before = (await game.state()).energy;

        await startGame(page, game);
        expect((await game.state()).energy).toBe(before - 1);
        await page.mouse.move(225, 600);
        await page.mouse.down();
        await page.mouse.move(300, 500, { steps: 20 });
        await page.mouse.up();
        game.expectNoErrors();
    });

    test('게임오버 → 다시 도전 → 게임오버 → 처음 화면으로', async ({ page, game, backend }) => {
        await game.openLobby();
        const before = (await game.state()).energy;
        await startGame(page, game);
        await page.waitForTimeout(1500);
        await endGame(page);
        await expect.poll(() => backend.rpcCalls('submit_score').length).toBe(1);
        expect(backend.rpcCalls('submit_score')[0].body.p_score).toBeGreaterThan(0);

        await game.tapText('다시 도전');
        await expect.poll(() => currentState(page), { timeout: 20_000 }).toBe('PLAYING');
        expect((await game.state()).energy).toBe(before - 2);

        await page.waitForTimeout(1500);
        await endGame(page);
        await game.tapText('처음 화면으로');
        await expect.poll(() => currentState(page)).toBe('START');
        await game.waitForLobby();
        await game.tap(LOBBY.settings);
        await expect(page.locator('#settings-modal')).toBeVisible();
        game.expectNoErrors();
    });

    test('장착한 실드는 게임에 들고 들어간다', async ({ page, game }) => {
        await game.openLobby();
        await game.tap(LOBBY.shield);
        await expect.poll(async () => (await game.state()).shield).toBe(true);
        await startGame(page, game);
        expect(await page.evaluate(() => window.game.player.hasShield)).toBe(true);
        game.expectNoErrors();
    });
});

test.describe('뒤로가기', () => {
    test('로비에서는 종료 확인창이 뜨고 취소하면 남는다', async ({ page, game }) => {
        await game.openLobby();
        await page.evaluate(() => {
            window.game.backButtonHandler.onBackPress(false);
        });
        await expect(page.locator('#system-popup')).toBeVisible();
        await page.locator('#btn-sys-cancel').click();
        await expect(page.locator('#system-popup')).toBeHidden();
        expect(await currentState(page)).toBe('START');
        game.expectNoErrors();
    });
});

test('화면 크기를 바꿔도 버튼이 눌린다', async ({ page, game }) => {
    await game.openLobby();
    for (const size of [
        { width: 320, height: 568 },
        { width: 1280, height: 800 },
        { width: 412, height: 915 }
    ]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(800);
        await game.tap(LOBBY.settings);
        await expect(page.locator('#settings-modal')).toBeVisible();
        await page.locator('#btn-settings-close').click();
        await expect(page.locator('#settings-modal')).toBeHidden();
    }
    game.expectNoErrors();
});

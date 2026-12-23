import { test, expect, USER_ID } from './fixtures.js';

const NEW_PLAYER = {
    id: USER_ID,
    player_name: null,
    name_change_count: 0,
    country: 'KR',
    platform: 'WEB',
    device_id: 'e2e-device'
};

const confirmButton = (page) => page.locator('#btn-sys-confirm');
const cancelButton = (page) => page.locator('#btn-sys-cancel');

test.describe('신규 유저 첫 접속', () => {
    test('이름은 필수라 취소 버튼이 없고, 잘못된 이름은 거절한다', async ({ page, game, backend }) => {
        backend.profile = { ...NEW_PLAYER };
        await game.open();

        const input = page.locator('#sys-popup-input');
        await expect(input).toBeVisible({ timeout: 30_000 });
        await expect(cancelButton(page)).toBeHidden();

        for (const bad of ['', 'a', '<b>!!</b>']) {
            await input.fill(bad);
            await confirmButton(page).click();
            await expect(page.locator('#sys-popup-error'), `"${bad}"`).toBeVisible();
            await expect(input).toBeVisible();
        }
        game.expectNoErrors();
    });

    test('확인창에서 취소하면 다시 입력하고, 확인하면 저장 후 안내가 뜬다', async ({ page, game, backend }) => {
        backend.profile = { ...NEW_PLAYER };
        await game.open();

        const input = page.locator('#sys-popup-input');
        await expect(input).toBeVisible({ timeout: 30_000 });
        await input.fill('새별');
        await confirmButton(page).click();

        await expect(page.locator('#sys-popup-msg')).toContainText('새별');
        await cancelButton(page).click();
        await expect(input).toBeVisible();
        expect(backend.profile.player_name).toBeNull();

        await input.fill('새별');
        await confirmButton(page).click();
        await expect(page.locator('#sys-popup-msg')).toContainText('새별');
        await confirmButton(page).click();

        await expect(page.locator('#sys-popup-title')).toHaveText('게임 안내');
        await expect(page.locator('#sys-popup-msg')).toContainText('최대 3개');
        await expect(page.locator('#sys-popup-msg')).toContainText('오전 9시');
        expect(backend.profile.player_name).toBe('새별');

        await confirmButton(page).click();
        await expect(page.locator('#system-popup')).toBeHidden();
        await game.waitForLobby();
        game.expectNoErrors();
    });

    test.describe('영어 기기', () => {
        test.use({ locale: 'en-US' });

        test('안내가 영어로 나온다', async ({ page, game, backend }) => {
            backend.profile = { ...NEW_PLAYER, country: 'US' };
            await game.open();

            const input = page.locator('#sys-popup-input');
            await expect(input).toBeVisible({ timeout: 30_000 });
            await input.fill('Nova');
            await confirmButton(page).click();
            await expect(page.locator('#sys-popup-msg')).toContainText('Nova');
            await confirmButton(page).click();

            await expect(page.locator('#sys-popup-title')).toHaveText('Game Guide');
            await expect(page.locator('#sys-popup-msg')).toContainText('9:00 AM KST');
            game.expectNoErrors();
        });
    });

    test('프로필이 아예 없으면 새로 만든다', async ({ page, game, backend }) => {
        backend.profile = null;
        await game.open();

        await expect(page.locator('#sys-popup-input')).toBeVisible({ timeout: 30_000 });
        const created = backend.requests.filter(
            (r) => r.method === 'POST' && r.path.endsWith('/user_profiles')
        );
        expect(created).toHaveLength(1);
        game.expectNoErrors();
    });
});

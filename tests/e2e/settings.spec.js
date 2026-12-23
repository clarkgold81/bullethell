/**
 * 설정 팝업.
 * 계정 삭제 버튼은 어떤 시나리오에서도 누르지 않는다. 보이는지만 확인한다.
 */
import { test, expect, LOBBY, USER_ID } from './fixtures.js';

const modal = (page) => page.locator('#settings-modal');

async function openSettings(page, game) {
    await game.tap(LOBBY.settings);
    await expect(modal(page)).toBeVisible();
}

test.describe('설정', () => {
    test('유저 정보와 버전이 보인다', async ({ page, game }) => {
        await game.openLobby();
        await openSettings(page, game);

        await expect(page.locator('#user-name-display')).toHaveText('테스터');
        await expect(page.locator('#user-id-display')).toContainText(USER_ID.slice(0, 20));
        await expect(page.locator('.version-info')).toHaveText(/^v\d+\.\d+\.\d+$/);
        await expect(page.locator('#btn-link-delete-account')).toBeVisible();
        // 디버그 행은 일반 화면에 나오면 안 된다
        await expect(page.locator('#dev-debug-row')).toBeHidden();
        game.expectNoErrors();
    });

    for (const [name, button, key] of [
        ['배경음', '#btn-toggle-bgm-settings', 'bgm_enabled'],
        ['효과음', '#btn-toggle-sfx-settings', 'sfx_enabled']
    ]) {
        test(`${name} 끄기·켜기가 저장되고 새로고침 후에도 유지된다`, async ({ page, game }) => {
            await game.openLobby();
            await openSettings(page, game);
            const toggle = page.locator(button);

            await expect(toggle).toHaveAttribute('aria-checked', 'true');
            await toggle.click();
            await expect(toggle).toHaveAttribute('aria-checked', 'false');
            expect(await game.storage(key)).toContain('false');

            await page.reload();
            await game.waitForLobby();
            await openSettings(page, game);
            await expect(toggle).toHaveAttribute('aria-checked', 'false');

            await toggle.click();
            await expect(toggle).toHaveAttribute('aria-checked', 'true');
            expect(await game.storage(key)).toContain('true');
            game.expectNoErrors();
        });
    }

    test('유저 ID 복사', async ({ page, game }) => {
        await game.openLobby();
        await openSettings(page, game);

        await page.locator('#btn-copy-uid').click();
        await expect(page.locator('#system-popup')).toBeVisible();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(USER_ID);
        await page.locator('#btn-sys-confirm').click();
        await expect(page.locator('#system-popup')).toBeHidden();
        await expect(modal(page)).toBeVisible();
        game.expectNoErrors();
    });

    test('이름 수정: 취소, 같은 이름, 짧은 이름은 저장하지 않는다', async ({ page, game, backend }) => {
        await game.openLobby();
        await openSettings(page, game);
        const input = page.locator('#sys-popup-input');

        await page.locator('#btn-edit-name-settings').click();
        await expect(input).toHaveValue('테스터');
        for (const bad of ['테스터', 'a']) {
            await input.fill(bad);
            await page.locator('#btn-sys-confirm').click();
            await expect(page.locator('#sys-popup-error')).toBeVisible();
        }
        await page.locator('#btn-sys-cancel').click();
        await expect(page.locator('#system-popup')).toBeHidden();

        expect(backend.profile.player_name).toBe('테스터');
        await expect(page.locator('#user-name-display')).toHaveText('테스터');
        game.expectNoErrors();
    });

    test('이름 수정: 광고를 보면 바뀌고 리더보드에도 반영된다', async ({ page, game, backend }) => {
        await game.openLobby();
        await openSettings(page, game);

        await page.locator('#btn-edit-name-settings').click();
        await page.locator('#sys-popup-input').fill('바뀐이름');
        await page.locator('#btn-sys-confirm').click();
        await expect(page.locator('#sys-popup-msg')).toContainText('바뀐이름');
        await page.locator('#btn-sys-confirm').click();

        // 모의 광고(약 1초) 뒤 완료 안내
        await expect.poll(() => backend.profile.player_name).toBe('바뀐이름');
        await expect(page.locator('#system-popup')).toBeVisible();
        await page.locator('#btn-sys-confirm').click();
        await expect(page.locator('#user-name-display')).toHaveText('바뀐이름');

        await page.locator('#btn-settings-close').click();
        await expect(modal(page)).toBeHidden();
        await game.tap(LOBBY.leaderboard);
        await expect(page.locator('#my-rank-container')).toContainText('바뀐이름');
        game.expectNoErrors();
    });

    for (const [name, button, file] of [
        ['이용약관', '#btn-link-terms', 'terms'],
        ['개인정보처리방침', '#btn-link-privacy', 'privacy']
    ]) {
        test(`${name}을 열었다 닫으면 설정으로 돌아온다`, async ({ page, game }) => {
            await game.openLobby();
            await openSettings(page, game);

            await page.locator(button).click();
            const webview = page.locator('#webview-modal');
            await expect(webview).toBeVisible();
            await expect(page.locator('#webview-title')).toHaveText(name);
            await expect(page.locator('#webview-frame')).toHaveAttribute('src', new RegExp(file));
            const src = await page.locator('#webview-frame').getAttribute('src');
            expect((await page.request.get(new URL(src, page.url()).href)).ok()).toBe(true);

            await webview.click({ position: { x: 5, y: 5 } });
            await expect(webview).toBeHidden();
            await expect(modal(page)).toBeVisible();

            // 두 번째 열기도 동작한다
            await page.locator(button).click();
            await expect(webview).toBeVisible();
            game.expectNoErrors();
        });
    }

    test('닫기 버튼과 뒤로가기', async ({ page, game }) => {
        await game.openLobby();

        await openSettings(page, game);
        await page.locator('#btn-settings-close').click();
        await expect(modal(page)).toBeHidden();

        await openSettings(page, game);
        await page.evaluate(() => window.game.backButtonHandler.onBackPress(false));
        await expect(modal(page)).toBeHidden();
        game.expectNoErrors();
    });

    test('토스 환경에서는 약관·삭제 링크를 숨긴다', async ({ page, game }) => {
        await game.openLobby({ path: '/?platform=toss' });
        await openSettings(page, game);
        await expect(page.locator('.settings-legal-links')).toBeHidden();
    });
});

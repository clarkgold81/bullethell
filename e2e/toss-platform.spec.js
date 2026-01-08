import { test, expect } from '@playwright/test';

test.describe('TOSS Platform Integration', () => {
    test.beforeEach(async ({ page }) => {
        // TOSS 플랫폼 시뮬레이션을 위해 UserAgent 설정
        await page.addInitScript(() => {
            Object.defineProperty(navigator, 'userAgent', {
                value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 14_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.0.3 Mobile/15E148 Safari/604.1 Toss/5.0.0',
                configurable: true
            });
        });
        await page.goto('/');
    });

    test('토스 플랫폼에서는 초기 약관 동의 팝업이 나타나지 않아야 한다', async ({ page }) => {
        // 로딩 화면이 사라질 때까지 대기
        await page.waitForSelector('#loading-screen', { state: 'hidden', timeout: 10000 });

        // Consent Modal이 보이지 않아야 함
        const consentModal = page.locator('#consent-modal');
        await expect(consentModal).not.toBeVisible();
    });

    test('토스 플랫폼 설정창에서 이용약관 등의 링크가 보이지 않아야 한다', async ({ page }) => {
        await page.waitForSelector('#loading-screen', { state: 'hidden' });

        // 설정 버튼 클릭
        await page.click('#btn-settings');

        // 설정 팝업 대기
        const settingsModal = page.locator('#settings-modal');
        await expect(settingsModal).toBeVisible();

        // Legal Links (.settings-legal-links)가 숨겨져 있어야 함
        const legalLinks = page.locator('.settings-legal-links');
        await expect(legalLinks).not.toBeVisible();
    });

    test('토스 플랫폼 설정창에서 언어 변경 옵션이 제거되었어야 한다', async ({ page }) => {
        await page.waitForSelector('#loading-screen', { state: 'hidden' });
        await page.click('#btn-settings');

        // #language-section이 존재하지 않아야 함
        const langSection = page.locator('#language-section');
        await expect(langSection).not.toBeAttached();
    });
});

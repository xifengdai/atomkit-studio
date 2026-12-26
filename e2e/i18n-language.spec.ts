import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow } from './support/flows';

/**
 * Global zh-CN ⇄ en switch driven from Settings. The default language stays
 * zh-CN (all pre-existing flows depend on the Chinese UI); English mode must
 * affect the app shell, marketing-style pages and persisted preference.
 */
async function openLanguageSettings(page: Page): Promise<void> {
  await page.goto('/settings/account', { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('language-settings')).toBeVisible({ timeout: 30_000 });
}

test.describe('Global language switch (Settings)', () => {
  test('switches the whole app to English, persists across reload, and restores Chinese', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    // Fresh browser context defaults to zh-CN.
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-title-accent')).toHaveText('把一句业务想法，');
    await expect(page.locator('textarea[aria-label="应用需求描述"]')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');

    await openLanguageSettings(page);
    const zhButton = page.getByTestId('language-option-zh-CN');
    const enButton = page.getByTestId('language-option-en');
    await expect(zhButton).toHaveAttribute('aria-pressed', 'true');
    await expect(enButton).toHaveAttribute('aria-pressed', 'false');

    // Switch to English.
    await enButton.click();
    await expect(enButton).toHaveAttribute('aria-pressed', 'true');
    await expect(zhButton).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.evaluate(() => window.localStorage.getItem('atomkit.language'))).resolves.toBe('en');

    // Settings chrome itself is translated (strings owned by the core dictionary).
    await expect(page.getByTestId('language-settings')).toContainText(
      /Switch the language of the entire workspace/,
    );
    await expect(page.locator('.settings-page')).toContainText(/Real keys are never written/);
    await expect(page.locator('.settings-page')).toContainText(/no sign-up or login/i);

    // Persistence across a full reload.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('language-settings')).toBeVisible();
    await expect(page.getByTestId('language-option-en')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.settings-page')).toContainText(
      /Switch the language of the entire workspace/,
    );

    // Global effect outside Settings: shell chip + My Projects search chrome.
    await page.goto('/my-projects', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.workspace-chip')).toContainText('No-signup workspace');
    await expect(page.getByPlaceholder('搜索项目名称或需求')).toHaveCount(0);
    const search = page.locator('.resource-toolbar input[type="text"], .resource-toolbar input:not([type])').first();
    await expect(search).toBeVisible();
    await expect(search).toHaveAttribute('placeholder', /[A-Za-z]/);

    // Dashboard hero flips to the English copy.
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-title-accent')).toContainText(/Turn one business idea/i);
    await expect(page.locator('.dashboard-page, .page-container').first()).toContainText(
      /runnable, savable, publishable/i,
    );
    await expect(page.locator('textarea[aria-label="应用需求描述"]')).toHaveCount(0);

    // Switch back to Chinese from Settings.
    await openLanguageSettings(page);
    await page.getByTestId('language-option-zh-CN').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
    await expect(page.evaluate(() => window.localStorage.getItem('atomkit.language'))).resolves.toBe('zh-CN');
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.hero-title-accent')).toHaveText('把一句业务想法，');
    await expect(page.locator('textarea[aria-label="应用需求描述"]')).toBeVisible();

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('English Templates search finds cards by translated copy and keeps Chinese corpus', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('atomkit.language', 'en');
    });
    await page.goto('/templates', { waitUntil: 'domcontentloaded' });

    const search = page.getByRole('textbox', { name: /Search templates|搜索模板/i });
    await expect(search).toBeVisible();
    const cards = page.locator('.template-library-grid .template-library-card');
    await expect(cards.first()).toBeVisible();

    // Review regression: the visible English description contains "menu".
    await search.fill('menu');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Demo Cafe Booking');

    // The canonical Chinese corpus stays indexed in English mode too.
    await search.fill('菜单');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Demo Cafe Booking');

    // Translated tag-only word ("Agent negotiation" tag on the CRM card).
    await search.fill('negotiation');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Acme CRM');

    // No match renders the localized empty state.
    await search.fill('zzz-no-such-template');
    await expect(cards).toHaveCount(0);
    await expect(page.locator('.inline-empty')).toBeVisible();
  });

  test('language control stays usable at 390px without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openLanguageSettings(page);

    const languagePanel = page.getByTestId('language-settings');
    await expect(languagePanel).toBeVisible();
    await expect(page.getByTestId('language-option-zh-CN')).toBeVisible();
    await expect(page.getByTestId('language-option-en')).toBeVisible();

    await page.getByTestId('language-option-en').click();
    await expect(page.getByTestId('language-option-en')).toHaveAttribute('aria-pressed', 'true');
    await expect(languagePanel).toContainText(/Switch the language/);

    await expectNoHorizontalOverflow(page);
  });
});

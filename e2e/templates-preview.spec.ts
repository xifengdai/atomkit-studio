import { expect, test } from '@playwright/test';
import { uniqueSuffix } from './support/flows';

/**
 * Feature round: template cards must open a real, directly-browser-accessible
 * preview route (/templates/:templateId) backed by a stateless generated
 * AppSpec and the same interactive runtime used by real projects.
 */
test.describe('Direct template preview route', () => {
  test('loads /templates/crm directly in the browser with an interactive runtime', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    // Full document load (not client navigation): proves the SPA fallback and
    // shareable URL work on a fresh browser context.
    await page.goto('/templates/crm', { waitUntil: 'domcontentloaded' });

    const previewPage = page.getByTestId('template-preview-page');
    await expect(previewPage).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/\/templates\/crm$/);
    await expect(page.getByTestId('template-preview-back')).toBeVisible();
    await expect(page.getByTestId('template-preview-new-tab')).toHaveAttribute('href', '/templates/crm');

    // The stateless preview-spec call resolves and the real runtime mounts.
    const frame = page.getByTestId('template-preview-frame');
    await expect(frame).toBeVisible({ timeout: 30_000 });
    await expect(frame.locator('.app-runtime')).toBeVisible();
    await expect(frame.getByText(/Active contacts|活跃联系人|活跃客户/).first()).toBeVisible({ timeout: 20_000 });

    // Switch to the Customers runtime page and exercise the in-memory
    // template DataScope (create + table refresh) without a Project/Run.
    await frame.locator('.runtime-global-navbar-shell').getByRole('button', { name: /^(Customers|客户|客户管理)$/ }).first().click();
    const form = frame.locator('.record-form').first();
    await form.waitFor({ state: 'visible', timeout: 15_000 });

    const suffix = uniqueSuffix();
    const name = `Preview Reviewer ${suffix}`;
    await form.getByRole('textbox', { name: /full name|姓名|name/i }).first().fill(name);
    await form.getByRole('textbox', { name: /email|邮箱/i }).first().fill(`preview-${suffix}@example.com`);
    await form.getByRole('button', { name: /save customer|保存客户/i }).first().click();

    await expect(frame.getByRole('cell', { name }).first()).toBeVisible({ timeout: 15_000 });

    // Back control returns to the template library.
    await page.getByTestId('template-preview-back').click();
    await expect(page).toHaveURL(/\/templates$/);
    await expect(page.locator('.template-library-grid .template-library-card').first()).toBeVisible();

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('card/title/preview buttons navigate to the route and Use template prefills the Dashboard', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/templates', { waitUntil: 'domcontentloaded' });
    const cards = page.locator('.template-library-grid .template-library-card');
    await expect(cards.first()).toBeVisible();
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThanOrEqual(8);

    // Clicking the card title opens the preview route.
    await page.getByTestId('template-title-crm').click();
    await expect(page).toHaveURL(/\/templates\/crm$/);
    await expect(page.getByTestId('template-preview-frame')).toBeVisible({ timeout: 30_000 });

    // "Use this template" carries the prompt into the Dashboard composer.
    await page.getByTestId('template-preview-use').click();
    await expect(page).toHaveURL(/\/dashboard\?template=crm$/);
    const composer = page.locator('textarea[aria-label="应用需求描述"]');
    await expect(composer).toBeVisible({ timeout: 15_000 });
    await expect(composer).toHaveValue(/CRM/);

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('unknown template id renders the localized not-found state with a way back', async ({ page }) => {
    await page.goto('/templates/does-not-exist-xyz', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('没有找到这个模板')).toBeVisible();
    await expect(page.getByTestId('template-preview-back')).toBeVisible();
    await page.getByTestId('template-preview-back').click();
    await expect(page).toHaveURL(/\/templates$/);
  });
});

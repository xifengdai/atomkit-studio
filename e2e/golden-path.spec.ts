import { expect, test } from '@playwright/test';
import { createCustomer, expandWorkingProcess, expectCustomerRow, selectPreviewPage, uniqueSuffix } from './support/flows';

test.describe('reviewer golden path', () => {
  test('dashboard creates a working CRM, persists records, and applies a chat edit', async ({ page }) => {
    test.setTimeout(120_000);
    const suffix = uniqueSuffix();

    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /把一句业务想法/ })).toBeVisible();

    await page.getByRole('button', { name: '客户跟进 CRM' }).click();
    await page.getByRole('button', { name: /生成应用/ }).click();

    await page.waitForURL(/\/projects\/[a-z0-9]+(\?run=|$)/, { timeout: 30_000 });
    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page.locator('.preview-pane')).toBeVisible();
    await expect(page.locator('.runtime-hero h1').first()).toBeVisible({ timeout: 30_000 });

    await expect(page.locator('.provider-trigger')).toContainText(/Local Rule Agents|本地规则\s*Agent/);
    await expandWorkingProcess(page);
    await expect(page.getByRole('button', { name: /(?:Processed steps|处理步骤|已处理步骤|处理记录)[^0-9(（]*[(（]\s*[1-9]\d*\s*[)）]/ })).toBeVisible({ timeout: 30_000 });

    const customer = await createCustomer(page, suffix);
    await expectCustomerRow(page, customer.name);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page.locator('.preview-pane')).toBeVisible();
    await selectPreviewPage(page, 'Customers');
    await expectCustomerRow(page, customer.name);

    await page.getByLabel('向 Agent 发送消息').fill('把主题改成绿色，并把主标题改成 E2E CRM workspace');
    await page.locator('.chat-composer').getByRole('button', { name: /Send|发送/ }).click();

    await expect(page.locator('.runtime-hero h1').first()).toHaveText('E2E CRM workspace', { timeout: 45_000 });
    await expect(page.locator('.app-runtime').first()).toHaveCSS('--runtime-primary', '#059669');
    await expandWorkingProcess(page);
    await expect(page.getByRole('button', { name: /(?:Processed steps|处理步骤|已处理步骤|处理记录)[^0-9(（]*[(（]\s*[1-9]\d*\s*[)）]/ })).toBeVisible();
  });
});

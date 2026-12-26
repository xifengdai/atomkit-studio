import { expect, test } from '@playwright/test';
import {
  createCustomerOnCustomersPage,
  createReadyCrm,
  expectCustomerRow,
  selectPreviewPage,
  uniqueSlug,
  uniqueSuffix,
} from './support/flows';

test.describe('publish, public runtime, and remix', () => {
  test('publishes a real /p slug, uses public CRUD, and remixes into Studio', async ({ page, request }) => {
    test.setTimeout(150_000);
    const project = await createReadyCrm(request);
    const slug = uniqueSlug('review');
    const suffix = uniqueSuffix();

    await page.goto(`/projects/${project.projectId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page.locator('.preview-pane')).toBeVisible();

    await page.locator('.publish-trigger').click();
    const publishDialog = page.getByRole('dialog', { name: /Publish application|发布应用/ });
    await expect(publishDialog).toBeVisible();
    await expect(publishDialog.locator('.publish-check').first()).toBeVisible({ timeout: 30_000 });

    await publishDialog.getByPlaceholder('my-demo-app').fill(slug);
    await publishDialog.locator('.publish-footer').getByRole('button', { name: /^(Publish|发布)$/ }).click();

    const publicUrlInput = publishDialog.getByLabel('公开访问地址');
    await expect(publicUrlInput).toBeVisible({ timeout: 30_000 });
    await expect(publicUrlInput).toHaveValue(new RegExp(`/p/${slug}$`));

    await page.goto(`/p/${slug}`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Remix this app|Remix 这个应用|二次创作这个应用/ })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.app-runtime')).toBeVisible();

    await page.getByRole('navigation', { name: '应用导航' }).getByRole('button', { name: /^(Customers|客户|客户管理)$/, exact: false }).click();
    const customer = await createCustomerOnCustomersPage(page, suffix);
    await expectCustomerRow(page, customer.name);

    await page.getByRole('button', { name: /Remix this app|Remix 这个应用|二次创作这个应用/ }).click();
    await page.waitForURL(/\/(chat|projects)\/[a-z0-9]+/, { timeout: 30_000 });
    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page.locator('.preview-pane')).toBeVisible({ timeout: 30_000 });

    await selectPreviewPage(page, 'Customers');
    await expectCustomerRow(page, customer.name);
  });
});

import { expect, test } from '@playwright/test';
import { createReadyCrm, expectNoHorizontalOverflow, openStudio, uniqueSlug } from './support/flows';

test.describe('responsive and accessibility regression', () => {
  test.describe('mobile viewport', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('Studio panels, menus and standalone preview avoid mobile overflow', async ({ page, request }) => {
      const pageErrors: Error[] = [];
      page.on('pageerror', (error) => pageErrors.push(error));

      const project = await createReadyCrm(request);
      await openStudio(page, project.projectId, project.runId);

      const topBar = page.locator('.studio-topbar');
      await expect(page.locator('.chat-panel')).toBeVisible();
      await expect(page.locator('.chat-message').first()).toBeVisible();
      await expect(page.locator('.working-process')).toBeVisible();
      await expect(topBar.getByRole('link', { name: /AtomKit/ })).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await expect(topBar.getByRole('button', { name: /Share — Copy Studio link|分享.*复制 Studio 链接|复制 Studio 链接/ })).toBeVisible();
      await expect(topBar.getByRole('button', { name: /Provider status and settings|提供商状态|Provider 状态/ })).toBeVisible();
      await expect(topBar.getByRole('button', { name: /^Follow (on|off)|跟随 Agent/ })).toBeVisible();
      await expect(page.locator('.topbar-action.upgrade')).toBeHidden();

      await topBar.getByRole('button', { name: /^(Code|代码)$/ }).click();
      await expect(page.locator('.code-workspace')).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await topBar.getByRole('button', { name: /^(Data|数据)$/ }).click();
      await expect(page.locator('.data-panel')).toBeVisible();
      await expect(page.locator('.data-panel .entity-table-shell')).toBeVisible();
      await expectNoHorizontalOverflow(page);

      await topBar.getByRole('button', { name: /^(Preview|预览)$/ }).click();
      await expect(page.locator('.preview-pane')).toBeVisible();

      await topBar.getByRole('button', { name: /^(More actions|更多操作)$/ }).click();
      const moreMenu = page.locator('.topbar-menu');
      await expect(moreMenu).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await topBar.getByRole('button', { name: /^(More actions|更多操作)$/ }).click();
      await expect(moreMenu).toBeHidden();

      await topBar.getByRole('button', { name: /Provider status and settings|提供商状态|Provider 状态/ }).click();
      const providerDialog = page.getByRole('dialog', { name: /Provider and usage|Provider 与用量|提供商与用量/ });
      await expect(providerDialog).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await providerDialog.getByRole('button', { name: /^(Close|关闭)$/ }).first().click();
      await expect(providerDialog).toBeHidden();

      await topBar.getByRole('button', { name: /^(Publish|发布)$/ }).click();
      const publishDialog = page.getByRole('dialog', { name: /Publish application|发布应用/ });
      await expect(publishDialog).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await publishDialog.getByRole('button', { name: /^(Close|关闭)$/ }).first().click();
      await expect(publishDialog).toBeHidden();

      await page.goto(`/preview/${project.projectId}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.standalone-preview')).toBeVisible();
      await expect(page.locator('.app-runtime')).toBeVisible();
      await expectNoHorizontalOverflow(page);
      expect(pageErrors, pageErrors.map((error) => error.stack ?? error.message).join('\n')).toEqual([]);
    });

    test('public remix bar wraps without horizontal page overflow', async ({ page, request }) => {
      const project = await createReadyCrm(request);
      const slug = uniqueSlug('mobile');
      const publishResponse = await request.post(`/api/projects/${project.projectId}/publish`, {
        data: { slug },
      });
      expect(publishResponse.ok(), await publishResponse.text()).toBe(true);

      await page.goto(`/p/${slug}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('.app-runtime')).toBeVisible();
      await expect(page.getByRole('button', { name: /Remix this app|Remix 这个应用|二次创作这个应用/ })).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });
  });

  test('settings form controls expose accessible names', async ({ page }) => {
    await page.goto('/settings/account', { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('combobox', { name: /^(Preset|预设)$/ })).toBeVisible();
    await expect(page.getByRole('combobox', { name: /^(Kind|类型|Provider 类型)$/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Base URL|基础 URL/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^(Model|模型)$/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Ephemeral API Key|临时 API Key/ })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /显式记住 Key/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Display name|显示名称|展示名称|本地评审员名称/ })).toBeVisible();
  });
});

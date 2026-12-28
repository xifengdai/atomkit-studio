import { expect, test } from '@playwright/test';
import { createProjectViaApi, waitForRun } from './support/flows';

/**
 * A newly generated task app must start empty. User-created tasks must survive
 * a status edit and a full page reload (the records live in the database, not
 * in in-memory seed state that gets recreated on every page load).
 */
test.describe('New task project starts empty and keeps user data', () => {
  test('shows zero tasks, then persists a task marked completed across refresh', async ({ page, request }) => {
    test.setTimeout(120_000);
    const created = await createProjectViaApi(request, {
      prompt: '做一个最简单的待办清单，初始为空，支持新增、完成、删除和刷新后保留数据。',
    });
    const run = await waitForRun(request, created.runId, ['succeeded', 'failed', 'stopped'], 90_000);
    expect(run.status, run.error ?? 'task generation failed').toBe('succeeded');

    const specResponse = await request.get(`/api/projects/${created.projectId}/working-spec`);
    expect(specResponse.status()).toBe(200);
    const specPayload = await specResponse.json();
    const entityName: string = specPayload.data?.spec?.entities?.[0]?.name ?? 'Task';

    const initialRecords = await request.get(`/api/projects/${created.projectId}/data/${entityName}`);
    expect(initialRecords.status()).toBe(200);
    const initialPayload = await initialRecords.json();
    expect(initialPayload.data).toEqual([]);

    await page.goto(`/preview/${created.projectId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.app-runtime')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.entity-table-count')).toContainText(/0 条记录|0 records/);
    await expect(page.locator('.runtime-table-state')).toContainText(/暂无数据|No data yet/);

    const title = `E2E 待办 ${Date.now().toString(36)}`;
    const form = page.locator('.record-form').first();
    await form.locator('input').first().fill(title);
    await form.getByRole('button', { name: /添加任务|Add task|添加|Add/i }).first().click();
    await expect(form.locator('.runtime-feedback-success')).toBeVisible({ timeout: 15_000 });

    const row = page.locator('.runtime-table tbody tr').filter({ hasText: title }).first();
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.getByRole('button', { name: /编辑|Edit/ }).first().click();

    const dialog = page.getByRole('dialog').last();
    await expect(dialog).toBeVisible();
    const statusSelect = dialog.locator('select').first();
    if (await statusSelect.count() > 0) {
      await statusSelect.selectOption({ label: '已完成' });
    } else {
      await dialog.getByRole('checkbox').first().check();
    }
    await dialog.getByRole('button', { name: /^保存$|^Save$/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(row).toContainText(/已完成|Done|是|Yes/);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.app-runtime')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.entity-table-count')).toContainText(/1 条记录|1 record/);
    const refreshedRow = page.locator('.runtime-table tbody tr').filter({ hasText: title }).first();
    await expect(refreshedRow).toContainText(title);
    await expect(refreshedRow).toContainText(/已完成|Done|是|Yes/);
  });
});

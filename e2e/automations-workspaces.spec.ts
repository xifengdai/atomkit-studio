import { expect, test, type Page } from '@playwright/test';
import { createProjectViaApi, uniqueSuffix } from './support/flows';

/**
 * Feature round:
 * 1. Automations are created manually in a screenshot-faithful modal, persisted
 *    on the server, editable, and executed by the REAL backend scheduler/run
 *    pipeline (run-now creates a real Project + Agent Run; no simulated text).
 * 2. The AppShell left rail hosts the multi-workspace switcher: create several
 *    workspaces, bind agent mode/model/Agents, persist the selection, and delete.
 *    (The redundant Dashboard top "current workspace" bar was removed per feedback;
 *    the rail chip keeps the same menu and manager modal.)
 */

async function openCreateModal(page: Page): Promise<void> {
  await page.goto('/automations', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('create-automation-button').waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByTestId('create-automation-button').click();
  await expect(page.getByTestId('automation-modal')).toBeVisible();
}

async function fillTask(page: Page, task: string): Promise<void> {
  const input = page.getByTestId('automation-task-input');
  await input.waitFor({ state: 'visible' });
  await input.fill(task);
}

async function submitAndGetAutomationId(page: Page, marker: string): Promise<string> {
  const responsePromise = page.waitForResponse(
    (response) => response.url().includes('/api/automations') && response.request().method() === 'POST',
    { timeout: 30_000 },
  );
  await page.getByTestId('automation-submit').click();
  const response = await responsePromise;
  expect(response.status(), `POST /api/automations -> ${response.status()}`).toBe(201);

  const row = page.locator('article[data-testid^="automation-row-"]').filter({ hasText: marker });
  await row.waitFor({ state: 'visible', timeout: 20_000 });
  const testId = await row.getAttribute('data-testid');
  return testId!.replace('automation-row-', '');
}

async function expectRunSucceeded(page: Page, automationId: string, timeoutMs = 150_000) {
  const history = page.getByTestId(`automation-runs-${automationId}`);
  await expect(history).toBeVisible();
  const runRow = history.getByTestId('automation-run-row').first();
  await expect(runRow).toHaveAttribute('data-run-status', 'succeeded', { timeout: timeoutMs });
  await expect(runRow.locator('.automation-run-link')).toBeVisible();
  return runRow;
}

test.describe('Multi-workspace switching and binding', () => {
  test('creates a workspace from the Dashboard, persists selection, edits bindings and deletes', async ({ page, request }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });

    // Open the workspace menu from the AppShell rail switcher and enter manager.
    const chip = page.getByTestId('workspace-chip');
    await expect(chip).toBeVisible();
    await chip.click();
    await page.getByTestId('workspace-menu').waitFor({ state: 'visible' });
    await page.getByTestId('manage-workspaces-button').click();
    const manager = page.getByTestId('workspace-manager-modal');
    await expect(manager).toBeVisible();

    const suffix = uniqueSuffix();
    const workspaceName = `E2E 团队工作区 ${suffix}`;

    const createResponse = page.waitForResponse(
      (response) => response.url().endsWith('/api/workspaces') && response.request().method() === 'POST',
    );
    await page.getByTestId('workspace-name-input').fill(workspaceName);
    await page.getByTestId('workspace-agent-mode').selectOption('solo');
    await page.getByTestId('workspace-model-input').fill('e2e-deterministic-model');
    await page.getByTestId('workspace-agent-mike').check();
    await page.getByTestId('workspace-save-button').click();
    const created = await createResponse;
    expect(created.status()).toBe(201);
    const createdBody = await created.json();
    const workspaceId: string = createdBody.data.id;

    // Manager switches into edit state for the new workspace; list row exists.
    await expect(page.getByTestId(`workspace-edit-${workspaceId}`)).toBeVisible();
    await expect(page.getByTestId('workspace-name-input')).toHaveValue(workspaceName);

    // Backend persisted the binding.
    const stored = await request.get(`/api/workspaces/${workspaceId}`);
    expect(stored.status()).toBe(200);
    const storedBody = await stored.json();
    expect(storedBody.data).toMatchObject({
      id: workspaceId,
      name: workspaceName,
      agentMode: 'solo',
      model: 'e2e-deterministic-model',
      enabledAgents: ['mike'],
    });

    // Close the manager: the Dashboard switcher now shows the new workspace.
    await page.locator('.modal-footer .btn-secondary').first().click();
    await expect(manager).toBeHidden();
    await expect(chip.locator('strong')).toHaveText(workspaceName);

    // Selection survives a full reload via localStorage.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(chip.locator('strong')).toHaveText(workspaceName);
    expect(await page.evaluate(() => window.localStorage.getItem('atomkit.workspaceId'))).toBe(workspaceId);

    // Edit the binding: team mode + a second agent.
    await chip.click();
    await page.getByTestId('manage-workspaces-button').click();
    await page.getByTestId(`workspace-edit-${workspaceId}`).click();
    await expect(page.getByTestId('workspace-name-input')).toHaveValue(workspaceName);
    await page.getByTestId('workspace-agent-mode').selectOption('team');
    await page.getByTestId('workspace-agent-emma').check();

    const patchResponse = page.waitForResponse(
      (response) => response.url().includes(`/api/workspaces/${workspaceId}`) && response.request().method() === 'PATCH',
    );
    await page.getByTestId('workspace-save-button').click();
    expect((await patchResponse).status()).toBe(200);

    const updated = await (await request.get(`/api/workspaces/${workspaceId}`)).json();
    expect(updated.data.agentMode).toBe('team');
    expect(updated.data.enabledAgents.sort()).toEqual(['emma', 'mike']);

    // Delete through the UI; selection falls back to the protected local workspace.
    page.once('dialog', (dialog) => void dialog.accept());
    const deleteResponse = page.waitForResponse(
      (response) => response.url().includes(`/api/workspaces/${workspaceId}`) && response.request().method() === 'DELETE',
    );
    await page.getByTestId(`workspace-delete-${workspaceId}`).click();
    expect((await deleteResponse).status()).toBe(200);
    await expect(page.getByTestId(`workspace-edit-${workspaceId}`)).toBeHidden();

    await page.locator('.modal-footer .btn-secondary').first().click();
    await expect(chip.locator('strong')).toHaveText(/Local Demo|本地演示工作区/);
    expect(await page.evaluate(() => window.localStorage.getItem('atomkit.workspaceId'))).toBe('local');

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });
});

test.describe('Manual Automations with real execution', () => {
  test('creates, edits, toggles, runs for real, deep-links and deletes a new-chat automation', async ({ page, request }) => {
    test.setTimeout(240_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    const marker = `e2eauto${uniqueSuffix()}`;
    const task = `${marker} 请创建一个客户跟进 CRM，包含联系人、商机和状态看板`;

    await openCreateModal(page);

    // Screenshot contract: Create stays disabled until the task is valid.
    await expect(page.getByTestId('automation-submit')).toBeDisabled();
    // Fresh context defaults to zh-CN, so the screenshot's English copy is not rendered.
    await expect(page.locator('#automation-task-input')).toHaveAttribute('placeholder', '描述要运行的任务。');
    for (const label of ['任务', '运行位置', '创建新会话', '使用已有会话', '计划', '频率', '自定义', '重复', '每隔', '时间', '时区', '通知', '重要更新']) {
      await expect(page.getByTestId('automation-modal')).toContainText(label);
    }
    await expect(page.getByTestId('automation-scope-new')).toHaveAttribute('aria-checked', 'true');

    // Interval stepper clamps and updates the numeric value.
    await page.getByTestId('automation-interval-inc').click();
    await expect(page.getByTestId('automation-interval')).toHaveValue('2');
    await page.getByTestId('automation-interval-dec').click();
    await expect(page.getByTestId('automation-interval')).toHaveValue('1');

    await fillTask(page, task);
    await expect(page.getByTestId('automation-submit')).toBeEnabled();

    const automationId = await submitAndGetAutomationId(page, marker);
    expect(automationId).toBeTruthy();

    // Server persisted the schedule contract.
    const created = await (await request.get(`/api/automations/${automationId}`)).json();
    expect(created.data).toMatchObject({
      id: automationId,
      workspaceId: 'local',
      runScope: 'new_chat',
      repeatUnit: 'daily',
      intervalValue: 1,
      timeOfDay: '09:00',
      timezone: 'Asia/Shanghai',
      enabled: true,
    });
    expect(created.data.nextRunAt).toBeTruthy();

    // Edit mode reuses the modal prefilled, and PATCH persists changes.
    await page.getByTestId(`edit-automation-${automationId}`).click();
    await expect(page.getByTestId('automation-modal')).toBeVisible();
    await expect(page.getByTestId('automation-task-input')).toHaveValue(task);
    await expect(page.getByTestId('automation-submit')).toHaveText('保存修改');

    const editedTask = `${marker} 请创建一个客户跟进 CRM，包含联系人、商机、状态看板和今日跟进提醒`;
    await page.getByTestId('automation-task-input').fill(editedTask);
    await page.getByTestId('automation-time').fill('07:45');

    const patchResponse = page.waitForResponse(
      (response) => response.url().includes(`/api/automations/${automationId}`) && response.request().method() === 'PATCH',
    );
    await page.getByTestId('automation-submit').click();
    expect((await patchResponse).status()).toBe(200);
    await expect(page.getByTestId('automation-modal')).toBeHidden();

    const edited = await (await request.get(`/api/automations/${automationId}`)).json();
    expect(edited.data.task).toBe(editedTask);
    expect(edited.data.timeOfDay).toBe('07:45');

    // Toggle enabled → paused → enabled through the real PATCH endpoint.
    const row = page.locator(`article[data-testid="automation-row-${automationId}"]`);
    const toggleResponse1 = page.waitForResponse(
      (response) => response.url().includes(`/api/automations/${automationId}`) && response.request().method() === 'PATCH',
    );
    await page.getByTestId(`toggle-automation-${automationId}`).click();
    expect((await toggleResponse1).status()).toBe(200);
    await expect(row).toContainText('已暂停');

    const toggleResponse2 = page.waitForResponse(
      (response) => response.url().includes(`/api/automations/${automationId}`) && response.request().method() === 'PATCH',
    );
    await page.getByTestId(`toggle-automation-${automationId}`).click();
    expect((await toggleResponse2).status()).toBe(200);
    await expect(row).toContainText('已启用');

    // Real execution via run-now: backend creates Project + Agent Run.
    const runNowResponse = page.waitForResponse(
      (response) => response.url().includes(`/api/automations/${automationId}/run-now`) && response.request().method() === 'POST',
    );
    await page.getByTestId(`run-automation-${automationId}`).click();
    const runNow = await runNowResponse;
    expect(runNow.status()).toBe(202);

    const runRow = await expectRunSucceeded(page, automationId);
    const linkHref = await runRow.locator('.automation-run-link').getAttribute('href');
    expect(linkHref).toMatch(/^\/projects\/[^/?]+\?run=.+/);

    // The deep link opens the actual produced project/run.
    await runRow.locator('.automation-run-link').click();
    await expect(page).toHaveURL(/\/projects\/[^/?]+\?run=.+/, { timeout: 30_000 });
    await expect(page.locator('.studio-page')).toBeVisible({ timeout: 30_000 });

    // Back to Automations and delete through the UI (cascades run history).
    await page.goto('/automations', { waitUntil: 'domcontentloaded' });
    await page.getByTestId(`automation-row-${automationId}`).waitFor({ state: 'visible' });
    page.once('dialog', (dialog) => void dialog.accept());
    const deleteResponse = page.waitForResponse(
      (response) => response.url().includes(`/api/automations/${automationId}`) && response.request().method() === 'DELETE',
    );
    await page.getByTestId(`delete-automation-${automationId}`).click();
    expect((await deleteResponse).status()).toBe(200);
    await expect(page.getByTestId(`automation-row-${automationId}`)).toBeHidden();

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });

  test('existing-chat automation runs inside the selected real project', async ({ page, request }) => {
    test.setTimeout(240_000);
    const pageErrors: string[] = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));

    // A real target chat created through the API (same DB the UI reads).
    const project = await createProjectViaApi(request, {
      prompt: 'E2E automation target: a warm cafe booking page with menu and reservation form.',
      templateId: 'cafe',
    });

    const marker = `e2eexist${uniqueSuffix()}`;
    await openCreateModal(page);
    await fillTask(page, `${marker} 在现有应用里增加一个周末特惠横幅区块`);

    await page.getByTestId('automation-scope-existing').click();
    await expect(page.getByTestId('automation-scope-existing')).toHaveAttribute('aria-checked', 'true');
    const chatSelect = page.getByTestId('automation-chat-select');
    await expect(chatSelect).toBeEnabled();
    await chatSelect.selectOption(project.projectId);

    const automationId = await submitAndGetAutomationId(page, marker);

    const stored = await (await request.get(`/api/automations/${automationId}`)).json();
    expect(stored.data).toMatchObject({ runScope: 'existing_chat', projectId: project.projectId });

    // Execute for real and verify the run lands in the selected project.
    await page.getByTestId(`run-automation-${automationId}`).click();
    const runRow = await expectRunSucceeded(page, automationId);
    const linkHref = await runRow.locator('.automation-run-link').getAttribute('href');
    expect(linkHref).toContain(`/projects/${project.projectId}`);

    // Cleanup via API (UI delete is covered by the new-chat test).
    const deleted = await request.delete(`/api/automations/${automationId}`);
    expect(deleted.status()).toBe(200);

    expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
  });
});

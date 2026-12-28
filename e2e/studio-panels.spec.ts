import { expect, test } from '@playwright/test';
import { createReadyCrm, openStudio, sendMessageAndWait, waitForRun } from './support/flows';

interface Envelope<T> {
  success: boolean;
  data: T;
}

interface VersionRow {
  id: string;
  versionNumber: number;
  source: string;
}

interface QueueRow {
  id: string;
  content: string;
  status: string;
}

test.describe('Studio workspaces', () => {
  test('code workspace searches artifacts, opens tabs, copies, and exports JSON', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createReadyCrm(request);
    await openStudio(page, project.projectId, project.runId);

    await page.getByRole('button', { name: /^(Code|代码)$/ }).click();
    await expect(page.locator('.code-workspace')).toBeVisible();
    await expect(page.locator('.file-tree-row.file').first()).toBeVisible();

    await page.getByLabel('搜索文件').fill('api-contract');
    const contractFile = page.locator('.file-tree-row.file', { hasText: 'api-contract.json' }).first();
    await expect(contractFile).toBeVisible();
    await contractFile.click();

    await expect(page.getByRole('tab', { name: /api-contract\.json/ })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: /^(Copy|复制)$/ }).click();
    await expect(page.getByRole('button', { name: /Copied|已复制/ })).toBeVisible();

    await page.getByRole('button', { name: '关闭 api-contract.json' }).click();
    await expect(page.getByRole('tab', { name: /api-contract\.json/ })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: /app\.spec\.json/ })).toHaveAttribute('aria-selected', 'true');

    const closeAppSpec = page.getByRole('button', { name: '关闭 app.spec.json' });
    await closeAppSpec.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.code-empty-state')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Export JSON|导出 JSON/ }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.json$/);
  });

  test('visual editor persists a semantic block style patch', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createReadyCrm(request);
    await openStudio(page, project.projectId, project.runId);

    await page.getByRole('button', { name: /^(Visual|视觉编辑|可视化编辑|样式)$/ }).click();
    const hero = page.locator('.preview-frame [data-block-id="hero_home"]').first();
    await hero.waitFor({ state: 'visible' });
    await hero.click();

    const styleDialog = page.getByRole('dialog', { name: '元素样式' });
    await expect(styleDialog).toBeVisible();

    const savePromise = page.waitForResponse((response) =>
      response.request().method() === 'PUT'
      && response.url().includes(`/api/projects/${project.projectId}/working-spec`),
    );
    await styleDialog.getByLabel('背景颜色').fill('#e0f2fe');
    const saveResponse = await savePromise;
    expect(saveResponse.ok()).toBe(true);

    const specResponse = await request.get(`/api/projects/${project.projectId}/working-spec`);
    const specBody = await specResponse.json() as Envelope<{ spec: { visualOverrides?: Record<string, { background?: string }> } }>;
    expect(specBody.data.spec.visualOverrides?.hero_home?.background).toBe('#e0f2fe');
  });

  test('history shows descriptions and non-destructive restore creates a new version', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createReadyCrm(request);
    await sendMessageAndWait(
      request,
      project.projectId,
      '把主题改成蓝色，并把主标题改成 History Restore E2E',
    );

    await page.goto(`/projects/${project.projectId}?block=History`, { waitUntil: 'domcontentloaded' });
    const drawer = page.getByRole('dialog', { name: /Version history|版本历史|历史版本/ });
    await expect(drawer).toBeVisible();
    await page.locator('.version-card').first().waitFor({ state: 'visible' });

    const initialCountResponse = await request.get(`/api/projects/${project.projectId}/versions`);
    const initialCountBody = await initialCountResponse.json() as Envelope<VersionRow[]>;
    expect(initialCountBody.data.length).toBeGreaterThanOrEqual(2);

    page.once('dialog', (dialog) => void dialog.accept());
    const restoreResponsePromise = page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/projects/${project.projectId}/versions/`)
      && response.url().includes('/restore'),
    );
    await page.locator('.version-card').nth(1).getByRole('button', { name: /^Restore$|恢复|还原/ }).click();
    const restoreResponse = await restoreResponsePromise;
    expect(restoreResponse.ok()).toBe(true);

    await expect.poll(async () => {
      const response = await request.get(`/api/projects/${project.projectId}/versions`);
      const body = await response.json() as Envelope<VersionRow[]>;
      return body.data.length;
    }, { timeout: 20_000 }).toBeGreaterThan(initialCountBody.data.length);
  });

  test('chat restores agent run history and answers progress questions without creating a version', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createReadyCrm(request);
    const secondRunId = await sendMessageAndWait(
      request,
      project.projectId,
      '把主题改成绿色，并把主标题改成 Chat History E2E',
    );
    await openStudio(page, project.projectId, secondRunId);

    const transcript = page.locator('.message-list');
    const runSummary = transcript.locator('.chat-message.agent-chat-message').filter({
      hasText: 'Agent 团队已完成本次处理',
    }).first();
    await expect(runSummary).toBeVisible({ timeout: 30_000 });
    const processButton = runSummary.getByRole('button', { name: /查看该 Run 的 Agent 过程/ });
    await expect(processButton).toBeVisible();

    const eventRequests: string[] = [];
    page.on('request', (requestEvent) => {
      const url = requestEvent.url();
      if (url.includes(`/api/runs/${project.runId}/events`)) eventRequests.push(url);
    });
    const terminalEventsResponsePromise = page.waitForResponse((response) =>
      response.url().includes(`/api/runs/${project.runId}/events`)
      && response.request().method() === 'GET'
      && (response.request().headers().accept ?? '').includes('application/json'),
    );
    await processButton.click();

    const terminalEventsResponse = await terminalEventsResponsePromise;
    expect(terminalEventsResponse.ok()).toBe(true);
    await expect(page).toHaveURL(new RegExp(`run=${project.runId}`));
    await expect(page.locator('.working-process')).toBeVisible();
    await expect(page.locator('.process-event').first()).toBeVisible({ timeout: 15_000 });
    expect(eventRequests.some((url) => url.includes('live=true'))).toBe(false);
    expect(eventRequests.some((url) => !url.includes('live=true'))).toBe(true);

    const versionsBeforeResponse = await request.get(`/api/projects/${project.projectId}/versions`);
    const versionsBefore = await versionsBeforeResponse.json() as Envelope<VersionRow[]>;
    const runsBeforeResponse = await request.get(`/api/projects/${project.projectId}/runs`);
    const runsBefore = await runsBeforeResponse.json() as Envelope<Array<{ id: string }>>;

    const progressResponsePromise = page.waitForResponse((response) =>
      response.request().method() === 'POST'
      && response.url().includes(`/api/projects/${project.projectId}/messages`),
    );
    await page.getByLabel('向 Agent 发送消息').fill('当前进度');
    await page.locator('.chat-composer').getByRole('button', { name: /^Send$|^发送$/ }).click();

    const progressResponse = await progressResponsePromise;
    expect(progressResponse.status()).toBe(200);
    const progressBody = await progressResponse.json() as Envelope<{ progress: boolean }>;
    expect(progressBody.data.progress).toBe(true);

    const progressMessage = transcript.locator('.chat-message.agent-chat-message').filter({
      hasText: '只读状态查询',
    }).last();
    await expect(progressMessage).toBeVisible({ timeout: 15_000 });
    await expect(progressMessage).toContainText('当前版本');

    const versionsAfterResponse = await request.get(`/api/projects/${project.projectId}/versions`);
    const versionsAfter = await versionsAfterResponse.json() as Envelope<VersionRow[]>;
    expect(versionsAfter.data).toHaveLength(versionsBefore.data.length);

    const runsAfterResponse = await request.get(`/api/projects/${project.projectId}/runs`);
    const runsAfter = await runsAfterResponse.json() as Envelope<Array<{ id: string }>>;
    expect(runsAfter.data).toHaveLength(runsBefore.data.length);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page.locator('.message-list .chat-message.agent-chat-message').filter({ hasText: '只读状态查询' })).toBeVisible();
    await expect(page.locator('.message-list .chat-message.agent-chat-message').filter({ hasText: 'Agent 团队已完成本次处理' }).first()).toBeVisible();
  });

  test('keeps live-run controls and return banner while inspecting a historical run', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createReadyCrm(request);

    const guidedResponse = await request.post(`/api/projects/${project.projectId}/messages`, {
      data: { content: '把主题改成绿色', guided: true },
    });
    const guidedBody = await guidedResponse.json() as Envelope<{ run: { id: string; status: string } }>;
    expect(guidedResponse.status(), JSON.stringify(guidedBody)).toBe(201);
    const liveRunId = guidedBody.data.run.id;
    await waitForRun(request, liveRunId, ['awaiting_approval']);

    await openStudio(page, project.projectId, project.runId);
    const returnToLiveButton = page.getByRole('button', { name: /返回正在执行的 Run/ });
    await expect(returnToLiveButton).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.chat-composer').getByRole('button', { name: /^Stop$|^停止$/ })).toBeVisible();

    await returnToLiveButton.click();
    await expect(page).toHaveURL(new RegExp(`run=${liveRunId}`));

    const questionCard = page.locator('.question-card').first();
    await expect(questionCard).toBeVisible();
    await questionCard.getByText(/Use recommended scope|使用推荐(?:的)?范围|采用建议范围/, { exact: false }).click();
    await questionCard.getByRole('button', { name: /Submit answers|提交答案/ }).click();
    await waitForRun(request, liveRunId, ['succeeded'], 60_000);
  });

  test('recovers from an unknown run deep link without polling the missing run forever', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createReadyCrm(request);
    const missingRunId = 'missing-run-e2e';
    const missingRunRequests: string[] = [];
    page.on('request', (requestEvent) => {
      if (requestEvent.url().includes(`/api/runs/${missingRunId}`)) missingRunRequests.push(requestEvent.url());
    });

    await page.goto(`/projects/${project.projectId}?block=Preview&run=${missingRunId}`, {
      waitUntil: 'domcontentloaded',
    });

    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page).not.toHaveURL(new RegExp(`run=${missingRunId}`));
    await expect(page.locator('.working-process')).toBeVisible();
    await expect(page.locator('.working-process')).toHaveClass(/collapsed/);
    await page.locator('.working-process .process-header > button').click();
    await expect(page.locator('.working-process')).not.toHaveClass(/collapsed/);
    await expect(page.locator('.process-event').first()).toBeVisible({ timeout: 15_000 });

    await page.waitForTimeout(2_600);
    expect(missingRunRequests).toHaveLength(1);
  });

  test('queue dock hydrates paused state and supports edit, delete, resume and drain', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createReadyCrm(request);

    const pauseResponse = await request.post(`/api/projects/${project.projectId}/queue/pause`);
    expect(pauseResponse.ok()).toBe(true);
    const firstResponse = await request.post(`/api/projects/${project.projectId}/queue`, {
      data: { content: 'E2E queued alpha' },
    });
    const secondResponse = await request.post(`/api/projects/${project.projectId}/queue`, {
      data: { content: 'E2E queued beta' },
    });
    expect(firstResponse.ok()).toBe(true);
    expect(secondResponse.ok()).toBe(true);

    await openStudio(page, project.projectId);
    const dock = page.locator('.queue-dock');
    await expect(dock).toBeVisible();
    await expect(dock.locator('.queue-paused-label')).toHaveText(/Paused|已暂停/);

    const alpha = dock.locator('.queue-item', { hasText: 'E2E queued alpha' }).first();
    const beta = dock.locator('.queue-item', { hasText: 'E2E queued beta' }).first();
    await expect(alpha).toBeVisible();
    await expect(beta).toBeVisible();

    await alpha.getByRole('button', { name: '编辑队列项' }).click();
    await alpha.locator('textarea').fill('E2E queued alpha edited');
    await alpha.getByRole('button', { name: '保存' }).click();
    await expect(alpha).toContainText('E2E queued alpha edited');

    const queueAfterEditResponse = await request.get(`/api/projects/${project.projectId}/queue`);
    const queueAfterEdit = await queueAfterEditResponse.json() as Envelope<QueueRow[]>;
    expect(queueAfterEdit.data.some((item) => item.content === 'E2E queued alpha edited')).toBe(true);

    await beta.getByRole('button', { name: '删除队列项' }).click();
    await expect(beta).toHaveCount(0);

    await page.getByRole('button', { name: '恢复队列' }).click();
    await expect.poll(async () => {
      const response = await request.get(`/api/projects/${project.projectId}`);
      const body = await response.json() as Envelope<{ queuePaused: boolean }>;
      return body.data.queuePaused;
    }, { timeout: 15_000 }).toBe(false);

    await expect.poll(async () => {
      const response = await request.get(`/api/projects/${project.projectId}/queue`);
      const body = await response.json() as Envelope<QueueRow[]>;
      return body.data.length;
    }, { timeout: 45_000 }).toBe(0);
  });

  test('quick prompt chips expose scroll arrows when overflowing', async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    const project = await createReadyCrm(request);
    await openStudio(page, project.projectId, project.runId);

    const shell = page.locator('.quick-prompts-shell');
    const scroller = page.locator('.quick-prompts');
    await expect(shell).toBeVisible({ timeout: 30_000 });
    const geometry = await scroller.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      scrollLeft: element.scrollLeft,
    }));
    expect(geometry.scrollWidth).toBeGreaterThan(geometry.clientWidth);

    const rightArrow = shell.getByRole('button', { name: /向右查看更多快捷指令|Show more quick prompts/ });
    const leftArrow = shell.getByRole('button', { name: /向左查看更多快捷指令|Show earlier quick prompts/ });
    await expect(rightArrow).toBeVisible();
    await expect(leftArrow).toHaveCount(0);

    await rightArrow.click();
    await expect.poll(async () => scroller.evaluate((element) => element.scrollLeft)).toBeGreaterThan(1);
    await expect(leftArrow).toBeVisible();

    await scroller.evaluate((element) => { element.scrollLeft = element.scrollWidth; });
    await expect(rightArrow).toHaveCount(0);
    await leftArrow.click();
    await expect.poll(async () => scroller.evaluate((element) => element.scrollLeft)).toBeLessThan(geometry.scrollWidth - geometry.clientWidth);
  });

  test('Working Process stays pinned while chat scrolls and process links focus the run', async ({ page, request }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 720 });
    const project = await createReadyCrm(request);
    const secondRunId = await sendMessageAndWait(request, project.projectId, '把主题色改成绿色');
    await openStudio(page, project.projectId, secondRunId);

    const initialSummary = page.locator('.message-list .chat-message.agent-chat-message').filter({
      hasText: 'Agent 团队已完成本次处理',
    }).first();
    const initialProcessButton = initialSummary.getByRole('button', { name: /查看该 Run 的 Agent 过程/ });
    await expect(initialProcessButton).toBeVisible({ timeout: 30_000 });
    // Entering the project defaults the Working Process panel to collapsed.
    await expect(page.locator('.working-process')).toHaveClass(/collapsed/);
    await expect(page.locator('.working-process .process-header > button')).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.working-process .process-body')).toHaveCount(0);
    await initialProcessButton.click();
    await expect(page).toHaveURL(new RegExp(`run=${project.runId}`));
    await expect(page.locator('.working-process')).not.toHaveClass(/collapsed/);
    await expect(page.locator('.working-process .process-event').first()).toBeVisible({ timeout: 20_000 });

    const sticky = await page.locator('.chat-scroll').evaluate((scroll) => {
      const box = scroll.getBoundingClientRect();
      scroll.scrollTop = scroll.scrollHeight;
      const process = scroll.querySelector('.working-process')!.getBoundingClientRect();
      return {
        scrollable: scroll.scrollHeight > scroll.clientHeight,
        scrollTop: scroll.scrollTop,
        boxTop: box.top,
        boxBottom: box.bottom,
        processTop: process.top,
        processBottom: process.bottom,
      };
    });
    expect(sticky.scrollable).toBe(true);
    expect(sticky.scrollTop).toBeGreaterThan(0);
    // The sticky panel remains pinned at the top of the chat scroll area.
    expect(sticky.processTop).toBeGreaterThanOrEqual(sticky.boxTop - 2);
    expect(sticky.processTop).toBeLessThanOrEqual(sticky.boxTop + 24);
    expect(sticky.processBottom).toBeLessThanOrEqual(sticky.boxBottom + 2);

    // Collapse, then click a process link for the already-selected Run: the
    // panel expands and the chat scrolls back to the top so the click has clear feedback.
    await page.locator('.working-process .process-header > button').click();
    await expect(page.locator('.working-process')).toHaveClass(/collapsed/);
    await initialProcessButton.click();
    await expect.poll(async () => page.locator('.chat-scroll').evaluate((el) => el.scrollTop)).toBeLessThan(30);
    await expect(page.locator('.working-process')).not.toHaveClass(/collapsed/);
    await expect(page.locator('.working-process')).toBeVisible();
  });
});

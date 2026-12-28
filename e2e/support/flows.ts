import { expect, type APIRequestContext, type Page } from '@playwright/test';

export interface CreatedProject {
  projectId: string;
  runId: string;
  projectName: string;
}

interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: { code?: string; message?: string };
}

interface CreatedProjectData {
  project: { id: string; name: string };
  run: { id: string; status: string };
}

interface RunData {
  id: string;
  status: 'queued' | 'running' | 'awaiting_approval' | 'succeeded' | 'failed' | 'stopped' | string;
  error?: string | null;
}

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function uniqueSlug(prefix = 'e2e'): string {
  return `${prefix}-${uniqueSuffix()}`.toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 48);
}

export async function createProjectViaApi(
  request: APIRequestContext,
  body: Record<string, unknown>,
): Promise<CreatedProject> {
  const response = await request.post('/api/projects', { data: body });
  const payload = (await response.json()) as ApiEnvelope<CreatedProjectData>;
  expect(response.status(), JSON.stringify(payload.error ?? payload)).toBe(201);
  expect(payload.success).toBe(true);
  return {
    projectId: payload.data.project.id,
    runId: payload.data.run.id,
    projectName: payload.data.project.name,
  };
}

export async function waitForRun(
  request: APIRequestContext,
  runId: string,
  expected: Array<RunData['status']> = ['succeeded', 'failed', 'stopped'],
  timeoutMs = 45_000,
): Promise<RunData> {
  const started = Date.now();
  let last: RunData | null = null;
  while (Date.now() - started < timeoutMs) {
    const response = await request.get(`/api/runs/${runId}`);
    const payload = (await response.json()) as ApiEnvelope<RunData>;
    last = payload.data;
    if (expected.includes(last.status)) return last;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`Run ${runId} did not reach ${expected.join('/')}: ${JSON.stringify(last)}`);
}

interface CreatedMessageData {
  run?: { id: string; status: string } | null;
  activeRunId?: string;
  queued?: boolean;
}

export async function openStudio(page: Page, projectId: string, runId?: string): Promise<void> {
  const query = runId ? `?run=${runId}` : '';
  await page.goto(`/projects/${projectId}${query}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.studio-page')).toBeVisible();
  await expect(page.locator('.preview-pane')).toBeVisible({ timeout: 30_000 });
}

/** Expand the default-collapsed Working Process panel for tests that inspect its tabs. */
export async function expandWorkingProcess(page: Page): Promise<void> {
  const panel = page.locator('.working-process');
  await expect(panel).toBeVisible({ timeout: 30_000 });
  const toggle = panel.locator('.process-header > button');
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await expect(panel).not.toHaveClass(/collapsed/);
}

export async function createReadyCrm(request: APIRequestContext): Promise<CreatedProject> {
  const created = await createProjectViaApi(request, {
    prompt: 'Create a CRM with contacts, companies, status and persistent records.',
    templateId: 'crm',
  });
  const run = await waitForRun(request, created.runId);
  expect(run.status, run.error ?? 'CRM generation failed').toBe('succeeded');
  return created;
}

export async function sendMessageAndWait(
  request: APIRequestContext,
  projectId: string,
  content: string,
): Promise<string> {
  const response = await request.post(`/api/projects/${projectId}/messages`, { data: { content } });
  const payload = (await response.json()) as ApiEnvelope<CreatedMessageData>;
  expect(response.status(), JSON.stringify(payload.error ?? payload)).toBeLessThan(300);
  expect(payload.success).toBe(true);
  const runId = payload.data.run?.id ?? payload.data.activeRunId;
  if (!runId) throw new Error(`Message did not create or attach to a run: ${JSON.stringify(payload.data)}`);
  const run = await waitForRun(request, runId);
  expect(run.status, run.error ?? 'Edit run failed').toBe('succeeded');
  return runId;
}

export interface InteractionRow {
  id: string;
  status: string;
  title?: string | null;
  runId?: string | null;
}

export async function waitForInteraction(
  request: APIRequestContext,
  projectId: string,
  expectedStatus?: string,
  timeoutMs = 30_000,
): Promise<InteractionRow> {
  const started = Date.now();
  let last: InteractionRow[] = [];
  while (Date.now() - started < timeoutMs) {
    const response = await request.get(`/api/projects/${projectId}/interactions`);
    const payload = (await response.json()) as ApiEnvelope<InteractionRow[]>;
    last = payload.data;
    const match = expectedStatus
      ? last.find((interaction) => interaction.status === expectedStatus)
      : last[0];
    if (match) return match;
    await new Promise((resolve) => setTimeout(resolve, 120));
  }
  throw new Error(`No interaction with status ${expectedStatus ?? 'any'}: ${JSON.stringify(last)}`);
}

/**
 * Built-in template page titles are Chinese in the default zh-CN UI and English
 * when the language switch is set to en. selectOption only accepts string labels
 * in this Playwright version, so try the known localized candidates in order.
 */
const PAGE_LABEL_CANDIDATES: Record<string, string[]> = {
  Customers: ['客户', '客户管理', '联系人', 'Customers'],
};

export async function selectPreviewPage(page: Page, label: string): Promise<void> {
  const select = page.getByLabel('选择页面').first();
  const candidates = PAGE_LABEL_CANDIDATES[label] ?? [label];
  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      await select.selectOption({ label: candidate });
      return;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const maxOverflow = await page.evaluate(async () => {
    const started = performance.now();
    let max = 0;
    while (performance.now() - started < 700) {
      const root = document.documentElement;
      const body = document.body;
      max = Math.max(
        max,
        root.scrollWidth - root.clientWidth,
        root.scrollWidth - window.innerWidth,
        body.scrollWidth - body.clientWidth,
      );
      await new Promise((resolve) => window.setTimeout(resolve, 100));
    }
    return max;
  });
  expect(maxOverflow, 'Expected no page-level horizontal overflow').toBeLessThanOrEqual(1);
}

export async function createCustomerOnCustomersPage(page: Page, suffix: string): Promise<{ name: string; email: string }> {
  const name = `E2E Reviewer ${suffix}`;
  const email = `e2e-${suffix}@example.com`;

  const form = page.locator('.record-form').first();
  await form.waitFor({ state: 'visible' });

  await form.getByRole('textbox', { name: /full name|姓名|name/i }).first().fill(name);
  await form.getByRole('textbox', { name: /email|邮箱/i }).first().fill(email);
  const company = form.getByRole('textbox', { name: /company|公司/i }).first();
  if (await company.count()) await company.fill('Playwright Co');

  const status = form.getByRole('combobox', { name: /status|状态/i }).first();
  if (await status.count()) {
    // Built-in CRM fixture renders Chinese option labels in zh-CN and English in en.
    const statusCandidates = ['新客户', '新建', '新线索', 'New'];
    let selected = false;
    for (const candidate of statusCandidates) {
      try {
        await status.selectOption({ label: candidate });
        selected = true;
        break;
      } catch {
        // Try the next localized/English candidate.
      }
    }
    if (!selected) await status.selectOption({ index: 1 });
  }

  await form.getByRole('button', { name: /save customer|保存客户/i }).first().click();
  await expect(page.locator('[role="status"]').filter({ hasText: /Customer saved|客户.*保存|已保存到演示数据库|saved to the demo database/i }).first()).toBeVisible({ timeout: 15_000 });
  return { name, email };
}

export async function createCustomer(page: Page, suffix: string): Promise<{ name: string; email: string }> {
  await selectPreviewPage(page, 'Customers');
  return createCustomerOnCustomersPage(page, suffix);
}

export async function expectCustomerRow(page: Page, name: string): Promise<void> {
  const search = page.getByPlaceholder(/搜索\s*(Contacts|客户|联系人)|Search\s*Contacts|搜索Contacts/i).first();
  await search.waitFor({ state: 'visible' });
  await search.fill(name);
  await expect(page.getByRole('cell', { name }).first()).toBeVisible({ timeout: 15_000 });
}

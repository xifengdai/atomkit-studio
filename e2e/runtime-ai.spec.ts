import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { createProjectViaApi, uniqueSlug, uniqueSuffix, waitForRun } from './support/flows';

/**
 * Runtime AI Assist vertical slice.
 *
 * The E2E server runs with MULTI_AGENT_MODE=deterministic and an empty provider
 * key, so every AI action resolves through the deterministic local engine. The
 * flows under test are therefore independent of any external model quota.
 */

const NAV_FEEDBACK = /提交反馈|Submit feedback/i;
const AI_CLASSIFY_BUTTON = /AI 智能分类|AI categorize/;
const AI_SUMMARIZE_BUTTON = /AI 摘要|AI summary/;
const APPLY_BUTTON = /采用建议|Apply suggestion/;

async function createFeedbackProject(request: APIRequestContext): Promise<string> {
  const created = await createProjectViaApi(request, {
    prompt: 'Collect product feedback with a category select and a detailed message textarea.',
    templateId: 'feedback',
  });
  const run = await waitForRun(request, created.runId);
  expect(run.status, run.error ?? 'feedback generation failed').toBe('succeeded');
  return created.projectId;
}

async function openFeedbackForm(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.app-runtime')).toBeVisible();

  const nav = page.getByRole('navigation', { name: /应用导航|App navigation/ });
  await nav.getByRole('button', { name: NAV_FEEDBACK }).first().click();

  const form = page.locator('.record-form').first();
  await form.waitFor({ state: 'visible' });
  return form;
}

test.describe('Runtime AI Assist', () => {
  test('project preview: classifies across fields, applies, saves, and asks the assistant', async ({ page, request }) => {
    test.setTimeout(150_000);
    const projectId = await createFeedbackProject(request);
    const suffix = uniqueSuffix();

    const form = await openFeedbackForm(page, `/preview/${projectId}`);
    const message = form.locator('textarea').first();
    await message.fill('网站的访问速度很慢，希望尽快改进网站页面性能。');

    // The classify button lives next to the category select but reads the
    // message textarea as its source field.
    const classifyButton = form.getByRole('button', { name: AI_CLASSIFY_BUTTON });
    await expect(classifyButton).toBeEnabled();
    await classifyButton.click();

    const classifyCard = form.locator('.rt-ai-card').first();
    await expect(classifyCard).toBeVisible({ timeout: 20_000 });
    await expect(classifyCard.locator('.rt-ai-card-text')).toHaveText(/网站/);
    await classifyCard.getByRole('button', { name: APPLY_BUTTON }).click();
    await expect(form.locator('select').first()).toHaveValue('网站');

    // Summarize action attached to the message textarea.
    await form.getByRole('button', { name: AI_SUMMARIZE_BUTTON }).click();
    const summaryCard = form.locator('.rt-ai-card').nth(1);
    await expect(summaryCard).toBeVisible({ timeout: 20_000 });
    await expect(summaryCard.locator('.rt-ai-card-text')).not.toBeEmpty();

    // The applied AI value now travels through the ordinary validated save path.
    await form.getByRole('textbox', { name: /姓名|Name/ }).first().fill(`AI E2E ${suffix}`);
    await form.getByRole('spinbutton', { name: /评分|Rating/ }).fill('5');
    await form.getByRole('button', { name: /提交回复|Submit reply/ }).click();
    await expect(form.locator('.runtime-feedback-success')).toBeVisible({ timeout: 15_000 });

    // Floating assistant reads the project's records through the scoped API.
    await page.locator('.rt-ai-fab').click();
    const drawer = page.locator('.rt-ai-drawer');
    await expect(drawer).toBeVisible();
    await drawer.locator('input').fill('总结一下最近的记录');
    await drawer.getByRole('button', { name: /发送|Send/ }).click();
    // New projects start empty; our saved record is the only row in this project.
    const lastBubble = drawer.locator('.rt-ai-bubble-assistant').last();
    await expect(lastBubble).toContainText(/共找到\s*\d+\s*条记录/, { timeout: 20_000 });
    await expect(lastBubble).toContainText(suffix);
  });

  test('published /p site serves field AI and the assistant entry to visitors', async ({ page, request }) => {
    test.setTimeout(150_000);
    const projectId = await createFeedbackProject(request);
    const slug = uniqueSlug('ai-pub');

    const publishResponse = await request.post(`/api/projects/${projectId}/publish`, {
      data: { slug, showInDiscover: false },
    });
    const publishPayload = await publishResponse.json();
    expect(publishResponse.status(), JSON.stringify(publishPayload)).toBe(201);

    const form = await openFeedbackForm(page, `/p/${slug}`);
    await form.locator('textarea').first().fill('服务态度很好，响应也很及时。');

    await form.getByRole('button', { name: AI_CLASSIFY_BUTTON }).click();
    const card = form.locator('.rt-ai-card').first();
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(card.locator('.rt-ai-card-text')).toContainText(/服务/);

    await expect(page.locator('.rt-ai-fab')).toBeVisible();
    await page.locator('.rt-ai-fab').click();
    await expect(page.locator('.rt-ai-drawer')).toBeVisible();
  });
});

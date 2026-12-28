import { expect, test } from '@playwright/test';
import { uniqueSuffix, waitForRun } from './support/flows';

/**
 * Regression for the reported bug: on /my-projects clicking Starred showed the
 * whole list because GET /api/projects ignored `filter`/`q`. The fix lives in
 * the server list handler; this spec locks the user-visible behaviour in the
 * production-style topology served on 127.0.0.1:8899.
 */
test.describe('My Projects — Starred segmented filter', () => {
  const suffix = uniqueSuffix();
  const token = `starqa${suffix}`;
  const starredName = `Star QA ${token}`;
  const plainName = `Plain QA ${token}`;
  const projectIds: string[] = [];

  test.afterAll(async ({ request }) => {
    await Promise.all(projectIds.map((id) => request.delete(`/api/projects/${id}`).catch(() => undefined)));
  });

  function card(page: import('@playwright/test').Page, name: string) {
    return page.locator('.project-grid .project-card').filter({
      has: page.getByRole('heading', { name, exact: true }),
    });
  }

  test('Starred shows only starred projects; All restores the full list; search composes with filter', async ({ page, request }) => {
    // Two real projects (the POST also starts a deterministic run); exact card
    // names are forced through PATCH because the generator derives spec names.
    const [starredResponse, plainResponse] = await Promise.all([
      request.post('/api/projects', { data: { prompt: `starred fixture ${token}` } }),
      request.post('/api/projects', { data: { prompt: `plain fixture ${token}` } }),
    ]);
    expect(starredResponse.status()).toBe(201);
    expect(plainResponse.status()).toBe(201);
    const starredPayload = await starredResponse.json();
    const plainPayload = await plainResponse.json();
    const starredId = starredPayload.data.project.id as string;
    const plainId = plainPayload.data.project.id as string;
    const starredRunId = starredPayload.data.run.id as string;
    const plainRunId = plainPayload.data.run.id as string;
    projectIds.push(starredId, plainId);

    // The initial run writes the generated AppSpec name onto the project just
    // before reaching `succeeded`; rename only after both runs are terminal so
    // the fixture card names cannot be overwritten by the generator.
    await Promise.all([
      waitForRun(request, starredRunId, ['succeeded', 'failed', 'stopped']),
      waitForRun(request, plainRunId, ['succeeded', 'failed', 'stopped']),
    ]);

    const [starredPatch, plainPatch] = await Promise.all([
      request.patch(`/api/projects/${starredId}`, { data: { name: starredName, starred: true } }),
      request.patch(`/api/projects/${plainId}`, { data: { name: plainName, starred: false } }),
    ]);
    expect(starredPatch.status()).toBe(200);
    expect(plainPatch.status()).toBe(200);
    const patched = await starredPatch.json();
    expect(patched.data.starred).toBe(true);
    expect(patched.data.name).toBe(starredName);

    await page.goto('/my-projects', { waitUntil: 'domcontentloaded' });

    const allButton = page.locator('.resource-toolbar .segmented button', { hasText: /^(All|全部)$/ });
    const starredButton = page.locator('.resource-toolbar .segmented button', { hasText: /Starred|已加星标|星标/ });
    const search = page.getByRole('textbox', { name: /搜索项目|Search projects/i });

    // Default All view: both fresh projects are on the first page.
    await expect(card(page, starredName)).toBeVisible({ timeout: 30_000 });
    await expect(card(page, plainName)).toBeVisible();
    // The card subtitle must show the recorded initial prompt instead of the
    // "no initial prompt recorded" placeholder.
    await expect(card(page, starredName)).toContainText(`starred fixture ${token}`);
    await expect(card(page, starredName)).not.toContainText(/未记录初始需求|No initial prompt recorded/);

    // Click Starred and wait for the filtered request the client already sends.
    const starredResponsePromise = page.waitForResponse(
      (response) => response.url().includes('/api/projects') && response.url().includes('filter=starred'),
    );
    await starredButton.click();
    await starredResponsePromise;

    await expect(card(page, starredName)).toBeVisible();
    await expect(card(page, plainName)).toHaveCount(0);
    // Every rendered card must be starred (the shared DB may hold other fixtures).
    await expect(page.locator('.project-grid .project-card .star-button:not(.starred)')).toHaveCount(0);
    await expect(starredButton).toHaveClass(/active/);

    // All restores both cards (React Query may serve the warm all-list cache
    // without a new request, so assert the rendered result rather than a response).
    await allButton.click();
    await expect(starredButton).not.toHaveClass(/active/);
    await expect(allButton).toHaveClass(/active/);
    await expect(card(page, starredName)).toBeVisible();
    await expect(card(page, plainName)).toBeVisible();

    // Search narrows by the shared token (matches name or prompt).
    const searchResponsePromise = page.waitForResponse(
      (response) => response.url().includes('/api/projects') && response.url().includes(`q=${encodeURIComponent(token)}`),
    );
    await search.fill(token);
    await searchResponsePromise;
    await expect(card(page, starredName)).toBeVisible();
    await expect(card(page, plainName)).toBeVisible();

    // Search + Starred compose: only the starred match remains.
    const filteredPromise = page.waitForResponse(
      (response) => response.url().includes('/api/projects')
        && response.url().includes('filter=starred')
        && response.url().includes(`q=${encodeURIComponent(token)}`),
    );
    await starredButton.click();
    await filteredPromise;
    await expect(card(page, starredName)).toBeVisible();
    await expect(card(page, plainName)).toHaveCount(0);
    await expect(page.locator('.project-grid .project-card .star-button:not(.starred)')).toHaveCount(0);

    // Reset for a clean visual state.
    await search.fill('');
    await allButton.click();
    await expect(card(page, plainName)).toBeVisible();
  });
});

test.describe('My Projects — delete project', () => {
  test('deletes a project from the card button with an in-app confirmation modal', async ({ page, request }) => {
    test.setTimeout(60_000);
    const created = await request.post('/api/projects', { data: { prompt: `delete fixture ${uniqueSuffix()}` } });
    expect(created.status()).toBe(201);
    const createdPayload = await created.json();
    const projectId = createdPayload.data.project.id as string;
    const runId = createdPayload.data.run.id as string;
    const run = await waitForRun(request, runId);
    expect(run.status, run.error ?? 'delete fixture run failed').toBe('succeeded');

    const name = `Delete QA ${uniqueSuffix()}`;
    const renamed = await request.patch(`/api/projects/${projectId}`, { data: { name } });
    expect(renamed.status()).toBe(200);

    await page.goto('/my-projects', { waitUntil: 'domcontentloaded' });
    const card = page.locator('.project-grid .project-card').filter({
      has: page.getByRole('heading', { name, exact: true }),
    });
    await expect(card).toBeVisible({ timeout: 20_000 });

    // Visible quick-delete control on the card opens an in-app confirmation modal.
    await card.getByRole('button', { name: new RegExp(`删除项目 ${name}|Delete project ${name}`) }).click();
    const modal = page.locator('.modal, [role="dialog"]').filter({ hasText: /删除项目|Delete project/ }).last();
    await expect(modal).toBeVisible();
    await expect(modal).toContainText(name);
    const confirmButton = modal.getByTestId('confirm-delete-project');
    await expect(confirmButton).toBeVisible();
    await confirmButton.click();

    await expect(card).toHaveCount(0, { timeout: 20_000 });
    await expect.poll(async () => {
      const response = await request.get(`/api/projects/${projectId}`);
      return response.status();
    }).toBe(404);
  });
});

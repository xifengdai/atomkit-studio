import { expect, test } from '@playwright/test';
import { createProjectViaApi, openStudio, waitForInteraction, waitForRun } from './support/flows';

test.describe('guided question recovery', () => {
  test('answers a refresh-safe Question Card and resumes generation', async ({ page, request }) => {
    test.setTimeout(120_000);

    const project = await createProjectViaApi(request, {
      prompt: 'Create a warm cafe website with menu highlights and table booking.',
      templateId: 'cafe',
      guided: true,
    });

    const interaction = await waitForInteraction(request, project.projectId, 'pending');
    const waitingRun = await waitForRun(
      request,
      project.runId,
      ['awaiting_approval', 'succeeded', 'failed', 'stopped'],
    );
    expect(waitingRun.status).toBe('awaiting_approval');

    await openStudio(page, project.projectId, project.runId);
    const card = page.locator('.question-card').filter({ hasText: interaction.title ?? 'Which product direction' }).first();
    await expect(card).toBeVisible();
    await expect(card.getByRole('button', { name: /Submit answers|提交答案/ })).toBeVisible();

    await card.getByText(/Use recommended scope|使用推荐(?:的)?范围|采用建议范围/, { exact: false }).click();
    await card.getByRole('button', { name: /Submit answers|提交答案/ }).click();

    await expect(card).toHaveClass(/answered/, { timeout: 30_000 });
    await expect(card.locator('.saved-answers')).toBeVisible();
    await expect.poll(async () => {
      const response = await request.get(`/api/projects/${project.projectId}/interactions`);
      const body = await response.json() as { data: Array<{ id: string; status: string }> };
      return body.data.find((item) => item.id === interaction.id)?.status;
    }, { timeout: 30_000 }).toBe('answered');

    const completedRun = await waitForRun(request, project.runId, ['succeeded', 'failed', 'stopped'], 60_000);
    expect(completedRun.status, completedRun.error ?? 'Guided run did not resume').toBe('succeeded');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('.studio-page')).toBeVisible();
    const refreshedCard = page.locator('.question-card').filter({ hasText: interaction.title ?? 'Which product direction' }).first();
    await expect(refreshedCard).toHaveClass(/answered/);
    await expect(refreshedCard.locator('.saved-answers')).toBeVisible();
    await expect(refreshedCard.getByRole('button', { name: /Submit answers|提交答案/ })).toHaveCount(0);
  });
});

import { expect, test } from '@playwright/test';
import { createProjectViaApi, openStudio, waitForInteraction, waitForRun } from './support/flows';

/**
 * Free-prompt projects (no template selected) must not show the auto-detected
 * fallback template before the first generated version exists. They show a
 * neutral pending page until the initial Run completes; projects created from
 * an explicitly selected template keep rendering that template immediately.
 */
test.describe('Free-prompt pending preview', () => {
  test('shows the pending page instead of the fallback template until the first version exists', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createProjectViaApi(request, {
      prompt: 'Create a warm cafe website with menu highlights and table booking.',
      guided: true,
    });
    const interaction = await waitForInteraction(request, project.projectId, 'pending');
    const waitingRun = await waitForRun(request, project.runId, ['awaiting_approval', 'succeeded', 'failed', 'stopped']);
    expect(waitingRun.status).toBe('awaiting_approval');

    await openStudio(page, project.projectId, project.runId);
    const pending = page.getByTestId('pending-preview');
    await expect(pending).toBeVisible();
    await expect(pending).toContainText('美好即将展现');
    await expect(page.locator('.preview-pane .app-runtime')).toHaveCount(0);
    await expect(page.locator('.preview-pane .generated-code-frame')).toHaveCount(0);

    const card = page.locator('.question-card').filter({ hasText: interaction.title ?? 'Which product direction' }).first();
    await card.getByText(/Use recommended scope|使用推荐(?:的)?范围|采用建议范围/, { exact: false }).click();
    await card.getByRole('button', { name: /Submit answers|提交答案/ }).click();

    const completedRun = await waitForRun(request, project.runId, ['succeeded', 'failed', 'stopped'], 60_000);
    expect(completedRun.status, completedRun.error ?? 'Guided run did not resume').toBe('succeeded');

    await expect(page.getByTestId('pending-preview')).toHaveCount(0, { timeout: 20_000 });
    await expect(page.locator('.preview-pane .app-runtime')).toBeVisible({ timeout: 20_000 });
  });

  test('keeps showing the selected template while its initial run is still pending', async ({ page, request }) => {
    test.setTimeout(120_000);
    const project = await createProjectViaApi(request, {
      prompt: 'Create a warm cafe website with menu highlights and table booking.',
      templateId: 'cafe',
      guided: true,
    });
    await waitForInteraction(request, project.projectId, 'pending');
    const waitingRun = await waitForRun(request, project.runId, ['awaiting_approval', 'succeeded', 'failed', 'stopped']);
    expect(waitingRun.status).toBe('awaiting_approval');

    await openStudio(page, project.projectId, project.runId);
    await expect(page.locator('.preview-pane .app-runtime')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('pending-preview')).toHaveCount(0);
  });
});

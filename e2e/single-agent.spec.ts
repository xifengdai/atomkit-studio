import { expect, test } from '@playwright/test';
import { expandWorkingProcess, waitForRun } from './support/flows';

test.describe('single-agent fast path', () => {
  test('dashboard Team off creates and displays a real Solo run', async ({ page, request }) => {
    test.setTimeout(120_000);

    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: /把一句业务想法/ })).toBeVisible();

    const teamSwitch = page.getByRole('button', { name: /Team on|团队模式[：:]?开?/ });
    await expect(teamSwitch).toHaveAttribute('aria-pressed', 'true');
    await teamSwitch.click();
    await expect(page.getByRole('button', { name: /Team off|团队模式[：:]?关?/ })).toHaveAttribute('aria-pressed', 'false');

    await page.getByLabel('应用需求描述').fill(
      'Create a simple task tracker with tasks, statuses, priorities and a focused workspace.',
    );
    await page.getByRole('button', { name: /生成应用/ }).click();

    await page.waitForURL(/\/projects\/[a-z0-9]+(\?run=|$)/, { timeout: 30_000 });
    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page.locator('.preview-pane')).toBeVisible();

    const runId = new URL(page.url()).searchParams.get('run');
    expect(runId).toBeTruthy();
    const run = await waitForRun(request, runId as string);
    expect(run.status, run.error ?? 'Single-agent run failed').toBe('succeeded');

    await expect(page.locator('.provider-trigger')).toContainText(/Single Agent|单 Agent/);
    await expect(page.locator('.process-mode')).toHaveText(/single-agent|单 Agent/);

    await expandWorkingProcess(page);
    await page.getByRole('button', { name: /(?:Agents|Agent 消息|智能体)[^0-9(（]*[(（]\s*[1-9]\d*\s*[)）]/ }).click();
    await expect(page.locator('.agent-message-alex').first()).toBeVisible();
    await expect(page.locator('.agent-message-validator').first()).toBeVisible();

    await page.getByRole('button', { name: /(?:Reviews|评审|评论|审查)[^0-9(（]*[(（]\s*0\s*[)）]/ }).click();
    await expect(page.getByText('尚未产生提案与批评记录。')).toBeVisible();
  });
});

import { expect, test } from '@playwright/test';

test.describe('Pre-mounted agent skills', () => {
  test('Settings lists the skill mounted on each agent role', async ({ page, request }) => {
    const apiResponse = await request.get('/api/agent-skills');
    expect(apiResponse.status()).toBe(200);
    const payload = await apiResponse.json();
    expect(payload.data.source).toBe('anthropics/skills');
    expect(payload.data.agents.map((entry: { agent: string }) => entry.agent)).toEqual(['mike', 'emma', 'bob', 'alex', 'validator']);

    await page.goto('/settings/account', { waitUntil: 'domcontentloaded' });
    const panel = page.getByTestId('agent-skills-panel');
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await expect(panel).toContainText('internal-comms');
    await expect(panel).toContainText('doc-coauthoring');
    await expect(panel).toContainText('web-artifacts-builder');
    await expect(panel).toContainText('frontend-design');
    await expect(panel).toContainText('theme-factory');
    await expect(panel).toContainText('webapp-testing');
    await expect(panel).toContainText(/Alex · (工程师|Engineer)/);
  });
});

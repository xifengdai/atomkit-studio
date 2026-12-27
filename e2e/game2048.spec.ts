import { expect, test, type FrameLocator, type Page } from '@playwright/test';
import { createProjectViaApi, uniqueSlug, waitForRun } from './support/flows';

/**
 * Prompt-driven React code generation for the 2048 requirement.
 *
 * The E2E server is deterministic/offline, so the deterministic React 2048
 * source files are produced, compiled in the npm build sandbox and rendered
 * inside a sandboxed iframe on Preview, Studio and the public /p route.
 */

const PROMPT_2048 = '请使用 React 生成一个可直接运行的 2048 小游戏，支持方向键移动、相同数字合并、分数统计和重新开始，并提供可交互的预览。';
const RESTART = /重新开始|Restart/;

async function filledTileCount(game: FrameLocator): Promise<number> {
  return game
    .getByTestId('code-2048-cell')
    .evaluateAll((cells) => cells.filter((cell) => cell.getAttribute('data-value') !== '0').length);
}

async function boardSignature(game: FrameLocator): Promise<string> {
  return game
    .getByTestId('code-2048-cell')
    .evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-value') ?? '0').join(','));
}

async function assertPlayableGame(page: Page, frameSelector = '.generated-code-frame'): Promise<FrameLocator> {
  const frame = page.locator(frameSelector).first();
  await expect(frame).toBeVisible({ timeout: 30_000 });
  await expect(frame).toHaveAttribute('sandbox', /allow-scripts/);
  await expect(frame).not.toHaveAttribute('sandbox', /allow-same-origin/);

  const game = page.frameLocator(frameSelector).first();
  await expect(game.getByTestId('code-2048')).toBeVisible();
  await expect(game.getByTestId('code-2048-cell')).toHaveCount(16);
  await expect.poll(() => filledTileCount(game)).toBe(2);
  await expect(game.getByTestId('code-2048-score')).toHaveText('0');
  await expect(game.getByTestId('code-2048-best')).toBeVisible();
  await expect(game.locator('body')).not.toContainText('Nova 发布页');
  await expect(game.locator('body')).toContainText('方向键');
  await expect(game.locator('body')).toContainText('重新开始');
  await expect(game.locator('body')).toContainText('分数');

  // Focus the sandboxed iframe, then move with arrow keys; one of the two
  // horizontal directions must change any two-tile start position.
  await game.getByTestId('code-2048').click({ position: { x: 10, y: 10 } });
  const initialBoard = await boardSignature(game);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await boardSignature(game)) !== initialBoard).toBe(true);

  // On-screen direction control and restart reset the board to two tiles.
  await game.getByRole('button', { name: '向左移动' }).click();
  await game.getByRole('button', { name: RESTART }).click();
  await expect.poll(() => filledTileCount(game)).toBe(2);
  await expect(game.getByTestId('code-2048-score')).toHaveText('0');
  return game;
}

test.describe('Demand-driven React 2048 code generation', () => {
  test('builds the React 2048 source in the npm sandbox and previews it interactively', async ({ page, request }) => {
    test.setTimeout(150_000);
    const created = await createProjectViaApi(request, { prompt: PROMPT_2048 });
    expect(created.projectName).toBe('2048 小游戏');
    const run = await waitForRun(request, created.runId);
    expect(run.status, run.error ?? '2048 generation failed').toBe('succeeded');

    const artifact = await request.get(`/api/projects/${created.projectId}/artifact`);
    expect(artifact.status()).toBe(200);
    const artifactPayload = await artifact.json();
    expect(artifactPayload.data.artifactKind).toBe('code');
    expect(artifactPayload.data.code.buildStatus).toBe('built');
    expect(artifactPayload.data.code.files).toContain('src/App.tsx');

    await page.goto(`/preview/${created.projectId}`, { waitUntil: 'domcontentloaded' });
    await assertPlayableGame(page);

    // Studio Preview pane renders the same built code artifact inside its frame.
    await page.goto(`/projects/${created.projectId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.studio-page')).toBeVisible();
    await expect(page.locator('.preview-pane .generated-code-frame')).toBeVisible({ timeout: 30_000 });

    // Studio Code tab shows the real generated source files (not AppSpec virtual artifacts).
    await page.getByRole('button', { name: /^(Code|代码)$/ }).click();
    await expect(page.locator('.code-workspace')).toBeVisible();
    await expect(page.locator('.file-tree')).toContainText('App.tsx');
    await expect(page.locator('.file-tree')).toContainText('styles.css');
    await expect(page.locator('.file-tree')).not.toContainText('app.spec.json');
    await expect(page.locator('.code-breadcrumb')).toHaveText('src/App.tsx');
    await expect(page.locator('.code-tabpanel')).toContainText('重新开始', { timeout: 20_000 });
  });

  test('publishes the built code artifact to /p/:slug for visitors', async ({ page, request }) => {
    test.setTimeout(150_000);
    const created = await createProjectViaApi(request, { prompt: PROMPT_2048 });
    const run = await waitForRun(request, created.runId);
    expect(run.status, run.error ?? '2048 generation failed').toBe('succeeded');

    const slug = uniqueSlug('code-2048');
    const publishResponse = await request.post(`/api/projects/${created.projectId}/publish`, {
      data: { slug, showInDiscover: false },
    });
    expect(publishResponse.status(), await publishResponse.text()).toBe(201);

    await page.goto(`/p/${slug}`, { waitUntil: 'domcontentloaded' });
    await absorbPlayableGame(page);
    await assertPlayableGame(page);
  });
});

async function absorbPlayableGame(page: Page): Promise<void> {
  await expect(page.locator('.public-site-page')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.generated-code-frame')).toBeVisible({ timeout: 30_000 });
}

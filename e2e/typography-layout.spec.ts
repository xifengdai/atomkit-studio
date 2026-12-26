import { expect, test, type Page } from '@playwright/test';
import { createReadyCrm, expectNoHorizontalOverflow, openStudio } from './support/flows';

const DASHBOARD_HEADLINE = '把一句业务想法，变成可运行、可保存、可发布的网页应用。';
const DASHBOARD_ACCENT = '把一句业务想法，';

const MOBILE_SHELL_ROUTES: ReadonlyArray<readonly [string, string]> = [
  ['projects', '/my-projects'],
  ['discover', '/discover'],
  ['templates', '/templates'],
  ['automations', '/automations'],
  ['settings', '/settings/account'],
];

interface HeadingViolation {
  text: string;
  ratio?: number;
  lines?: number;
  clipped?: boolean;
}

/**
 * Detects CJK headings that wrap onto multiple lines with leading too tight
 * for CJK glyph metrics (the Dashboard h1 paint-fragment defect), and headings
 * vertically clipped by their own overflow setting.
 */
async function collectHeadingViolations(page: Page): Promise<HeadingViolation[]> {
  return page.evaluate(() => {
    const violations: HeadingViolation[] = [];
    document.querySelectorAll('h1, h2, h3').forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const cs = getComputedStyle(el);
      const fontSize = parseFloat(cs.fontSize);
      const lineHeight = cs.lineHeight === 'normal' ? null : parseFloat(cs.lineHeight);
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      const range = document.createRange();
      range.selectNodeContents(el);
      const lineTops = new Set(
        [...range.getClientRects()].filter((lineRect) => lineRect.height > 4).map((lineRect) => Math.round(lineRect.top)),
      );
      const ratio = lineHeight ? Math.round((lineHeight / fontSize) * 100) / 100 : null;
      if (/[一-鿿]/.test(text) && lineTops.size > 1 && ratio !== null && ratio < 1.18) {
        violations.push({ text: text.slice(0, 36), ratio, lines: lineTops.size });
      }
      if (cs.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 2) {
        violations.push({ text: text.slice(0, 36), clipped: true });
      }
    });
    return violations;
  });
}

test.describe('dashboard headline typography contract (desktop)', () => {
  test('renders the complete headline without the fragile first-line clip treatment', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });

    const h1 = page.locator('.dashboard-hero h1');
    await expect(h1).toBeVisible();
    await expect(h1).toHaveText(DASHBOARD_HEADLINE);
    await expect(h1.locator('.hero-title-accent')).toHaveText(DASHBOARD_ACCENT);

    const metrics = await h1.evaluate((el) => {
      const cs = getComputedStyle(el);
      const firstLine = getComputedStyle(el, '::first-line');
      const fontSize = parseFloat(cs.fontSize);
      return {
        lineHeightRatio: parseFloat(cs.lineHeight) / fontSize,
        letterSpacingEm: parseFloat(cs.letterSpacing) / fontSize,
        firstLineColor: firstLine.color,
        firstLineClip: firstLine.webkitBackgroundClip || firstLine.backgroundClip,
      };
    });

    // CJK display type needs roomy leading; 1.05 caused glyph/paint fragmentation.
    expect(metrics.lineHeightRatio).toBeGreaterThanOrEqual(1.18);
    expect(metrics.letterSpacingEm).toBeGreaterThanOrEqual(-0.03);
    // The Chromium ::first-line + background-clip:text + transparent fill path
    // detached painted fragments around the line boundary.
    expect(metrics.firstLineColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(metrics.firstLineClip).not.toBe('text');

    await expectNoHorizontalOverflow(page);
  });
});

test.describe('mobile typography and clipping regressions', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('dashboard headline wraps safely and the View all control stays reachable', async ({ page }) => {
    const pageErrors: Error[] = [];
    page.on('pageerror', (error) => pageErrors.push(error));

    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });

    const h1 = page.locator('.dashboard-hero h1');
    await expect(h1).toBeVisible();
    await expect(h1).toHaveText(DASHBOARD_HEADLINE);
    await expect(h1.locator('.hero-title-accent')).toBeVisible();

    const metrics = await h1.evaluate((el) => {
      const cs = getComputedStyle(el);
      const fontSize = parseFloat(cs.fontSize);
      return { lineHeightRatio: parseFloat(cs.lineHeight) / fontSize };
    });
    expect(metrics.lineHeightRatio).toBeGreaterThanOrEqual(1.18);

    const viewAll = page.locator('.dashboard-bottom .view-all');
    await expect(viewAll).toBeVisible();
    const box = await viewAll.boundingBox();
    expect(box, 'View all link must have a layout box').not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(-1);
    expect(box!.x + box!.width, 'View all link is clipped past the 390px viewport').toBeLessThanOrEqual(391);

    await expectNoHorizontalOverflow(page);
    expect(pageErrors, pageErrors.map((error) => error.stack ?? error.message).join('\n')).toEqual([]);
  });

  for (const [name, route] of MOBILE_SHELL_ROUTES) {
    test(`${name} page has no horizontal overflow or clipped CJK heading`, async ({ page }) => {
      const pageErrors: Error[] = [];
      page.on('pageerror', (error) => pageErrors.push(error));

      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(300);

      await expectNoHorizontalOverflow(page);
      expect(await collectHeadingViolations(page)).toEqual([]);
      expect(pageErrors, pageErrors.map((error) => error.stack ?? error.message).join('\n')).toEqual([]);
    });
  }

  test('Studio Working Process header is not flex-shrunk and clipped', async ({ page, request }) => {
    const project = await createReadyCrm(request);
    await openStudio(page, project.projectId, project.runId);

    await expect(page.locator('.process-header strong')).toHaveText(/Working Process|工作过程/);
    await expect(page.locator('.chat-message').nth(1)).toBeVisible({ timeout: 30_000 });

    const geometry = await page.locator('.working-process').evaluate((section) => {
      const header = section.querySelector('.process-header') as HTMLElement;
      const title = section.querySelector('.process-header strong') as HTMLElement;
      const sectionRect = section.getBoundingClientRect();
      const headerRect = header.getBoundingClientRect();
      const titleRect = title.getBoundingClientRect();
      return {
        sectionHeight: Math.round(sectionRect.height * 10) / 10,
        headerHeight: Math.round(headerRect.height * 10) / 10,
        titleBottom: Math.round(titleRect.bottom * 10) / 10,
        sectionBottom: Math.round(sectionRect.bottom * 10) / 10,
      };
    });

    // The scroll column is a fixed-height flex container; overflow:hidden on
    // the section used to drop its automatic min-size to zero and shrink the
    // card to a few pixels, clipping the title.
    expect(geometry.sectionHeight).toBeGreaterThanOrEqual(geometry.headerHeight - 1);
    expect(geometry.titleBottom).toBeLessThanOrEqual(geometry.sectionBottom + 1);

    await expectNoHorizontalOverflow(page);
  });
});

test.describe('display type hardening', () => {
  test('404 mark keeps non-clipping line metrics', async ({ page }) => {
    await page.goto('/no-such-page-typography-audit', { waitUntil: 'domcontentloaded' });

    const mark = page.locator('.not-found-mark');
    await expect(mark).toBeVisible();
    const ratio = await mark.evaluate((el) => {
      const cs = getComputedStyle(el);
      return parseFloat(cs.lineHeight) / parseFloat(cs.fontSize);
    });
    expect(ratio).toBeGreaterThanOrEqual(1);
  });
});

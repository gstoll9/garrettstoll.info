import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';

// Every route is discovered from the filesystem, so a new page is covered automatically.
const appDir = path.resolve(__dirname, '../../src/app');
const routes = ['/', ...fs.readdirSync(appDir, { withFileTypes: true })
  .filter(d => d.isDirectory() && fs.existsSync(path.join(appDir, d.name, 'page.tsx')))
  .map(d => `/${d.name}`)];

// Third-party hosts we don't control: failures there aren't our regressions.
const EXTERNAL = /wikipedia\.org|wikimedia\.org|wikidata\.org|openfreemap\.org|eox\.at|tiles\.|fonts\.g/;

// Known noise that isn't a site bug.
const IGNORED_CONSOLE = [/Download the React DevTools/, /GPU stall due to ReadPixels/, /GL Driver Message/];

for (const route of routes) {
  test.describe(route, () => {
    test('loads without errors and renders content', async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(`pageerror: ${e.message}`));
      page.on('console', m => {
        if (m.type() !== 'error') return;
        const t = m.text();
        if (IGNORED_CONSOLE.some(r => r.test(t)) || EXTERNAL.test(t)) return;
        errors.push(`console: ${t}`);
      });
      page.on('requestfailed', r => {
        if (!EXTERNAL.test(r.url())) errors.push(`requestfailed: ${r.url()} (${r.failure()?.errorText})`);
      });
      page.on('response', r => {
        if (r.status() >= 400 && !EXTERNAL.test(r.url())) errors.push(`HTTP ${r.status()}: ${r.url()}`);
      });

      const res = await page.goto(route, { waitUntil: 'load' });
      expect(res?.status(), 'document status').toBeLessThan(400);
      await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(1500); // let lazy canvases mount

      await expect(page.locator('body')).not.toBeEmpty();
      expect(await page.locator('body').innerText()).not.toMatch(/Application error|Unhandled Runtime Error|This page could not be found/);

      // A mounted <canvas> must hold a live, non-lost WebGL/2D context.
      const lost = await page.evaluate(() =>
        [...document.querySelectorAll('canvas')].filter(c => {
          const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
          return gl ? gl.isContextLost() : false;
        }).length,
      );
      expect(lost, 'lost WebGL contexts').toBe(0);

      expect(errors, errors.join('\n')).toEqual([]);
    });

    // Baseline ratchet: violations are recorded as annotations (see the HTML report). Set
    // A11Y_STRICT=1 to make critical ones fail the run once the existing ones are fixed.
    test('accessibility (critical violations)', async ({ page }, info) => {
      test.setTimeout(150_000);
      await page.goto(route, { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa'])
        .disableRules(['color-contrast']) // dark themed canvases; tracked separately
        .analyze();
      const bad = violations.filter(v => v.impact === 'critical');
      const lines = bad.map(v => `${v.id}: ${v.help} (${v.nodes.length})`);
      for (const l of lines) info.annotations.push({ type: 'a11y', description: l });
      if (process.env.A11Y_STRICT) expect(lines).toEqual([]);
    });
  });
}

test('unknown route serves the 404 page', async ({ page }) => {
  const res = await page.goto('/definitely-not-a-page');
  expect(res?.status()).toBe(404);
});

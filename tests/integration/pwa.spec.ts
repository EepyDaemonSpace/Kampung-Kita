import { expect, test } from '@playwright/test';
import { build, preview, type PreviewServer } from 'vite';

// Service workers need a real server, so this builds the deployable game and serves it.
let server: PreviewServer;
let url: string;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  // dev.spec leaves 'development' behind in a shared worker, and that build registers no service worker
  process.env.NODE_ENV = 'production';
  await build({ logLevel: 'error' });
  server = await preview({ logLevel: 'error', preview: { port: 4179 } });
  url = server.resolvedUrls!.local[0];
});

test.afterAll(async () => {
  await server?.close();
});

test('@boot can be installed and opens with the network off', async ({ page, context }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(url);

  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  const manifest = await (await page.request.get(new URL(href!, url).href)).json();
  expect(manifest).toMatchObject({ name: 'Kampung Kita', display: 'standalone', start_url: './' });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons) expect((await page.request.get(new URL(icon.src, url).href)).ok()).toBe(true);

  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  const missing: string[] = [];
  page.on('requestfailed', (r) => missing.push(r.url()));
  await page.reload();
  await expect(page.getByTestId('hud-currency')).toContainText('300');
  await expect(page.locator('#phaser-container canvas')).toBeVisible();
  await page.waitForTimeout(4000); // the island and building art load after the first frame
  expect(missing).toEqual([]);
  expect(errors).toEqual([]);
});

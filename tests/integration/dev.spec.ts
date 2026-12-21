import { expect, test } from '@playwright/test';
import { createServer, type ViteDevServer } from 'vite';

// The dev server mounts the game twice (React StrictMode), which the built game never does.
let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  server = await createServer({ logLevel: 'error', server: { port: 4181 } });
  await server.listen();
  url = server.resolvedUrls!.local[0];
});

test.afterAll(async () => {
  await server?.close();
});

test('on the dev server nothing throws, and Home brings the town back', async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(url);
  await expect(page.getByTestId('tips')).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(4000); // a few clock ticks

  for (let i = 0; i < 4; i++) {
    await page.mouse.move(1000, 500);
    await page.mouse.down();
    await page.mouse.move(200, 150, { steps: 4 });
    await page.mouse.up();
  }
  await page.getByRole('button', { name: /^(Ke kampung|Home)$/ }).click();
  await page.waitForTimeout(1500);
  // the bush beside the camp is where Home puts it
  const box = (await page.locator('#phaser-container canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2 + 6 * 38.4, box.y + box.height / 2 + (7 * 16 - 160) * 1.2);
  await expect(page.getByTestId('logging-panel')).toBeVisible();
  expect(errors).toEqual([]);
});

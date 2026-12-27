/** A new kampung is named before it can be played, once. */
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const URL = pathToFileURL(resolve('dist-single/index.html')).href;

test('@boot asks an unnamed kampung for a name and never again', async ({ page }) => {
  await page.goto(URL);
  const input = page.getByTestId('gate-name');
  await input.pressSequentially('Desa Uji Coba');
  await expect(input).toHaveValue('Desa Uji Coba');
  await page.getByTestId('btn-gate-name').click();
  await expect(page.getByTestId('start-gate')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#phaser-container canvas')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('start-gate')).toHaveCount(0);
});

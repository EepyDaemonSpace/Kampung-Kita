import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const URL = pathToFileURL(resolve('dist-single/index.html')).href;
const SHOTS = 'production/qa/evidence/landmarks';

/** Screen position of the middle of a map tile; the camera starts centred on (5, 5) at 1.2x. */
async function tile(page: Page, x: number, y: number) {
  const box = (await page.locator('#phaser-container canvas').boundingBox())!;
  return {
    x: box.x + box.width / 2 + (x - y) * 32 * 1.2,
    y: box.y + box.height / 2 + ((x + y + 1) * 16 - 160) * 1.2,
  };
}

async function openTown(page: Page, materials: Record<string, number> = {}, patch: Record<string, unknown> = {}) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  const blank = resolve('dist-single/blank.html');
  writeFileSync(blank, '<!doctype html><title>seed</title>');
  await page.goto(pathToFileURL(blank).href);
  const save = JSON.parse(readFileSync('tests/fixtures/save-town.json', 'utf8'));
  Object.assign(save.state.materials, materials);
  Object.assign(save.state, patch);
  await page.evaluate(
    (payload) =>
      new Promise<void>((done, fail) => {
        const open = indexedDB.open('kampung_kita_db', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('saves');
        open.onerror = () => fail(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('saves', 'readwrite');
          tx.objectStore('saves').put(payload, 'guest_primary');
          tx.oncomplete = () => {
            open.result.close();
            done();
          };
        };
      }),
    save,
  );
  await page.goto(URL);
  await expect(page.getByTestId('hud-level')).toContainText(String(save.state.level), { timeout: 40_000 }); // drawn in software, loading is slow
  await page.waitForTimeout(1000);
  // the long absence shows a summary first
  const summary = page.getByTestId('btn-offline-ok');
  if (await summary.isVisible()) await summary.click();
  return errors;
}

test('@boot the finished Jembatan stands on its tiles with people crossing it; a guest is offered Google', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const { world } = JSON.parse(readFileSync('tests/fixtures/save-town.json', 'utf8')).state;
  const house = world.buildings.find((b: { definitionId: string }) => b.definitionId === 'rumah');
  const bridge = { instanceId: 'bridge', definitionId: 'landmark_jembatan', originX: 1, originY: 6, footprint: { width: 6, height: 3 }, placedAt: 0, readyAt: 0, level: 1 };
  const errors = await openTown(page, {}, {
    world: { ...world, buildings: [house, bridge] },
    projects: { jembatan: { koin: 0, goods: {}, materials: {}, done: true } },
  });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${SHOTS}/jembatan.png` });
  const middle = await tile(page, 4, 7);
  const clip = { x: middle.x - 220, y: middle.y - 160, width: 440, height: 300 };
  await page.screenshot({ path: `${SHOTS}/jembatan-near-1.png`, clip });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${SHOTS}/jembatan-near-2.png`, clip });
  await page.getByTestId('btn-settings').click();
  await expect(page.getByTestId('btn-settings-cloud')).toContainText('Masuk dengan Google');
  await page.screenshot({ path: `${SHOTS}/settings-guest.png` });
  expect(errors).toEqual([]);
});

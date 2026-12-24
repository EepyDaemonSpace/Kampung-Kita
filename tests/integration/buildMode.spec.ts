import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const URL = pathToFileURL(resolve('dist-single/index.html')).href;
const SHOTS = 'production/qa/evidence/build-mode';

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
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 40_000 }); // it covers the map until the art is in
  await page.waitForTimeout(1000);
  // the long absence shows a summary first
  const summary = page.getByTestId('btn-offline-ok');
  if (await summary.isVisible()) await summary.click();
  return errors;
}

/**
 * Presses and drags at once. Waiting for the press to be answered can take over 350 ms here (drawn in software),
 * which the game rightly reads as press-and-hold: it picks up the one field instead of drawing a box.
 */
const boxDrag = (page: Page, to: { x: number; y: number }) =>
  Promise.all([page.mouse.down(), page.mouse.move(to.x, to.y, { steps: 8 })]);

const storedInSave = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((done) => {
        const open = indexedDB.open('kampung_kita_db', 1);
        open.onsuccess = () => {
          const get = open.result.transaction('saves').objectStore('saves').get('guest_primary');
          get.onsuccess = () => {
            open.result.close();
            done(get.result.state.stored?.length ?? 0);
          };
        };
      }),
  );

for (const [name, width, height] of [['phone', 390, 844], ['desktop', 1280, 800]] as const) {
  test(`@boot build mode on a ${name}: move, undo, keep, done, and it stays after a reload`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    const errors = await openTown(page);
    const click = async (x: number, y: number) => {
      const at = await tile(page, x, y);
      await page.mouse.click(at.x, at.y);
    };
    const title = page.locator('.kk-build-hint strong');

    await page.getByTestId('btn-arrange').click();
    await expect(page.getByTestId('btn-build-menu')).toBeHidden();
    await click(6, 3);
    await expect(title).toHaveText('Rumah');
    await page.screenshot({ path: `${SHOTS}/${name}-picked.png` });
    for (const button of await page.locator('.kk-build-bar .kk-btn').all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(button).toBeInViewport();
    }
    // on the road: refused, with the reason
    await click(5, 4);
    await expect(page.getByTestId('build-reason')).toHaveAttribute('role', 'alert');
    await click(8, 7);
    await expect(title).not.toHaveText('Rumah');
    await page.getByTestId('btn-build-undo').click();
    await page.getByTestId('btn-build-redo').click();
    await click(1, 6);
    await page.getByTestId('btn-keep').click();
    await expect(page.getByTestId('stored-bldg_9')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/${name}-stored.png` });
    await page.getByTestId('btn-build-done').click();
    await expect(page.getByTestId('undo-remove')).toBeVisible();

    // drawn in software the save can take seconds, so wait for what is written, not for a fixed time
    await expect.poll(() => storedInSave(page), { timeout: 30_000 }).toBe(1);
    await page.reload();
    await expect(page.locator('#splash')).toHaveCount(0, { timeout: 40_000 });
    await page.getByTestId('btn-arrange').click();
    await page.waitForTimeout(1000);
    await expect(page.getByTestId('stored-bldg_9')).toBeVisible();
    await click(8, 7);
    await expect(title).toHaveText('Rumah');
    // cancel leaves the town as it was
    await click(6, 3);
    await page.getByTestId('btn-build-cancel').click();
    await page.getByTestId('btn-arrange').click();
    await click(8, 7);
    await expect(title).toHaveText('Rumah');
    expect(errors).toEqual([]);
  });
}

test('@boot build mode: a box of fields moves as one, and the keys work', async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await openTown(page);
  await page.getByTestId('btn-arrange').click();
  await page.getByTestId('btn-many').click();
  // drag a box over the two rows of fields
  const from = await tile(page, 1, 1);
  const to = await tile(page, 3, 2);
  await page.mouse.move(from.x, from.y - 40);
  await page.mouse.move(from.x, from.y);
  await boxDrag(page, to);
  await page.mouse.up();
  // the press began on a field that was not yet picked, so it drew a box
  await expect(page.getByTestId('btn-many')).toContainText('(6)');
  const down = await tile(page, 1, 3);
  await page.mouse.click(down.x, down.y);
  await expect(page.getByTestId('btn-build-undo')).toBeEnabled();
  await page.screenshot({ path: `${SHOTS}/desktop-many.png` });
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('btn-build-undo')).toBeDisabled();
  await page.getByTestId('btn-many').click();

  // the keys alone: walk the cursor to the house, pick it up, turn it, move it, sell it
  const house = await tile(page, 6, 3);
  await page.mouse.click(house.x, house.y);
  await page.keyboard.press('r');
  await expect(page.getByTestId('btn-build-undo')).toBeEnabled();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('build-reason')).toBeVisible();
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('btn-sell')).toHaveText('Yakin jual?');
  await page.keyboard.press('s');
  await expect(page.getByTestId('stored-bldg_1')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('build-mode')).toBeHidden();
  expect(errors).toEqual([]);
});

const layoutInSave = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<Record<string, string>>((done) => {
        const open = indexedDB.open('kampung_kita_db', 1);
        open.onsuccess = () => {
          const get = open.result.transaction('saves').objectStore('saves').get('guest_primary');
          get.onsuccess = () => {
            open.result.close();
            const list: Array<{ instanceId: string; originX: number; originY: number }> = get.result.state.world.buildings;
            done(Object.fromEntries(list.map((b) => [b.instanceId, `${b.originX},${b.originY}`])));
          };
        };
      }),
  );

test('@boot build mode: eleven things rearranged are where they were left after a reload; replace and sell work', async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await openTown(page);
  const click = async (x: number, y: number) => {
    const at = await tile(page, x, y);
    await page.mouse.click(at.x, at.y);
  };
  const move = async (from: [number, number], to: [number, number]) => {
    await click(...from);
    await click(...to);
  };
  await page.getByTestId('btn-arrange').click();

  // the six fields as one box, one row down
  await page.getByTestId('btn-many').click();
  const a = await tile(page, 1, 1);
  const b = await tile(page, 3, 2);
  await page.mouse.move(a.x, a.y);
  await boxDrag(page, b);
  await page.mouse.up();
  await expect(page.getByTestId('btn-many')).toContainText('(6)');
  await click(1, 3);
  await page.getByTestId('btn-many').click();

  await move([0, 0], [0, 3]);
  await move([8, 2], [8, 4]);
  await move([6, 3], [8, 7]);
  await move([7, 0], [7, 2]);
  // press and hold, then drag
  const lamp = await tile(page, 4, 6);
  const below = await tile(page, 4, 8);
  await page.mouse.move(lamp.x, lamp.y);
  await page.mouse.down();
  await page.waitForTimeout(2000);
  await page.mouse.move(below.x, below.y, { steps: 8 });
  await page.mouse.up();
  await page.screenshot({ path: `${SHOTS}/desktop-rearranged.png` });
  await page.getByTestId('btn-build-done').click();

  const want = {
    bldg_2: '1,3', bldg_3: '2,3', bldg_4: '3,3', bldg_5: '1,4', bldg_6: '2,4', bldg_7: '3,4',
    bldg_11: '0,3', bldg_12: '8,4', bldg_10: '7,2', bldg_1: '8,7', bldg_13: '4,8',
  };
  await expect.poll(() => layoutInSave(page), { timeout: 30_000 }).toMatchObject(want);
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 40_000 });
  await page.getByTestId('btn-arrange').click();
  await expect.poll(() => layoutInSave(page)).toMatchObject(want);

  // the rice mill for another workshop, then sell the lamp
  await click(1, 6);
  await page.getByTestId('btn-replace').click();
  // keeping is the default; selling has to be chosen
  await expect(page.getByTestId('swap-keep')).toHaveAttribute('aria-pressed', 'true');
  const swap = page.locator('[data-testid^="swap-to-"]').first();
  await page.screenshot({ path: `${SHOTS}/desktop-replace.png` });
  // the same menu fits a phone; the list of buildings scrolls in its own row
  await page.setViewportSize({ width: 390, height: 844 });
  for (const id of ['swap-keep', 'swap-sell', 'btn-build-cancel', 'btn-build-done']) await expect(page.getByTestId(id)).toBeInViewport();
  await page.screenshot({ path: `${SHOTS}/phone-replace.png` });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByTestId('swap-sell').click();
  await expect(page.getByTestId('swap-sell')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('swap-keep').click();
  await swap.click();
  await expect(page.getByTestId('stored-bldg_9')).toBeVisible();
  await click(4, 8);
  await page.getByTestId('btn-sell').click();
  await page.getByTestId('btn-sell').click();
  await page.getByTestId('btn-build-done').click();
  await expect
    .poll(async () => {
      const layout = await layoutInSave(page);
      return [layout.bldg_9, layout.bldg_13, Object.values(layout).includes('1,6')];
    }, { timeout: 30_000 })
    .toEqual([undefined, undefined, true]);
  expect(errors).toEqual([]);
});

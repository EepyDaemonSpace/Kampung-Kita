/** Release 2 and 3 screens (GDD v3 §18, §19), in the built game. */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const URL = pathToFileURL(resolve('dist-single/index.html')).href;
const SHOTS = 'production/qa/evidence/release2';
const AUGUST = new Date(2026, 7, 12, 9); // a celebration is on

/** A level-50 town with a full lumbung. */
async function openLateTown(page: Page, patch: Record<string, unknown> = {}) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  await page.clock.install({ time: AUGUST });
  const blank = resolve('dist-single/blank.html');
  writeFileSync(blank, '<!doctype html><title>seed</title>');
  await page.goto(pathToFileURL(blank).href);
  const save = JSON.parse(readFileSync('tests/fixtures/save-town.json', 'utf8'));
  // everything the town could be asked for
  const economy = JSON.parse(readFileSync('src/data/balance/economy.json', 'utf8'));
  const made = Object.keys(economy.recipes).filter((id) => !economy.recipes[id].gives); // a mine dig is not a good
  const goods = [...Object.keys(economy.crops), ...made, 'telur', 'susu', 'lele', 'garam', 'kakao', 'sagu'];
  Object.assign(save.state, {
    level: 50,
    xp: 400000,
    currency: 50000,
    lastSimAt: AUGUST.getTime(),
    inventory: { capacity: 20000, items: Object.fromEntries(goods.map((id) => [id, 300])) },
  });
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
  await expect(page.getByTestId('hud-currency')).toContainText('50', { timeout: 40_000 });
  await page.waitForTimeout(1500);
  const summary = page.getByTestId('btn-offline-ok');
  if (await summary.isVisible()) await summary.click();
  return errors;
}

for (const [name, viewport] of [['desktop', { width: 1280, height: 720 }], ['phone', { width: 390, height: 844 }]] as const) {
  test(`truck, boat, race and celebrations work at ${name} size`, async ({ browser }) => {
    test.setTimeout(400_000);
    mkdirSync(SHOTS, { recursive: true });
    const context = await browser.newContext({ viewport, hasTouch: name === 'phone', isMobile: name === 'phone' });
    const page = await context.newPage();
    const errors = await openLateTown(page);

    await page.getByTestId('btn-town').click();
    await page.getByTestId('town-tab-region').click();
    for (const i of [0, 1, 2]) await page.getByTestId(`btn-load-truck-${i}`).click({ timeout: 15_000 });
    await page.screenshot({ path: `${SHOTS}/${name}-truck.png` });
    await page.getByTestId('btn-send-truck').click();
    await expect(page.getByTestId('truck-status')).toContainText(/\d:\d\d/);
    await page.getByTestId('btn-sail-bali').click();
    await expect(page.getByTestId('voyage-status')).toContainText('Bali');
    await page.getByTestId('btn-paddle-nasi_goreng-300').click();
    await expect(page.getByTestId('race-status')).toContainText(': 0'); // the first tap only asks
    await page.getByTestId('btn-paddle-nasi_goreng-300').click();
    await expect(page.getByTestId('race-status')).not.toContainText(': 0');
    await page.screenshot({ path: `${SHOTS}/${name}-region.png` });

    await page.getByTestId('town-back').click();
    await page.getByTestId('town-tab-tasks').click();
    await page.getByTestId('btn-celebrate-0').click();
    await expect(page.getByTestId('btn-celebrate-0')).toHaveCount(0);
    await page.screenshot({ path: `${SHOTS}/${name}-celebration.png` });

    await page.getByTestId('btn-town').click();
    await page.getByTestId('btn-build-menu').click();
    await page.getByTestId('tab-farm').click();
    await expect(page.getByTestId('build-card-kandang_komodo')).toBeVisible();
    await page.getByTestId('build-card-kandang_komodo').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${name}-park.png` });
    await page.getByTestId('tab-kitchen').click();
    await expect(page.getByTestId('build-card-tambang')).toBeVisible();

    expect(errors).toEqual([]);
    await context.close();
  });
}

/** Screen position of the middle of a map tile; the camera starts centred on (5, 5) at 1.2x. */
async function tile(page: Page, x: number, y: number) {
  const box = (await page.locator('#phaser-container canvas').boundingBox())!;
  return { x: box.x + box.width / 2 + (x - y) * 32 * 1.2, y: box.y + box.height / 2 + ((x + y + 1) * 16 - 160) * 1.2 };
}

test('a road is taken up, a short recipe names its source, and the last project throws a festival', async ({ browser }) => {
  test.setTimeout(400_000);
  mkdirSync(SHOTS, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const errors = await openLateTown(page, {
    inventory: { capacity: 200, items: {} },
    projects: { balai_desa: { koin: 19999, goods: { tumpeng: 5, klepon: 20 }, materials: { genteng: 15, papan: 15, paku: 15 }, done: false } },
  });

  const road = await tile(page, 5, 8); // a stretch nothing stands in front of
  await page.mouse.click(road.x, road.y);
  await page.screenshot({ path: `${SHOTS}/road-sheet.png` });
  await page.getByTestId('btn-remove-road').click({ timeout: 20_000 });
  await expect(page.getByTestId('road-panel')).toHaveCount(0);
  await page.mouse.click(road.x, road.y);
  await expect(page.getByTestId('road-panel')).toHaveCount(0); // plain ground now

  const mill = await tile(page, 1.5, 6.5);
  await page.mouse.click(mill.x, mill.y);
  await expect(page.getByTestId('source-padi')).toContainText('Sawah');
  await page.screenshot({ path: `${SHOTS}/recipe-source.png` });
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await page.getByTestId('btn-town').click();
  await page.getByTestId('town-tab-projects').click();
  const give = page.getByTestId('btn-give-balai_desa-koin');
  await give.click();
  await give.click();
  await page.getByTestId('btn-town').click();
  await expect(page.getByTestId('festival-modal')).toBeInViewport({ ratio: 0.95, timeout: 10_000 });
  await page.screenshot({ path: `${SHOTS}/festival.png` });
  await page.getByTestId('btn-festival-close').click();
  await expect(page.getByTestId('festival-modal')).toHaveCount(0);

  expect(errors).toEqual([]);
  await context.close();
});

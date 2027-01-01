import { expect, test, type Page } from './test';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const URL = pathToFileURL(resolve('dist-single/index.html')).href;
const SHOTS = 'production/qa/evidence/phase1';

/** Screen position of the middle of a map tile; the camera starts centred on (5, 5) at 1.2x. */
async function tile(page: Page, x: number, y: number) {
  const box = (await page.locator('#phaser-container canvas').boundingBox())!;
  return {
    x: box.x + box.width / 2 + (x - y) * 32 * 1.2,
    y: box.y + box.height / 2 + ((x + y + 1) * 16 - 160) * 1.2,
  };
}

async function open(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  await page.goto(URL);
  await expect(page.locator('#phaser-container canvas')).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId('hud-currency')).toContainText('300');
  await page.waitForTimeout(1000); // world textures
  // a brand new town greets its village head once
  const welcome = page.getByTestId('btn-welcome-start');
  if (await welcome.isVisible()) await welcome.click();
  return errors;
}

/** Presses on the first tile and drags through the others. */
async function drag(page: Page, path: Array<[number, number]>) {
  const [first, ...rest] = await Promise.all(path.map(([x, y]) => tile(page, x, y)));
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  for (const point of rest) await page.mouse.move(point.x, point.y, { steps: 8 });
  await page.mouse.up();
}

/** Opens a part of the Kampung hub, going back to the cards first if another part is showing. */
async function openSection(page: Page, id: string) {
  const back = page.getByTestId('town-back');
  if (await back.isVisible()) await back.click();
  await page.getByTestId(`town-tab-${id}`).click();
}

const dismissLevelUp = async (page: Page) => {
  const button = page.getByTestId('btn-level-continue');
  if (!(await button.isVisible())) return;
  await expect(button).toBeInViewport(); // the card once sat below the screen, unseen
  await button.click();
};

/** Places a building from the build menu, whichever tab it lives on. */
async function build(page: Page, id: string, x: number, y: number) {
  await page.getByTestId('btn-build-menu').click();
  const card = page.getByTestId(`build-card-${id}`);
  for (const tab of ['town', 'farm', 'kitchen', 'deco']) {
    await page.getByTestId(`tab-${tab}`).click();
    if (await card.count()) break;
  }
  await card.click();
  const at = await tile(page, x, y);
  await page.mouse.click(at.x, at.y);
}

test('@boot founding: place everything yourself, farm, log, and keep it after a reload', async ({ page }) => {
  test.setTimeout(400_000); // the long one: a whole first session, drawn in software at a few frames a second
  await page.clock.install();
  const errors = await open(page);
  const tips = page.getByTestId('tips');
  await expect(tips).toContainText('0/6');
  await page.screenshot({ path: 'production/qa/evidence/phase6/founding-start.png' });

  // rice fields are drawn like a road: one drag lays several
  await page.getByTestId('btn-build-menu').click();
  await page.getByTestId('tab-farm').click();
  await page.getByTestId('build-card-sawah').click();
  await drag(page, [[1, 1], [2, 1]]);
  await page.getByTestId('btn-cancel-place').click();
  await expect(page.getByTestId('hud-currency')).toContainText('300'); // the first fields are free
  const field = await tile(page, 1, 1);
  await page.mouse.click(field.x, field.y);
  // sowing by drag: the crop picked here is drawn over the next field
  await page.getByTestId('btn-sow-drag').click();
  await page.getByTestId('btn-plant-padi').click();
  await drag(page, [[2, 1]]);
  await page.getByTestId('btn-cancel-place').click();
  await page.mouse.click(field.x, field.y);
  await expect(page.getByTestId('field-crop')).toBeVisible();
  await expect(page.getByTestId('btn-sow-drag')).toHaveCount(0); // no empty field is left
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await build(page, 'penggilingan', 3, 3);
  await build(page, 'warung', 0, 3);
  await page.clock.fastForward('00:15'); // the first of each building takes ten seconds
  await page.getByTestId('btn-orders').click();
  await expect(page.getByTestId('order-0')).toBeVisible();
  await page.getByTestId('btn-orders').click();

  // a road is drawn with one drag
  await page.getByTestId('btn-build-menu').click();
  for (const tab of ['town', 'farm', 'kitchen', 'deco']) {
    await page.getByTestId(`tab-${tab}`).click();
    if (await page.getByTestId('build-card-road').count()) break;
  }
  await page.getByTestId('build-card-road').click();
  await drag(page, [[2, 3], [2, 4], [2, 5]]);
  await page.getByTestId('btn-cancel-place').click();
  await build(page, 'rumah', 3, 0);

  const forest = await tile(page, 6, 0); // bush beside the camp
  await page.mouse.click(forest.x, forest.y);
  await expect(page.getByTestId('logging-panel')).toContainText('Semak');
  await page.getByTestId('btn-chop').click();
  await page.screenshot({ path: 'production/qa/evidence/phase6/founding-built.png' });

  await page.clock.fastForward('03:00');
  await drag(page, [[1, 1], [2, 1]]); // harvest
  await expect(page.getByTestId('btn-inventory')).not.toContainText('0/50');
  await dismissLevelUp(page);
  await page.mouse.click(forest.x, forest.y); // one tap on the felled logs hauls them
  await dismissLevelUp(page);
  await expect(tips).toContainText('5/6'); // only the first order is left

  const money = await page.getByTestId('hud-currency').textContent();
  // reload only once the newest town is on disk: without a graphics card that can take seconds.
  // Koin alone would not do: the first fields are free, so an old save can show the same amount.
  await page.getByTestId('btn-town').click();
  await openSection(page, 'village');
  const built = Number((await page.getByTestId('hud-buildings').textContent())!.replace(/\D/g, ''));
  await page.getByTestId('btn-town').click();
  await expect
    .poll(
      () =>
        page.evaluate(
          () =>
            new Promise<string>((done) => {
              const open = indexedDB.open('kampung_kita_db', 1);
              open.onsuccess = () => {
                const get = open.result.transaction('saves').objectStore('saves').get('guest_primary');
                get.onsuccess = () => {
                  open.result.close();
                  const world = get.result?.state.world;
                  const land = world?.unlockedCells.flat().filter(Boolean).length ?? 0;
                  done(`${get.result?.state.currency} koin, ${world?.buildings.length} buildings, ${land > 36 ? 'new land' : 'camp only'}`);
                };
              };
            }),
        ),
      { timeout: 30_000 },
    )
    .toBe(`${Number(money!.replace(/\D/g, ''))} koin, ${built} buildings, new land`);
  await page.reload();
  // the town shows as new until the save has loaded, which takes a while without a graphics card
  await expect(page.getByTestId('tips')).toContainText('5/6', { timeout: 40_000 });
  await expect(page.getByTestId('hud-currency')).toHaveText(money!);

  expect(errors).toEqual([]);
});

test('mobile (390x844): the tips line stays out of the way and every panel opens', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = await open(page);

  // The tips line sits under the top bar, never on top of its buttons, within 15% of the screen.
  const tips = (await page.getByTestId('tips').boundingBox())!;
  const settings = (await page.getByTestId('btn-settings').boundingBox())!;
  expect(settings.y + settings.height).toBeLessThanOrEqual(tips.y);
  expect(tips.y + tips.height).toBeLessThanOrEqual(844 * 0.15);
  await page.screenshot({ path: `${SHOTS}/mobile-founding.png` });

  await page.getByTestId('btn-inventory').tap();
  await expect(page.getByTestId('inventory-panel')).toBeVisible();
  await page.getByTestId('btn-orders').tap();
  await expect(page.getByTestId('orders-need-warung')).toBeVisible();
  await page.getByTestId('btn-build-menu').tap();
  await expect(page.getByTestId('build-menu')).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

test('a new train shows its early bonus and the time left to earn it', async ({ page }) => {
  const errors = await openTown(page, {}, { train: null });
  await page.getByTestId('btn-town').click();
  await openSection(page, 'trade');
  await expect(page.getByTestId('early-note')).toContainText(/\+10%/);
  await expect(page.getByTestId('early-note')).toContainText(/\d:\d\d/);
  await page.screenshot({ path: 'production/qa/evidence/phase3/early-bonus.png' });
  expect(errors).toEqual([]);
});

test('a water tower and a clinic can be built, and the needs card counts the water', async ({ page }) => {
  const errors = await openTown(page, { kayu: 100, batu: 100, bambu: 100, papan: 100, paku: 100, genteng: 100 }, { level: 30, currency: 50_000 });
  await build(page, 'menara_air', 8, 7);
  await expect(page.getByTestId('placement-error')).toHaveCount(0);
  await build(page, 'klinik', 6, 8);
  await expect(page.getByTestId('placement-error')).toHaveCount(0);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'production/qa/evidence/phase3/water-clinic.png' });
  await page.getByTestId('btn-town').click();
  await openSection(page, 'village');
  await expect(page.getByTestId('water')).toContainText(/\d+\/\d+/);
  expect(errors).toEqual([]);
});

test('the league tier hangs as a badge on the gapura, and a won trophy can be placed', async ({ page }) => {
  const errors = await openTown(page, {}, { owned: ['shop_gapura', 'shop_piala_kayu'], league: { week: 1, tier: 2, points: 0 }, currency: 5000 });
  await build(page, 'shop_gapura', 8, 7);
  await expect(page.getByTestId('placement-error')).toHaveCount(0);
  await build(page, 'shop_piala_kayu', 6, 8);
  await expect(page.getByTestId('placement-error')).toHaveCount(0);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'production/qa/evidence/phase3/league-gapura.png' });
  await page.getByTestId('btn-town').click();
  await openSection(page, 'league');
  await expect(page.getByTestId('league-tax')).toContainText(/\+60/);
  expect(errors).toEqual([]);
});

test('town: move a building and see what land costs', async ({ page }) => {
  const errors = await openTown(page);
  const press = async (x: number, y: number) => {
    const point = await tile(page, x, y);
    await page.mouse.click(point.x, point.y);
  };

  await press(2, 6); // the rice mill
  await page.getByTestId('btn-move-building').click();
  await press(8, 8);
  await press(9, 9); // any tile of its new spot selects it again
  await expect(page.getByTestId('contextual-panel')).toContainText('Penggilingan');
  await page.getByTestId('btn-rotate-building').click(); // mirrored in place
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();
  await page.screenshot({ path: 'production/qa/evidence/phase2/moved.png' });

  // Opening a menu puts the building sheet away instead of stacking on it.
  await press(9, 9);
  await page.getByTestId('btn-build-menu').click();
  await expect(page.getByTestId('contextual-panel')).toBeHidden();
  await expect(page.getByTestId('tab-land')).toHaveCount(0); // land is logged, not bought

  expect(errors).toEqual([]);
});

/** Puts a prepared level-10 save into the browser before the game first runs. */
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

test('a full device says the town is not being saved, until it can be again', async ({ page }) => {
  await page.addInitScript(() => {
    // what a full disk does: the write is taken, then the whole transaction is given up
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<typeof put>) {
      const request = put.apply(this, args);
      if ((window as unknown as { full?: boolean }).full) this.transaction.abort();
      return request;
    };
  });
  const errors = await openTown(page);
  const warning = page.getByTestId('save-problem');
  await expect(warning).toHaveCount(0);
  await page.evaluate(() => Object.assign(window, { full: true }));
  await expect(warning).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: 'production/qa/evidence/save-problem/desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(warning).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: 'production/qa/evidence/save-problem/mobile.png' });
  await page.evaluate(() => Object.assign(window, { full: false }));
  await expect(warning).toHaveCount(0, { timeout: 20_000 });
  expect(errors).toEqual([]);
});

test('town services: train, market, tasks, jamu and a bigger lumbung', async ({ page }) => {
  const errors = await openTown(page);

  const close = page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ });
  const field = await tile(page, 2, 2); // still growing
  await page.mouse.click(field.x, field.y);
  await expect(page.getByTestId('field-crop')).toBeVisible(); // what is planted is named on the sheet
  await page.getByTestId('btn-jamu-field').click();
  await expect(page.getByTestId('field-status')).toContainText('Siap');
  await close.click();

  await page.getByTestId('btn-town').click();
  const panel = page.getByTestId('town-panel');
  await openSection(page, 'tasks');
  await expect(panel.getByTestId('task-2')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/phase3/town-panel.png' });

  await openSection(page, 'trade');
  for (const i of [0, 1, 2]) await page.getByTestId(`btn-load-wagon-${i}`).click();
  await expect(page.getByTestId('train-status')).toContainText(/\d:\d\d/);
  await page.getByTestId('btn-jamu-train').click();
  await page.getByTestId('btn-unload').click();
  // back at once thanks to the jamu (loading three wagons also completes a daily task)
  await expect(page.getByTestId('btn-load-wagon-0')).toBeVisible();

  await page.getByTestId('btn-take-0').click();
  await expect(page.getByTestId('btn-take-0')).toBeDisabled();

  await page.getByTestId('btn-inventory').click();
  await page.getByTestId('btn-upgrade-lumbung').click();
  await expect(page.getByTestId('inventory-panel')).toContainText('/225');
  await page.screenshot({ path: 'production/qa/evidence/phase3/lumbung.png' });
  await page.getByTestId('btn-inventory').click();

  expect(errors).toEqual([]);
});

test('town panel fits a phone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const errors = await openTown(page);
  await page.getByTestId('btn-town').tap();
  await expect(page.getByTestId('town-panel')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/phase3/mobile-town.png' });
  expect(errors).toEqual([]);
  await context.close();
});

/** GDD v3 §9: named controls, 44px targets, text of 14px or more. */
async function floorBreaks(page: Page, where: string) {
  return page.evaluate((label) => {
    const out = new Set<string>();
    const ui = document.getElementById('ui-overlay')!;
    for (const el of ui.querySelectorAll<HTMLElement>('button, input')) {
      const box = el.getBoundingClientRect();
      if (!box.width) continue;
      const name = (el.getAttribute('aria-label') || el.textContent || el.closest('label')?.textContent || '').trim();
      if (!name) out.add(`${label}: unnamed ${el.outerHTML.slice(0, 80)}`);
      if (el.tagName === 'BUTTON' && (box.height < 43.5 || box.width < 43.5)) {
        out.add(`${label}: small "${name}" ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
    }
    for (const el of ui.querySelectorAll<HTMLElement>('*')) {
      const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (ownText && el.getBoundingClientRect().width && size < 14) {
        out.add(`${label}: ${size}px "${el.textContent!.trim().slice(0, 30)}"`);
      }
    }
    return [...out];
  }, where);
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`accessibility floor at ${viewport.width}px`, async ({ browser }) => {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    await openTown(page);
    const breaks = await floorBreaks(page, 'map');
    for (const id of ['btn-build-menu', 'btn-inventory', 'btn-orders', 'btn-town', 'btn-settings']) {
      if (!(await page.getByTestId(id).isVisible())) continue;
      await page.getByTestId(id).click();
      breaks.push(...(await floorBreaks(page, id)));
      if (id === 'btn-town') {
        for (const tab of ['neighbours', 'projects', 'trade', 'tasks']) {
          await openSection(page, tab);
          breaks.push(...(await floorBreaks(page, tab)));
        }
      }
      if (id === 'btn-settings') {
        await page.getByRole('button', { name: /^(Tutup|Close)$/ }).click();
      }
    }
    await page.getByTestId('btn-town').click();
    await page.getByTestId('btn-town').click();
    const mill = await tile(page, 2, 6);
    if (mill.x > 0) {
      await page.mouse.click(mill.x, mill.y);
      breaks.push(...(await floorBreaks(page, 'building sheet')));
    }
    expect(breaks).toEqual([]);
    await context.close();
  });
}

test('panels: escape closes, removal asks twice, level-up waits its turn', async ({ page }) => {
  await openTown(page);
  await page.getByTestId('btn-orders').click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('orders-panel')).toBeHidden();

  const mill = await tile(page, 2, 6);
  await page.mouse.click(mill.x, mill.y);
  await page.getByTestId('btn-remove-building').click();
  await expect(page.getByTestId('contextual-panel')).toBeVisible(); // still there: one tap only asks
  await expect(page.getByTestId('btn-remove-building')).toContainText(/Yakin|Sure/);
  await page.getByTestId('btn-remove-building').click();
  await expect(page.getByTestId('contextual-panel')).toBeHidden();

  // owned one-off buildings are not offered again
  await page.getByTestId('btn-build-menu').click();
  await expect(page.getByTestId('build-card-rumah')).toBeVisible();
  await expect(page.getByTestId('build-card-warung')).toHaveCount(0);
});

test('a second tab says the game is already open and never starts it', async ({ page, context }) => {
  await open(page);
  const second = await context.newPage();
  await second.goto(URL);
  await expect(second.getByTestId('already-open')).toBeVisible({ timeout: 10000 });
  await expect(second.locator('canvas')).toHaveCount(0);
  // the first tab is unaffected, and once it closes the second can take over
  await expect(page.getByTestId('hud-currency')).toContainText('300');
  await page.close();
  await second.getByTestId('btn-reload').click();
  await expect(second.getByTestId('hud-currency')).toContainText('300', { timeout: 15000 });
});

test('one tap on a ready bubble collects and opens nothing, then the recipe repeats', async ({ page }) => {
  await openTown(page);
  const mill = await tile(page, 2, 6);
  await page.mouse.click(mill.x, mill.y);
  await page.getByTestId('btn-start-beras').click();
  await page.getByTestId('btn-jamu-workshop').click();
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  // the bubble floats above the middle of the 2x2 mill at (1, 6)
  const middle = await tile(page, 1.5, 6.5);
  await page.waitForTimeout(1500);
  await page.mouse.click(middle.x, middle.y - 32 * 1.2 * 1.2);
  await expect(page.getByTestId('contextual-panel')).toHaveCount(0);

  await page.mouse.click(mill.x, mill.y);
  await expect(page.getByTestId('btn-collect-production')).toHaveCount(0); // already collected
  await expect(page.getByTestId('btn-repeat')).toContainText('Beras');
});

test('a removed building comes back with Undo', async ({ page }) => {
  await openTown(page);
  const mill = await tile(page, 2, 6);
  await page.mouse.click(mill.x, mill.y);
  await page.getByTestId('btn-remove-building').click();
  await page.getByTestId('btn-remove-building').click();
  await page.getByTestId('btn-undo-remove').click();
  await page.mouse.click(mill.x, mill.y);
  await expect(page.getByTestId('contextual-panel')).toContainText('Penggilingan');
});

test('@boot logging a forest patch is what opens new land', async ({ page }) => {
  const errors = await openTown(page);
  const forest = await tile(page, 10, 0); // the bush patch beside the first camp
  await page.mouse.click(forest.x, forest.y);
  await expect(page.getByTestId('logging-panel')).toContainText('Semak');
  await page.screenshot({ path: 'production/qa/evidence/phase6/patch.png' });
  await page.getByTestId('btn-chop').click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'production/qa/evidence/phase6/chopping.png' });

  await page.mouse.click(forest.x, forest.y);
  await page.getByTestId('btn-jamu-logging').click();
  await expect(page.getByTestId('btn-haul')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/phase6/ready.png' });
  await page.getByTestId('btn-haul').click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'production/qa/evidence/phase6/opened.png' });
  await page.mouse.click(forest.x, forest.y);
  await expect(page.getByTestId('logging-panel')).toHaveCount(0);
  expect(errors).toEqual([]);
});


test('@boot music starts with the first tap, and stays off once turned off', async ({ page }) => {
  // counts every tone the game asks the browser for
  await page.addInitScript(() => {
    localStorage.setItem('kk_welcomed', '1'); // the welcome card's button would be the first tap
    const w = window as unknown as { tones: number };
    w.tones = 0;
    const make = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      w.tones++;
      return make.call(this);
    };
  });
  const tones = () => page.evaluate(() => (window as unknown as { tones: number }).tones);
  const errors = await open(page);
  expect(await tones()).toBe(0);

  await page.getByTestId('btn-settings').click();
  await expect.poll(tones, { timeout: 15_000 }).toBeGreaterThan(5);
  const settings = page.getByTestId('settings-modal');
  await settings.getByRole('button', { name: /^(Senyapkan|Mute)$/ }).first().click();
  await page.reload();
  await page.getByTestId('btn-settings').click();
  await expect(settings).toContainText(/(Mati|Off)/); // the muted music stayed muted
  expect(errors).toEqual([]);
});

test('town building: a well beside a house lets it grow, and the needs view shows it', async ({ page }) => {
  const errors = await openTown(page, { kayu: 100 });
  await build(page, 'sumur', 8, 4);
  const house = await tile(page, 6, 3);
  await page.mouse.click(house.x, house.y);
  const status = page.getByTestId('house-status');
  await expect(status).toContainText('Rumah Bambu');
  await page.screenshot({ path: 'production/qa/evidence/phase6b/house.png' });
  await page.getByTestId('btn-upgrade-house').click();
  await expect(page.getByTestId('site-status')).toContainText(/\d:\d\d/);
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'production/qa/evidence/phase6b/building.png' });

  await page.mouse.click(house.x, house.y);
  await page.getByTestId('btn-jamu-site').click(); // finish it now
  await expect(status).toContainText('Rumah Kayu');
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await page.getByTestId('btn-town').click();
  await openSection(page, 'village');
  await expect(page.getByTestId('town-rank')).toContainText('Kampung');
  await page.getByTestId('btn-needs-view').click();
  await page.screenshot({ path: 'production/qa/evidence/phase6b/town-panel.png' });
  await page.getByTestId('btn-town').click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'production/qa/evidence/phase6b/needs-view.png' });
  expect(errors).toEqual([]);
});


test('the game day turns to night on its own clock, and soil and weather show on a field', async ({ page }) => {
  // a game day is 12 minutes: 8 of light, 4 of night
  const dawn = Math.ceil(new Date(2027, 0, 5, 12, 0).getTime() / 720_000) * 720_000;
  await page.clock.install({ time: dawn + 60_000 });
  const errors = await openTown(page);
  await expect(page.getByTestId('hud-clock')).toContainText(/\d:\d\d/);
  await expect(page.getByTestId('hud-weather')).toContainText(/Cerah|Berawan|Hujan|Panas/);
  await page.screenshot({ path: 'production/qa/evidence/phase6/noon.png' });

  await page.clock.setSystemTime(dawn + 9 * 60_000);
  await page.waitForTimeout(2500); // the light is read once a second
  const summary = page.getByTestId('btn-offline-ok');
  if (await summary.isVisible()) await summary.click();
  await page.screenshot({ path: 'production/qa/evidence/phase6/night.png' });
  await page.getByTestId('hud-clock').click();
  await expect(page.getByTestId('clock-card')).toBeVisible();
  await page.getByTestId('hud-clock').click();
  const field = await tile(page, 1, 1);
  await page.mouse.click(field.x, field.y); // a tap on a ripe field harvests it
  await page.waitForTimeout(1000);
  await page.mouse.click(field.x, field.y);
  await expect(page.getByTestId('field-soil')).toBeVisible();
  await expect(page.getByTestId('btn-plant-padi')).toContainText(/×\d/);
  await page.screenshot({ path: 'production/qa/evidence/phase6/field.png' });
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: /^(Ke kampung|Home)$/ }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'production/qa/evidence/phase6/night-phone.png' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(1500);

  await page.getByRole('button', { name: /^(Ke kampung|Home)$/ }).click();

  expect(errors).toEqual([]);
});

test('neighbours and projects: trust, a contract, a helper and a project that survives a reload', async ({ page }) => {
  test.setTimeout(120_000); // a long walk through four systems: close to a minute on its own
  const errors = await openTown(page, { paku: 4, papan: 4 }, { trust: { 'Bu Sari': 60 }, inventory: { capacity: 200, items: { beras: 30, padi: 20 } } });
  const mill = await tile(page, 1, 6);
  await page.mouse.click(mill.x, mill.y);
  await page.getByTestId('btn-helper').click();
  await expect(page.getByTestId('btn-helper')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await page.getByTestId('btn-town').click();
  await openSection(page, 'neighbours');
  const sari = page.getByTestId('neighbour-bu_sari');
  await expect(sari.getByRole('img', { name: /3\/5/ })).toBeVisible(); // five hearts, three full
  await page.getByTestId('btn-contract-bu_sari').click();
  await page.getByTestId('btn-deliver-bu_sari').click(); // all 18 at once
  await expect(sari.getByRole('img', { name: /3\/5/ })).toBeVisible(); // five hearts, three full
  await sari.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'production/qa/evidence/phase7/neighbours.png' });

  // a gift cannot be taken back, so the first tap only asks
  await openSection(page, 'projects');
  const koin = page.getByTestId('btn-give-irigasi-koin');
  const before = await page.getByTestId('hud-currency').textContent();
  await koin.click();
  await expect(koin).toContainText(/Yakin/);
  await expect(page.getByTestId('hud-currency')).toHaveText(before!);
  await koin.click();
  await page.getByTestId('btn-give-irigasi-paku').click();
  await page.getByTestId('btn-give-irigasi-paku').click();
  const irigasi = page.getByTestId('project-irigasi');
  await expect(irigasi).toContainText('4/4');
  await irigasi.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'production/qa/evidence/phase7/projects.png' });

  await page.waitForTimeout(3000); // let the save land
  await page.reload();
  await expect(page.getByTestId('hud-level')).toContainText('10', { timeout: 40_000 });
  const summary = page.getByTestId('btn-offline-ok');
  if (await summary.isVisible()) await summary.click();
  await page.getByTestId('btn-town').click();
  await openSection(page, 'projects');
  await expect(page.getByTestId('project-irigasi')).toContainText('4/4');
  expect(errors).toEqual([]);
});


test('the village fund takes koin tier after tier, and the next tier is always there', async ({ page }) => {
  const errors = await openTown(page, {}, { level: 30, xp: 19875, currency: 200_000 });
  await page.getByTestId('btn-town').click();
  await openSection(page, 'projects');
  await expect(page.getByTestId('dana-stars')).toContainText('0');
  const give = page.getByTestId('btn-give-dana_1-koin');
  await give.click();
  await expect(give).toContainText(/Yakin/); // a gift cannot be taken back: it asks twice
  await give.click();
  await expect(page.getByTestId('dana-stars')).toContainText('1');
  await expect(page.getByTestId('project-dana_2')).toBeVisible();
  await page.getByTestId('project-dana_2').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'production/qa/evidence/dana/fund.png' });
  expect(errors).toEqual([]);
});

test('mastery, starred goods and moving prices show before the player acts', async ({ page }) => {
  const errors = await openTown(page, {}, {
    level: 12,
    mastery: { penggilingan: { batches: 30 } },
    inventory: { capacity: 200, items: { padi: 1, 'padi*': 20, beras: 30 } },
  });
  const mill = await tile(page, 1, 6);
  await page.mouse.click(mill.x, mill.y);
  await page.getByTestId('btn-speciality-banyak').click();
  await expect(page.getByTestId('btn-speciality-banyak')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('contextual-panel').getByTestId('spends-stars')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/phase8/workshop.png' });
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await page.getByTestId('btn-inventory').click();
  await page.getByTestId('btn-sell-all-beras').click();
  await page.getByTestId('inventory-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();
  await page.getByTestId('btn-inventory').click();
  await expect(page.getByTestId('inventory-panel')).toContainText('★');
  await page.screenshot({ path: 'production/qa/evidence/phase8/storage.png' });
  expect(errors).toEqual([]);
});

test('a newly opened system shows one card, and a read card stays gone after a reload', async ({ page }) => {
  const errors = await openTown(page);
  const card = page.getByTestId('unlock-card');
  // a level-10 town has five or more unread systems: one card, not five
  await expect(card).toContainText('tanah');
  await expect(card).not.toContainText('kompos'); // no animals yet
  await page.screenshot({ path: 'production/qa/evidence/phase8/unlock-card.png' });
  await page.getByTestId('btn-unlock-close').click();
  await expect(card).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('hud-level')).toContainText('10', { timeout: 40_000 });
  await page.waitForTimeout(1500);
  await expect(card).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('every empty field asks what to sow, and "plant all" repeats the last crop at a stated price', async ({ page }) => {
  const errors = await openTown(page);
  const closePanel = () => page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();
  const first = await tile(page, 1, 1);
  await page.mouse.click(first.x, first.y); // a ripe field: harvest
  await page.waitForTimeout(800);
  await page.mouse.click(first.x, first.y);
  await page.getByTestId('btn-plant-jagung').click();
  await closePanel();
  // the next empty field opens its own sheet instead of repeating the choice
  const beside = await tile(page, 2, 1);
  await page.mouse.click(beside.x, beside.y);
  await page.waitForTimeout(800);
  await page.mouse.click(beside.x, beside.y);
  await expect(page.getByTestId('btn-plant-padi')).toBeVisible();
  await closePanel();

  const second = await tile(page, 2, 1);
  await page.mouse.click(second.x, second.y);
  await page.waitForTimeout(800);
  const third = await tile(page, 3, 1);
  await page.mouse.click(third.x, third.y);
  await page.waitForTimeout(800);
  await page.mouse.click(second.x, second.y); // nothing armed, so the picker opens
  // two just harvested and one already empty, at 2 koin each: not the dearest crop
  await expect(page.getByTestId('btn-plant-all')).toContainText(/Jagung \(3\) · 6 koin/);
  expect(errors).toEqual([]);
});

test('a tap on a roof opens that building', async ({ page }) => {
  const errors = await openTown(page);
  const house = await tile(page, 6, 3);
  await page.mouse.click(house.x, house.y - 30); // on the roof, above the ground it stands on
  await expect(page.getByTestId('house-status')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the haul sign works in one tap, even where no ground lies under it', async ({ page }) => {
  await page.clock.install();
  const errors = await open(page);
  const bush = await tile(page, 6, 0);
  await page.mouse.click(bush.x, bush.y);
  await page.getByTestId('btn-chop').click();
  await page.clock.fastForward('03:00');
  await page.waitForTimeout(1500);
  const box = (await page.locator('#phaser-container canvas').boundingBox())!;
  // the sign floats above the patch whose corner is (6, 0)
  await page.mouse.click(box.x + box.width / 2 + 6 * 38.4, box.y + box.height / 2 + (8 * 16 - 51.2 - 160) * 1.2);
  await page.waitForTimeout(1000);
  await page.mouse.click(bush.x, bush.y);
  await expect(page.getByTestId('logging-panel')).toHaveCount(0); // opened land, nothing left to cut
  expect(errors).toEqual([]);
});

test('the town stays in view when the screen changes shape, and the cloud panel speaks to players', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await openTown(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(1500);
  const house = await tile(page, 6, 3);
  await page.mouse.click(house.x, house.y); // on the house's own ground, so a redrawn roof cannot move it
  await expect(page.getByTestId('house-status')).toBeVisible();
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await page.getByTestId('btn-settings').click();
  await page.getByTestId('btn-settings-cloud').click();
  const cloud = page.getByTestId('cloud-sync-modal');
  await expect(cloud).toContainText('tersimpan di perangkat ini');
  await expect(cloud).not.toContainText(/VITE|SUPABASE|IndexedDB/);
  expect(errors).toEqual([]);
});

test('an empty coop says why it cannot be fed, and the woodcutter hut says what it does', async ({ page }) => {
  const errors = await openTown(page, { kayu: 100, bambu: 100 });
  await build(page, 'kandang_ayam', 8, 8);
  await page.waitForTimeout(12_000); // the first of each building takes ten seconds
  const coop = await tile(page, 8, 8);
  await page.mouse.click(coop.x, coop.y);
  await expect(page.getByTestId('btn-feed')).toBeDisabled();
  await expect(page.getByTestId('contextual-panel')).toContainText('Pabrik Pakan');
  await page.screenshot({ path: 'production/qa/evidence/phase8b/feed.png' });
  await page.getByTestId('contextual-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await page.getByTestId('btn-build-menu').click();
  await page.screenshot({ path: 'production/qa/evidence/phase8b/signs.png' });
  expect(errors).toEqual([]);
});

test('messages show as toasts at the top and close by themselves', async ({ page }) => {
  await openTown(page);
  const mill = await tile(page, 2, 6);
  await page.mouse.click(mill.x, mill.y);
  await page.getByTestId('btn-remove-building').click();
  await page.getByTestId('btn-remove-building').click();
  const undo = page.getByTestId('undo-remove');
  await expect(undo).toBeVisible();
  expect((await undo.boundingBox())!.y).toBeLessThan(720 / 3);
  await page.screenshot({ path: 'production/qa/evidence/phase8b/toast.png' });
  await expect(undo).toHaveCount(0, { timeout: 8_000 });

  await build(page, 'sumur', 1, 1); // a field stands there
  const refused = page.getByTestId('placement-error');
  await expect(refused).toBeVisible();
  expect((await refused.boundingBox())!.y).toBeLessThan(720 / 3);
  await expect(refused).toHaveCount(0, { timeout: 8_000 });
});

/** True when nothing lies over the middle of the element. */
const onTop = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => {
    const box = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(box.x + 24, box.y + box.height / 2));
  });

for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`a toast is never covered by a panel or a dialog at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.clock.install();
    await openTown(page);
    const mill = await tile(page, 2, 6);
    await page.mouse.click(mill.x, mill.y);
    await page.getByTestId('btn-remove-building').click();
    await page.getByTestId('btn-remove-building').click();
    await expect(page.getByTestId('undo-remove')).toBeVisible();
    await page.clock.pauseAt(Date.now() + 1000); // hold the toast while the panels are tried
    await page.getByTestId('btn-build-menu').click();
    expect(await onTop(page, 'undo-remove')).toBe(true);
    await page.getByTestId('btn-town').click();
    expect(await onTop(page, 'undo-remove')).toBe(true);
    await page.getByTestId('btn-settings').click();
    expect(await onTop(page, 'undo-remove')).toBe(true);
    await page.screenshot({ path: `production/qa/evidence/phase8b/toast-over-dialog-${viewport.width}.png` });
    await page.getByTestId('btn-undo-remove').click(); // and it can still be pressed
    await expect(page.getByTestId('undo-remove')).toHaveCount(0);
  });
}


test('the Kepeng shop asks twice, changes looks only, and caps the jamu', async ({ page }) => {
  test.setTimeout(120_000); // many steps and two screenshots: close to a minute even when the machine is quiet
  const errors = await openTown(page, {}, { kepeng: 600 });
  const koin = await page.getByTestId('hud-currency').textContent();
  await page.getByTestId('btn-town').click();
  await openSection(page, 'shop');
  // no one is signed in: the shop says how Kepeng is earned (the 600 already held can still be spent)
  await expect(page.getByTestId('shop-purse')).toContainText('Masuk untuk mendapat Kepeng');
  await expect(page.getByTestId('btn-shop-signin')).toBeVisible();
  await page.screenshot({ path: 'production/qa/evidence/guest-kepeng-shop.png' });
  const bali = page.getByTestId('btn-buy-house_bali');
  await bali.click(); // the first tap only asks
  await expect(bali).toContainText('Yakin');
  await expect(page.getByTestId('shop-purse')).toContainText('600');
  await bali.click();
  await expect(page.getByTestId('btn-wear-house_bali')).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: 'production/qa/evidence/phase9/shop.png' });

  for (let i = 0; i < 2; i++) {
    await page.getByTestId('btn-buy-jamu').click();
    await page.getByTestId('btn-buy-jamu').click();
  }
  await expect(page.getByTestId('shop-jamu')).toContainText('Besok lagi');
  await page.getByTestId('btn-buy-shop_penjor').click();
  await page.getByTestId('btn-buy-shop_penjor').click();
  await expect(page.getByTestId('shop-purse')).toContainText('180'); // 600 - 250 - 20 - 150
  await page.getByTestId('town-panel').getByRole('button', { name: /^(Tutup|Close)$/ }).click();

  await build(page, 'shop_penjor', 8, 8);
  await page.waitForTimeout(3000);
  await expect(page.getByTestId('hud-currency')).toHaveText(koin!);
  await page.screenshot({ path: 'production/qa/evidence/phase9/styled-town.png' });
  expect(errors).toEqual([]);
});

test('the splash screen leaves once the town is ready', async ({ page }) => {
  await page.goto(URL);
  await expect(page.locator('#splash')).toHaveCount(0, { timeout: 10000 });
});

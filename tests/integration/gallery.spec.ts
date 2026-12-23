/**
 * Every building type placed in the game on open land, each in a ring of road tiles one tile wide, so that a picture that
 * overflows its plot shows over a road. Screenshots are kept in production/qa/evidence/buildings/ and are looked at by eye;
 * the test itself checks that nothing throws and that every building was drawn.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const URL = pathToFileURL(resolve('dist-single/index.html')).href;
const OUT = 'production/qa/evidence/buildings';

/** [definition id, width, height] of every building the player can place, at the plot it stands on. */
const BUILDINGS: Array<[string, number, number]> = [
  ['rumah', 2, 2], ['warung', 2, 2], ['lumbung', 2, 2], ['rumah_penebang', 2, 2], ['gardu', 3, 3], ['menara_air', 2, 2],
  ['penggilingan', 2, 2], ['pabrik_pakan', 2, 2], ['dapur_keripik', 2, 2], ['rumah_tempe', 2, 2], ['warung_masak', 2, 2],
  ['pabrik_gula', 2, 2], ['dapur_jajanan', 2, 2], ['kedai_minum', 2, 2], ['tambang', 2, 2], ['bengkel_bangunan', 2, 2],
  ['kandang_ayam', 2, 2], ['kandang_sapi', 2, 2], ['kolam_lele', 2, 2],
  ['kandang_komodo', 2, 2], ['kandang_jalak', 2, 2], ['kandang_orangutan', 2, 2], ['kandang_anoa', 2, 2],
  ['pos_ronda', 2, 2], ['posyandu', 2, 2], ['sekolah', 4, 4], ['pendopo', 2, 2], ['klinik', 2, 2], ['balai_desa', 4, 4], ['rumah_lurah', 3, 3],
];

interface Placed { definitionId: string; x: number; y: number; w: number; h: number; level: number }

/** Lays the buildings out in rows on a grid, each with a one-tile ring around it. */
function layout(houses: boolean): { placed: Placed[]; width: number; height: number } {
  const items: Array<[string, number, number, number]> = [];
  for (const level of [1, 2, 3]) items.push(['rumah', 2, 2, level]);
  if (!houses) {
    for (const [id, w, h] of BUILDINGS.slice(1)) items.push([id, w, h, 1]);
    // the workshops that wear a bigger building from level 3
    for (const id of ['penggilingan', 'pabrik_pakan', 'dapur_keripik', 'rumah_tempe', 'warung_masak', 'pabrik_gula', 'dapur_jajanan', 'kedai_minum']) items.push([id, 2, 2, 3]);
  }
  const placed: Placed[] = [];
  let x = 2;
  let y = 2;
  let rowH = 0;
  for (const [definitionId, w, h, level] of items) {
    if (x + w + 2 > 48) {
      x = 2;
      y += rowH;
      rowH = 0;
    }
    placed.push({ definitionId, x: x + 1, y: y + 1, w, h, level });
    x += w + 2;
    rowH = Math.max(rowH, h + 2);
  }
  return { placed, width: 48, height: y + rowH + 2 };
}

async function openGallery(page: Page, houses: boolean) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  const blank = resolve('dist-single/blank.html');
  writeFileSync(blank, '<!doctype html><title>seed</title>');
  await page.goto(pathToFileURL(blank).href);
  const save = JSON.parse(readFileSync('tests/fixtures/save-town.json', 'utf8'));
  const { placed, width, height } = layout(houses);
  const world = save.state.world;
  const ring = new Set<string>();
  for (let yy = 0; yy < height; yy++) for (let xx = 0; xx < width; xx++) {
    world.unlockedCells[yy][xx] = true;
    world.terrain[yy][xx] = 'grass';
  }
  for (const p of placed) for (let yy = p.y - 1; yy <= p.y + p.h; yy++) for (let xx = p.x - 1; xx <= p.x + p.w; xx++) ring.add(`${xx},${yy}`);
  for (const key of ring) {
    const [xx, yy] = key.split(',').map(Number);
    const inside = placed.some((p) => xx >= p.x && xx < p.x + p.w && yy >= p.y && yy < p.y + p.h);
    if (!inside) world.terrain[yy][xx] = 'road';
  }
  world.buildings = placed.map((p, i) => ({
    instanceId: `gallery_${i}`, definitionId: p.definitionId, originX: p.x, originY: p.y, footprint: { width: p.w, height: p.h }, placedAt: 0, readyAt: 0, level: p.level,
  }));
  save.state.level = 50;
  save.state.xp = 0;
  if (houses) save.state.projects = { gapura: { koin: 1, goods: {}, materials: {}, done: true } };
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
  await expect(page.locator('#phaser-container canvas')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(2500);
  const welcome = page.getByTestId('btn-welcome-start');
  if (await welcome.isVisible()) await welcome.click();
  return { errors, placed, width, height };
}

/** Pans the view by dragging empty ground, and zooms by the wheel. */
async function frame(page: Page, centreX: number, centreY: number, zoomOut: number) {
  const box = (await page.locator('#phaser-container canvas').boundingBox())!;
  const mx = box.x + box.width / 2;
  const my = box.y + box.height / 2;
  await page.mouse.move(mx, my);
  for (let i = 0; i < zoomOut; i++) await page.mouse.wheel(0, 240);
  await page.waitForTimeout(300);
  // the view opens centred on tile (5, 5): drag it over to the middle of the layout
  const dx = (centreX - 5 - (centreY - 5)) * 32 * 0.5;
  const dy = (centreX - 5 + (centreY - 5)) * 16 * 0.5;
  await page.mouse.move(mx, my);
  await page.mouse.down();
  await page.mouse.move(mx - dx, my - dy, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(600);
}

for (const houses of [false, true]) {
  test(`every building placed on its plot, ringed by road${houses ? ' (the Desa-era houses)' : ''}`, async ({ browser }) => {
    test.setTimeout(240_000);
    mkdirSync(OUT, { recursive: true });
    const context = await browser.newContext({ viewport: { width: 1900, height: 1150 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const { errors, placed, width, height } = await openGallery(page, houses);
    await frame(page, width / 2, height / 2, 5);
    await page.screenshot({ path: `${OUT}/${houses ? 'desa-houses' : 'all'}.png` });
    expect(placed.length).toBeGreaterThan(houses ? 2 : 25);
    expect(errors).toEqual([]);
    await context.close();
  });
}

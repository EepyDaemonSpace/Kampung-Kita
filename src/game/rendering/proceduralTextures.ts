import * as Phaser from 'phaser';

function vec(x: number, y: number): Phaser.Math.Vector2 {
  return new Phaser.Math.Vector2(x, y);
}

function drawIsoHouse(
  g: Phaser.GameObjects.Graphics,
  roofColor: number,
  wallColor: number,
  trimColor: number,
): void {
  g.fillStyle(0x2e1e14, 0.25);
  g.fillEllipse(64, 72, 92, 42);

  // Left & Right walls
  g.fillStyle(wallColor, 1);
  g.fillPoints([vec(24, 54), vec(64, 74), vec(64, 46), vec(24, 28)], true);
  g.fillStyle(Phaser.Display.Color.IntegerToColor(wallColor).darken(15).color, 1);
  g.fillPoints([vec(64, 74), vec(104, 54), vec(104, 28), vec(64, 46)], true);

  // Javanese limasan/genteng roof
  const roofPts = [vec(16, 32), vec(64, 50), vec(112, 32), vec(64, 8)];
  g.fillStyle(roofColor, 1);
  g.fillPoints(roofPts, true);
  g.lineStyle(2, trimColor, 1);
  g.strokePoints(roofPts, true, true);
}

/**
 * Registers Art-Bible-compliant 2:1 isometric textures for Milestone C vertical slice.
 * External PNG atlases can replace these keys via SPRITE_MANIFEST without renderer changes.
 */
export function registerStarterTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('bldg_house_lvl1')) return;

  const specs: Array<{ key: string; roof: number; wall: number }> = [
    { key: 'bldg_house_lvl1', roof: 0xc85a32, wall: 0xf3ead3 },
    { key: 'bldg_chicken_coop', roof: 0xd4a359, wall: 0xb88b5a },
    { key: 'bldg_cow_shed', roof: 0x8f563b, wall: 0xd9c29c },
    { key: 'bldg_rice_mill', roof: 0xe5a93c, wall: 0xd9c29c },
    { key: 'bldg_flour_mill', roof: 0xd48b3b, wall: 0xf3ead3 },
    { key: 'bldg_feed_mill', roof: 0x9b7e46, wall: 0xd9c29c },
    { key: 'bldg_bakery', roof: 0xb84a2b, wall: 0xffe8c2 },
    { key: 'bldg_snack_workshop', roof: 0xd96b43, wall: 0xf3ead3 },
    { key: 'bldg_food_workshop', roof: 0x4d9a4e, wall: 0xf3ead3 },
    { key: 'bldg_warung_lvl1', roof: 0x3d8b8e, wall: 0xf3ead3 },
    { key: 'bldg_market_stall', roof: 0xe09124, wall: 0xf3ead3 },
    { key: 'bldg_civic_hall', roof: 0x5c3d28, wall: 0xf3ead3 },
  ];

  for (const s of specs) {
    const g = scene.add.graphics();
    drawIsoHouse(g, s.roof, s.wall, 0x5c3d28);
    g.generateTexture(s.key, 128, 86);
    g.destroy();
  }

  // Rice field texture (2:1 sawah paddy)
  const field = scene.add.graphics();
  const fieldPts = [vec(64, 4), vec(124, 34), vec(64, 64), vec(4, 34)];
  field.fillStyle(0x6e9b43, 1);
  field.fillPoints(fieldPts, true);
  field.lineStyle(2, 0x5c3d28, 0.9);
  field.strokePoints(fieldPts, true, true);
  field.generateTexture('bldg_rice_field', 128, 68);
  field.destroy();

  // Simple villager NPC sprite
  const npc = scene.add.graphics();
  npc.fillStyle(0x2e1e14, 0.3);
  npc.fillEllipse(12, 26, 14, 6);
  npc.fillStyle(0x3d8b8e, 1);
  npc.fillRoundedRect(7, 11, 10, 14, 3);
  npc.fillStyle(0xf3ead3, 1);
  npc.fillCircle(12, 8, 4.5);
  npc.fillStyle(0xe5a93c, 1); // caping hat
  npc.fillTriangle(4, 7, 20, 7, 12, 1);
  npc.generateTexture('npc_villager', 24, 30);
  npc.destroy();
}

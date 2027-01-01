import { isRail, isRoad, isSurface, roadRun } from '@/domain/world/surfaces';
import * as Phaser from 'phaser';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { WORLD_TEXTURES } from '@/data/assets/worldTextures';
import { ECONOMY } from '@/data/balance/economy';
import SCENERY_SIZES from '@/assets/gen/world/world.json';
import { drawIsland, SKY_COLOR } from '@/game/rendering/island';
import { isBuilt } from '@/domain/town/construction';
import { daylightAt } from '@/domain/daylight/daylight';
import { weatherAt, type Weather } from '@/domain/weather/weather';
import { WeatherFx } from '@/game/fx/weather';
import { gameMinuteOfDay } from '@/domain/daylight/cycle';
import { distance, needsMet, nextStage } from '@/domain/town/needs';
import { HILLS, PATCH, patchMs, patchKey, patchType, patchAt } from '@/domain/forest/logging';
import { forestSpots, noise } from '@/game/rendering/islandShape';
import { PIXEL_RATIO } from '@/game/rendering/pixelRatio';
import chopUrl from '@/assets/gen/chop/chop.webp';
import chopSize from '@/assets/gen/chop/chop.json';
import { soundEngine } from '@/game/audio/soundEngine';
import { swingFrame } from '@/game/rendering/swing';
import { leagueOpen } from '@/domain/league/league';
import { birds, confetti, drive, dust, fireworks, makeFxTextures, smoke } from '@/game/fx/ambient';
import { breathe, POP_MS, popScale, sway } from '@/game/fx/motion';
import { flagShift, FX_STYLE, fxPiece, type PieceKind } from '@/game/fx/buildingFx';
import { EFFECTS, type Fx } from '@/data/assets/effects';
import { accessories, bridgeRuns, bridgeWater, drawBanks, drawGlints, waterFlow, waterShape, type BridgeRun } from '@/game/rendering/water';
import type { WorldState } from '@/domain/world/types';
import { POLE_FLAG, poleFlagTexture, wavePoleFlag } from '@/game/fx/poleFlag';
import { MILL_WHEELS, type MillWheel, WATER_FRAMES, wheelSpeed } from '@/game/fx/wheel';
import wheelMill from '@/assets/gen/fx_wheel_bldg_rice_mill.webp';
import wheelMillFront from '@/assets/gen/fx_wheel_bldg_rice_mill_front.webp';
import waterMill from '@/assets/gen/fx_water_bldg_rice_mill.webp';
import waterGrown from '@/assets/gen/fx_water_up_penggilingan.webp';
import wheelGrown from '@/assets/gen/fx_wheel_up_penggilingan.webp';
import wheelGrownFront from '@/assets/gen/fx_wheel_up_penggilingan_front.webp';
import wheelIrigasiL from '@/assets/gen/fx_wheel_irigasi_l.webp';
import wheelIrigasiLFront from '@/assets/gen/fx_wheel_irigasi_l_front.webp';
import waterIrigasiL from '@/assets/gen/fx_water_irigasi_l.webp';
import wheelIrigasiR from '@/assets/gen/fx_wheel_irigasi_r.webp';
import wheelIrigasiRFront from '@/assets/gen/fx_wheel_irigasi_r_front.webp';
import waterIrigasiR from '@/assets/gen/fx_water_irigasi_r.webp';
import fxEgretStand from '@/assets/gen/fx_egret_stand.webp';
import fxEgretFly from '@/assets/gen/fx_egret_fly.webp';
import worldVolcano from '@/assets/gen/world_volcano.webp';
import vendorBakso from '@/assets/gen/veh_vendor_bakso.webp';
import vendorCendol from '@/assets/gen/veh_vendor_cendol.webp';
import vendorSayur from '@/assets/gen/veh_vendor_sayur.webp';
import GEN_METRICS from '@/assets/gen/metrics.json';
import { houseLook } from '@/domain/town/looks';
import { vendors } from '@/domain/town/vendors';
import { hasPerk } from '@/domain/world/perks';
import { flightAt, pickPerch } from '@/game/fx/egrets';
import vehOjek from '@/assets/gen/veh_ojek.webp';
import vehKereta from '@/assets/gen/veh_kereta.webp';
import isoLoco from '@/assets/gen/veh_iso_loco.webp';
import stationLoco from '@/assets/gen/veh_station_loco.webp';
import stationLocoBack from '@/assets/gen/veh_station_loco_back.webp';
import stationCoach from '@/assets/gen/veh_station_coach.webp';
import isoWagon from '@/assets/gen/veh_iso_wagon.webp';
import railway from '@/assets/gen/railway.webp';
import railwayFront from '@/assets/gen/railway_front.webp';
import station from '@/assets/gen/station.webp';
import trackArt from '@/assets/gen/track.webp';
import trackTreesArt from '@/assets/gen/track_trees.webp';
import platformArt from '@/assets/gen/platform.webp';
import { stationsOf } from '@/domain/world/rail';
import { drawRails, LocalTrain } from '@/game/rendering/rails';
import { hidesTunnel, TrainStation } from '@/game/rendering/trainStation';
import { VILLAGER_SHEETS, type VillagerSheet } from '@/data/assets/villagerSheets';
import { isWalkable, nearestWalkable, stepVillager, walkFrame, type Villager } from '@/domain/npc/villagers';
import { waiting } from '@/domain/town/waiting';
import { needScores } from '@/domain/town/happiness';
import { tipsDone } from '@/domain/progression/tips';
import { texturePoint } from '@/shared/math/hit';
import { clampToMap, townCentre } from '@/shared/math/cameraBounds';
import { buildingFor, STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { validateMove, validatePlacement } from '@/domain/world/placement';
import type { PlacedBuilding } from '@/domain/world/types';
import type { GameCommand, GameController } from '@/application/controllers/gameController';
import { registerStarterTextures } from '@/game/rendering/proceduralTextures';
import hudBuild from '@/assets/gen/hud_build.webp';
import hudPeople from '@/assets/gen/hud_population.webp';
import hudSprout from '@/assets/gen/hud_sprout.webp';

const CRITTER_ART = import.meta.glob<string>('@/assets/gen/critter_*.webp', { eager: true, import: 'default' });
const PROP_ART = import.meta.glob<string>('@/assets/gen/prop_*.webp', { eager: true, import: 'default' });
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import { STARTER_LIVESTOCK } from '@/domain/livestock/livestock';
import { LIVING_LANDMARKS, walkerPose, type LivingLandmark } from '@/data/assets/landmarks';
import { CRITTERS, critterPose, type Critter } from '@/data/assets/critters';
import { LIGHTS } from '@/data/assets/lights';
import {
  DEFAULT_TILE_HEIGHT,
  DEFAULT_TILE_WIDTH,
  footprintScale,
  gridToScreen,
  screenToTile,
} from '@/shared/math/isometric';
import { formatTime } from '@/shared/formatTime';
import { t } from '@/data/localization/strings';
import type { GameState } from '@/domain/world/starterWorld';
import { scrollAfterZoom } from '@/shared/math/zoomAt';
import { useGameStore } from '@/ui/stores/useGameStore';
import { addStep, carryStep, preview, isBareSoil } from '@/application/layoutDraft';

const SPRITE_CLOUD_SIZE = { width: 230, height: 127 };
const CLOUD_ALPHA = 0.18;
const SHADE_ALPHA = 0.1;
const SHADE_OFFSET = { x: 420, y: 300 };
/** The interface's own typeface, for the signs on the map. */
const SIGN_FONT = "'Baloo 2 Variable', 'Trebuchet MS', system-ui, sans-serif";

/** Draw order: the ground is 0; things standing on it sort by how far down the screen they are. */
// the night wash lies over the world and clouds, never over the labels
const DEPTH = { standing: 10, preview: 300, shade: 330, clouds: 340, wash: 350, glow: 360, badges: 400 };
/** What stands where a patch of each kind is being cut. */
const CUTTING = { semak: 'deco_bush', bambu: 'deco_tree_bamboo', pohon: 'deco_tree', pohon_tua: 'deco_tree_banana', batu: 'world_rock_a' };
/** The woodcutter's two-pose swing, cut by tools/asset-pipeline/build_assets.py. */
const CHOP = { key: 'chop', url: chopUrl, ...chopSize };

/** Build mode: how long a press takes to pick a thing up, and how far it rises. */
const HOLD_MS = 350;
const LIFT_PX = 6;

interface NpcAgent {
  sprite: Phaser.GameObjects.Sprite;
  walk: Villager;
  /** Which walk sheet this villager wears, and how far they have walked. */
  look: number;
  tiles: number;
  /** Every third villager is on the way to market with a basket. */
  basket?: Phaser.GameObjects.Image;
}

/** How far above a field's middle its small badge (ripe or empty) sits, in tiles: on the plot's far edge, clear of the fields beside it. */
const FIELD_BADGE_RISE = 0.95;
/** Pixels around a field's middle that always mean that field, whatever hangs over it. */
const FIELD_CENTRE_TAP = 8;

/** How wide each riverside accessory is drawn, in game px. */
const BANK_WIDTH: Record<string, number> = { reeds: 17, rocks: 22, flowers: 21, shrub: 19, blossom: 21, lily: 16 };

export class WorldScene extends Phaser.Scene {
  private controller: GameController;
  private terrainLayer!: Phaser.GameObjects.Container;
  private tiles: Phaser.GameObjects.Image[] = [];
  private waterArt: Array<Phaser.GameObjects.Graphics | Phaser.GameObjects.Image> = [];
  /** The river tiles whose water moves, and the light drawn on them. */
  private streams: Array<{ x: number; y: number; axis: 'x' | 'y'; cx: number; cy: number }> = [];
  private glints?: Phaser.GameObjects.Graphics;
  private glintAt = 0;
  private rails?: Phaser.GameObjects.Graphics;
  private station!: TrainStation;
  private localTrain!: LocalTrain;
  /** Trees over locked land, and what they were last grown from. */
  private forest: Phaser.GameObjects.Image[] = [];
  private grownFrom: readonly unknown[] = [];
  /** What the tiles were last drawn from; the state changes every second, the map rarely. */
  private drawnTerrain: readonly unknown[] = [];
  private previewGraphics!: Phaser.GameObjects.Graphics;
  /** Everything drawn for buildings; rebuilt on each render. */
  private structures: Phaser.GameObjects.GameObject[] = [];
  private fxLayer!: Phaser.GameObjects.Container;
  private clouds: Phaser.GameObjects.Image[] = [];
  private weatherFx!: WeatherFx;
  private weather: Weather = 'cerah';
  /** The patch of shade each cloud throws on the ground, moving with it. */
  private cloudShadows: Phaser.GameObjects.Image[] = [];
  /** The rice mills' wheels, each laid over its own picture and turned every frame. */
  /** Egrets that stand on the fields and now and then fly to another: they outlast a redraw, so they never jump. */
  private egrets: Array<{ sprite: Phaser.GameObjects.Image; perch: number; nextFlight: number; flight?: { from: { x: number; y: number }; to: { x: number; y: number }; toPerch: number; start: number; ms: number } }> = [];
  private fieldSpots: Array<{ x: number; y: number }> = [];
  /** The volcano on the horizon, once Kaki Gunung is claimed. */
  private volcano?: Phaser.GameObjects.Image;
  private wheels: Array<{ box: Phaser.GameObjects.Container; picture: Phaser.GameObjects.Image; front: Phaser.GameObjects.Image; water: Phaser.GameObjects.Image; lean: number; dir: number; id: string }> = [];
  private pieces: { image: Phaser.GameObjects.Image; kind: PieceKind; x: number; y: number; width: number; i: number; seed: number; id: string }[] = [];
  private flags: { image: Phaser.GameObjects.Image; key: string; id: string }[] = [];
  private poles: { image: Phaser.GameObjects.Image; id: string }[] = [];
  private flagArt = new Map<string, { canvas: Phaser.Textures.CanvasTexture; source: HTMLImageElement; sx: number; sy: number }>();
  private wash!: Phaser.GameObjects.Rectangle;
  private glowing = false;
  private lightAt = -Infinity;
  private npcs: NpcAgent[] = [];
  private hoverTile: { x: number; y: number } | null = null;
  private isDragging = false;
  private dragStart = new Phaser.Math.Vector2();
  private camStart = new Phaser.Math.Vector2();
  private dragDistance = 0;
  /** Build mode: the press began on the picked building, so dragging carries it, not the camera. */
  private carrying = false;
  /** Build mode: a box is being drawn over several buildings, from this tile. */
  private boxing = false;
  /** The camera is being dragged with the right or middle mouse button. */
  private panning = false;
  private pressed = { x: 0, y: 0 };
  private pinchAt = new Phaser.Math.Vector2();
  private lively: Array<{
    life: LivingLandmark;
    center: { x: number; y: number };
    flipped: boolean;
    walkers: Array<{ sprite: Phaser.GameObjects.Sprite; sheet: VillagerSheet }>;
  }> = [];
  // a plain timer: the game's clock stretches when frames are slow, a finger does not
  private holding?: number;
  private lifted = false;
  /** While set, dragging works fields ('harvest' or a crop id) instead of moving the camera. */
  private paint: string | null = null;
  private pinchStartDist = 0;
  private pinchStartZoom = 1;
  private unsubState?: () => void;
  private unsubCommands?: () => void;
  /** Buildings that just landed, and when. */
  private popping = new Map<string, number>();
  /** Sites still going up, so finishing one can be celebrated. */
  private sites = new Set<string>();
  /** Things that lean in the breeze: crops and nearby trees. */
  private leafy: Phaser.GameObjects.Sprite[] = [];
  /** Pens with animals eating, which shift about. */
  private busyPens = new Set<string>();
  /** Kitchens with work on, each with its smoke. */
  private chimneys = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();
  private birdsAt = 6000;
  /** The bubble over a villager who wants something. */
  private speech?: Phaser.GameObjects.Text;
  private unsubHome?: () => void;
  /** Ready bubbles on screen: one tap on a bubble collects without opening anything. */
  /** Woodcutters at work, and the patch each is cutting. */
  private choppers: Array<{ sprite: Phaser.GameObjects.Sprite; x: number; y: number }> = [];
  private bubbles: Array<{ area: Phaser.Geom.Rectangle; command: GameCommand }> = [];
  /** The animals out in their pens, moved each frame. */
  private critters: Array<{ sprite: Phaser.GameObjects.Image; critter: Critter; index: number; x: number; y: number; moving: boolean }> = [];
  /** Bubbles that bob to catch the eye, with the height they bob around. */
  private bobbers: Array<{ box: Phaser.GameObjects.Container; y: number }> = [];
  /** Signs that open the building they stand over. */
  private signs: Array<{ area: Phaser.Geom.Rectangle; building: PlacedBuilding }> = [];
  /** Each standing building's sprite, for taps. */
  private pictures: Array<{ sprite: Phaser.GameObjects.Sprite; id: string }> = [];
  private viewSize = { width: 0, height: 0 };
  private unsubEvents?: () => void;

  private onArtReady?: () => void;

  constructor(controller: GameController, onArtReady?: () => void) {
    super({ key: 'WorldScene' });
    this.controller = controller;
    this.onArtReady = onArtReady;
  }

  /** The town on screen: in build mode, as the draft would leave it. */
  private state(): Readonly<GameState> {
    const live = this.controller.getState() as GameState;
    const draft = useGameStore.getState().build;
    return draft ? preview(live, draft) : live;
  }

  create(): void {
    // Phaser calls neither of these by name, and a map left listening breaks the one that replaces it
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.shutdown, this);
    registerStarterTextures(this);
    makeFxTextures(this);
    this.popping = new Map();
    this.sites = new Set();
    this.chimneys = new Map();
    this.speech = undefined;
    const manifestArt = this.loadManifestImages();

    this.tiles = [];
    this.drawnTerrain = [];
    this.waterArt = [];
    this.forest = [];
    this.grownFrom = [];
    this.clouds = [];
    this.cloudShadows = [];
    this.terrainLayer = this.add.container(0, 0);
    this.structures = [];
    this.previewGraphics = this.add.graphics().setDepth(DEPTH.preview);
    this.fxLayer = this.add.container(0, 0).setDepth(500);
    this.wash = this.add.rectangle(0, 0, 40000, 40000, 0, 0).setDepth(DEPTH.wash);
    this.weatherFx = new WeatherFx(this, DEPTH.wash);
    this.glowing = false;
    this.lightAt = -Infinity;
    if (!this.textures.exists('kk_glow')) {
      const canvas = this.textures.createCanvas('kk_glow', 128, 128)!;
      const gradient = canvas.context.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(255, 180, 80, 0.45)');
      gradient.addColorStop(1, 'rgba(255, 190, 90, 0)');
      canvas.context.fillStyle = gradient;
      canvas.context.fillRect(0, 0, 128, 128);
      canvas.refresh();
    }
    if (!this.textures.exists('kk_window')) {
      // a small ball of light: bright in the middle, gone at the rim
      const canvas = this.textures.createCanvas('kk_window', 64, 64)!;
      const gradient = canvas.context.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
      gradient.addColorStop(0.35, 'rgba(255, 200, 100, 0.6)');
      gradient.addColorStop(1, 'rgba(255, 180, 80, 0)');
      canvas.context.fillStyle = gradient;
      canvas.context.fillRect(0, 0, 64, 64);
      canvas.refresh();
    }

    const cam = this.cameras.main;
    cam.setBackgroundColor(SKY_COLOR);
    const { world: map } = this.state();
    const island = drawIsland(this, map.width, map.height, useGameStore.getState().reducedMotion, () => {
      this.growForest();
      void manifestArt.then(() => this.onArtReady?.());
    });
    // the view stays over the island and its sea, so the town cannot be dragged out of sight
    cam.setBounds(island.x, island.y, island.width, island.height);
    const center = gridToScreen(5, 5);
    cam.centerOn(center.x, center.y);
    cam.setZoom(1.2 * PIXEL_RATIO);
    this.station = new TrainStation(this, this.controller);
    this.localTrain = new LocalTrain(this, DEPTH.standing);
    // a resized or rotated screen keeps the same spot in the middle
    this.viewSize = { width: this.scale.width, height: this.scale.height };
    this.scale.on('resize', this.keepMiddle, this);

    this.input.addPointer(1);

    this.renderTerrain();
    this.growForest();
    this.renderBuildings();
    this.npcs = [];
    this.syncVillagers();

    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        const s = this.state();
        const hasActiveTimer =
          s.cropPlots.some((p) => p.status === 'GROWING') ||
          s.factories.some((f) => f.jobs.length > 0) ||
          s.livestock.some((l) => l.animals.some((a) => a.status === 'PRODUCING'));
        if (hasActiveTimer) {
          this.renderBuildings();
        }
      },
    });

    this.unsubHome = useGameStore.subscribe((ui, before) => {
      if (ui.needsView !== before.needsView) this.renderBuildings();
      if (ui.build !== before.build || ui.locale !== before.locale) this.station.render();
      if (ui.build !== before.build || ui.buildPick !== before.buildPick || ui.buildGroup !== before.buildGroup || ui.soilPick !== before.soilPick) {
        this.renderBuildings();
        this.syncVillagers();
        this.renderPreview();
      }
      if (ui.alwaysDay !== before.alwaysDay) this.updateLight();
      if (ui.build && ui.buildCursor !== before.buildCursor) {
        this.hoverTile = ui.buildCursor;
        this.renderPreview();
      }
      if (ui.homeRequests === before.homeRequests) return;
      const tile = townCentre(this.state().world.buildings);
      const at = gridToScreen(tile.x, tile.y);
      cam.setZoom(1.2 * PIXEL_RATIO);
      cam.centerOn(at.x, at.y);
    });

    this.unsubState = this.controller.subscribeState(() => {
      this.renderTerrain();
      this.growForest();
      this.renderBuildings();
      this.renderPreview();
      this.syncVillagers();
      this.station.render();
    });

    this.unsubEvents = this.controller.events.subscribe((ev) => {
      if (ev.type === 'ORDER_COMPLETED') this.sendOff('veh_ojek', 60);
      if (ev.type === 'BUILDING_PLACED') {
        this.popping.set(ev.building.instanceId, this.time.now);
        const c = gridToScreen(
          ev.building.originX + ev.building.footprint.width / 2,
          ev.building.originY + ev.building.footprint.height / 2,
        );
        this.spawnFloatingText(c.x, c.y - 24, '+1', '#E5A93C');
        if (!useGameStore.getState().reducedMotion) dust(this, c.x, c.y);
      } else if (ev.type === 'CROP_HARVESTED') {
        const b = this.controller
          .getState()
          .world.buildings.find((x) => x.instanceId === ev.buildingInstanceId);
        if (b) {
          const c = gridToScreen(b.originX + 0.5, b.originY + 0.5);
          this.spawnFloatingText(c.x, c.y - 24, `+${ev.quantity}`, '#FFF9EC');
        }
      } else if (ev.type === 'PRODUCTION_COLLECTED') {
        const b = this.controller
          .getState()
          .world.buildings.find((x) => x.instanceId === ev.buildingInstanceId);
        if (b) {
          const c = gridToScreen(b.originX + 1, b.originY + 1);
          this.spawnFloatingText(c.x, c.y - 24, '+1', '#E5A93C');
        }
      } else if (ev.type === 'LEVEL_UP') {
        this.spawnFloatingText(cam.midPoint.x, cam.midPoint.y - 40, `★ Level ${ev.newLevel}!`, '#E5A93C');
        if (!useGameStore.getState().reducedMotion) {
          fireworks(this, cam.midPoint.x, cam.midPoint.y);
          // the view steps back to take it in; zoom only, so it never fights a drag
          this.tweens.add({ targets: cam, zoom: cam.zoom * 0.86, duration: 420, yoyo: true, hold: 500, ease: 'Sine.easeInOut' });
        }
      }
    });

    this.unsubCommands = this.controller.onCommand((command, result) => {
      if (result.ok && command.type === 'SEND_TRUCK') this.sendOff('veh_ojek', 90);
    });
    // the two vehicles the map drives are interface art, so they are loaded here
    for (const [key, url] of [['veh_ojek', vehOjek], ['veh_kereta', vehKereta], ['veh_iso_loco', isoLoco], ['veh_iso_wagon', isoWagon], ['veh_station_loco', stationLoco], ['veh_station_loco_back', stationLocoBack], ['veh_station_coach', stationCoach], ['railway', railway], ['railway_front', railwayFront], ['station', station], ['track', trackArt], ['track_trees', trackTreesArt], ['platform', platformArt], ['ui_build', hudBuild], ['ui_people', hudPeople], ['ui_sprout', hudSprout], ['fx_wheel_bldg_rice_mill', wheelMill], ['fx_wheel_bldg_rice_mill_front', wheelMillFront], ['fx_wheel_up_penggilingan', wheelGrown], ['fx_wheel_up_penggilingan_front', wheelGrownFront], ['fx_water_bldg_rice_mill', waterMill], ['fx_water_up_penggilingan', waterGrown], ['fx_wheel_irigasi_l', wheelIrigasiL], ['fx_wheel_irigasi_l_front', wheelIrigasiLFront], ['fx_water_irigasi_l', waterIrigasiL], ['fx_wheel_irigasi_r', wheelIrigasiR], ['fx_wheel_irigasi_r_front', wheelIrigasiRFront], ['fx_water_irigasi_r', waterIrigasiR], ['fx_egret_stand', fxEgretStand], ['fx_egret_fly', fxEgretFly], ['world_volcano', worldVolcano], ['veh_vendor_bakso', vendorBakso], ['veh_vendor_cendol', vendorCendol], ['veh_vendor_sayur', vendorSayur], ...Object.entries(ITEM_ICONS).map(([id, url]) => [`item_${id}`, url]),
      ...Object.entries({ ...CRITTER_ART, ...PROP_ART }).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url])]) {
      if (this.textures.exists(key)) continue;
      const img = new Image();
      img.onload = () => {
        if (!this.sys?.isActive() || this.textures.exists(key)) return;
        this.textures.addImage(key, img);
        if (key.startsWith('veh_iso') || key.startsWith('railway') || key.startsWith('track') || key === 'platform' || key === 'station' || key.startsWith('item_')) this.station.render();
      };
      img.src = url;
    }

    this.setupInput();
  }

  /** Something leaves from the warung, or from the middle of town. */
  private sendOff(key: string, width: number): void {
    if (useGameStore.getState().reducedMotion) return;
    const { world } = this.state();
    const warung = world.buildings.find((b) => b.definitionId === 'warung') ?? world.buildings[0];
    const run = warung && roadRun(world.terrain, { x: warung.originX + 1, y: warung.originY + 2 });
    // no road long enough yet: nothing rides over the roofs
    if (run) drive(this, key, gridToScreen(run.from.x + 0.5, run.from.y + 0.5), gridToScreen(run.to.x + 0.5, run.to.y + 0.5), width);
  }

  /** Moves what moves: new buildings settle, leaves sway, busy kitchens breathe, birds pass. */
  private voiceNeed(): void {
    const short = needScores(this.state()).find((n) => n.score < ECONOMY.needs.unhappyBelow);
    const who = this.npcs[0];
    if (!short || !who) {
      this.speech?.destroy();
      this.speech = undefined;
      return;
    }
    const locale = useGameStore.getState().locale;
    const words = `${t(locale, short.need === 'food' ? 'needs.food' : `building.${short.need}`)}?`;
    this.speech ??= this.add.text(0, 0, words, { fontFamily: SIGN_FONT, fontSize: '12px', fontStyle: 'bold', color: '#2E1E14', stroke: '#FFF9EA', strokeThickness: 5 }).setOrigin(0.5).setDepth(DEPTH.badges);
    this.speech.setText(words).setPosition(who.sprite.x, who.sprite.y - 54);
  }

  private animateTown(time: number): void {
    const view = this.cameras.main.worldView;
    for (const [id, since] of this.popping) {
      const picture = this.pictures.find((p) => p.id === id);
      const age = time - since;
      if (picture) {
        const { width, height } = this.baseSize(picture.sprite);
        const k = popScale(age);
        picture.sprite.setDisplaySize(width * k.x, height * k.y);
      }
      if (age > POP_MS) this.popping.delete(id);
    }
    let moving = 0;
    for (const [i, plant] of this.leafy.entries()) {
      if (moving >= 120) break;
      if (!view.contains(plant.x, plant.y)) continue;
      plant.setAngle(sway(time, i % 11));
      moving += 1;
    }
    for (const [i, picture] of this.pictures.entries()) {
      if ((!this.chimneys.has(picture.id) && !this.busyPens.has(picture.id)) || this.popping.has(picture.id)) continue;
      // a mill shows its work by its wheel: swelling would slide the picture out from under it
      if (this.wheels.some((w) => w.id === picture.id)) continue;
      const { width, height } = this.baseSize(picture.sprite);
      picture.sprite.setDisplaySize(width, height * breathe(time, i));
    }
    this.turnWheels(time, view);
    this.moveEffects(time, view);
    this.flyEgrets(time);
    if (time > this.birdsAt) {
      this.birdsAt = time + 14_000 + Math.random() * 10_000;
      birds(this, this.cameras.main.midPoint);
    }
  }

  /** Street vendors' carts on road tiles, from the alun-alun (GDD v4 §4.3). */
  private drawVendors(): void {
    const sizes = GEN_METRICS as Record<string, { width: number; height: number; originY: number }>;
    for (const v of vendors(this.state())) {
      const key = `veh_vendor_${v.kind}`;
      const m = sizes[key];
      if (!m || !this.textures.exists(key)) continue;
      const at = gridToScreen(v.x + 0.5, v.y + 0.5);
      this.keep(this.add.image(at.x, at.y, key).setOrigin(0.5, m.originY).setDisplaySize(m.width, m.height), DEPTH.standing + v.x + v.y + 1);
    }
  }

  /** Egrets over the fields once Sawah Utara is claimed (GDD v4 §4.7): one, then two as the farm grows. */
  private syncEgrets(): void {
    const state = this.state();
    this.fieldSpots = state.world.buildings.filter((b) => b.definitionId === 'sawah').map((b) => gridToScreen(b.originX + 0.5, b.originY + 0.5));
    const sizes = GEN_METRICS as Record<string, { width: number; height: number }>;
    const want = hasPerk(state, 'sawah_utara') && this.fieldSpots.length >= 2 && this.textures.exists('fx_egret_stand') ? Math.min(2, 1 + Math.floor(this.fieldSpots.length / 6)) : 0;
    while (this.egrets.length > want) this.egrets.pop()!.sprite.destroy();
    while (this.egrets.length < want) {
      const i = this.egrets.length;
      const m = sizes.fx_egret_stand;
      const sprite = this.add.image(0, 0, 'fx_egret_stand').setOrigin(0.5, 0.95).setDisplaySize(m.width, m.height).setDepth(DEPTH.badges - 20);
      this.egrets.push({ sprite, perch: Math.min(i * 3, this.fieldSpots.length - 1), nextFlight: this.time.now + 3000 + i * 2500 });
    }
    for (const egret of this.egrets) {
      if (egret.perch >= this.fieldSpots.length) egret.perch = 0;
      if (!egret.flight) egret.sprite.setPosition(this.fieldSpots[egret.perch].x, this.fieldSpots[egret.perch].y - 6);
    }
  }

  /** Each egret stands a while, then flies to another field and lands; they stand still under reduced motion. */
  private flyEgrets(time: number): void {
    if (useGameStore.getState().reducedMotion) return;
    const sizes = GEN_METRICS as Record<string, { width: number; height: number }>;
    for (const egret of this.egrets) {
      if (egret.flight) {
        const { from, to, start, ms, toPerch } = egret.flight;
        const t = (time - start) / ms;
        if (t >= 1) {
          egret.flight = undefined;
          egret.perch = toPerch;
          egret.nextFlight = time + 6000 + Math.random() * 7000;
          egret.sprite.setTexture('fx_egret_stand').setDisplaySize(sizes.fx_egret_stand.width, sizes.fx_egret_stand.height).setPosition(to.x, to.y);
        } else {
          const at = flightAt(from, to, t);
          egret.sprite.setPosition(at.x, at.y);
        }
      } else if (time >= egret.nextFlight && this.fieldSpots.length > 1) {
        const toPerch = pickPerch(this.fieldSpots.length, egret.perch, Math.random);
        const from = { x: egret.sprite.x, y: egret.sprite.y };
        const to = { x: this.fieldSpots[toPerch].x, y: this.fieldSpots[toPerch].y - 6 };
        egret.flight = { from, to, toPerch, start: time, ms: 2400 };
        egret.sprite.setTexture('fx_egret_fly').setDisplaySize(sizes.fx_egret_fly.width, sizes.fx_egret_fly.height).setFlipX(to.x < from.x);
      }
    }
  }

  /** The volcano on the horizon behind the town, once Kaki Gunung is claimed (GDD v4 §4.7). */
  private syncVolcano(): void {
    const on = hasPerk(this.state(), 'kaki_gunung') && this.textures.exists('world_volcano');
    if (!on) {
      this.volcano?.destroy();
      this.volcano = undefined;
      return;
    }
    if (this.volcano) return;
    const m = (GEN_METRICS as Record<string, { width: number; height: number; originY: number }>).world_volcano;
    // far away, so small: it stands on the horizon above the town where the view opens
    const width = 170;
    this.volcano = this.add.image(-100, -30, 'world_volcano').setOrigin(0.5, m.originY).setDisplaySize(width, (width * m.height) / m.width).setDepth(8);
  }

  /** Lays the mill's own wheel over its picture, and what stands before the wheel over that. */
  private addWheel(id: string, sprite: Phaser.GameObjects.Sprite, flipped: boolean, depth: number): void {
    for (const wheel of MILL_WHEELS[sprite.texture.key]) this.addOneWheel(id, sprite, wheel, flipped, depth);
  }

  private addOneWheel(id: string, sprite: Phaser.GameObjects.Sprite, wheel: MillWheel, flipped: boolean, depth: number): void {
    const key = wheel.art;
    const { width, height } = this.baseSize(sprite);
    const dir = flipped ? -1 : 1;
    const x = sprite.x + ((flipped ? 1 - wheel.x : wheel.x) - sprite.originX) * width;
    const y = sprite.y + (wheel.y - sprite.originY) * height;
    const radius = wheel.long * width;
    const picture = this.add.image(0, 0, `fx_wheel_${key}`).setDisplaySize(radius * 2, radius * 2).setFlipX(flipped);
    // the round picture is squashed and leant back into the slant the wheel is seen at
    const box = this.add.container(x, y, [picture]).setScale(1, wheel.short / wheel.long).setRotation(wheel.lean * dir);
    const front = this.add.image(sprite.x, sprite.y, `fx_wheel_${key}_front`).setOrigin(sprite.originX, sprite.originY).setDisplaySize(width, height).setFlipX(flipped);
    const sheet = this.textures.get(`fx_water_${key}`);
    if (!sheet.has('0')) {
      const { width: strip, height: tall } = sheet.getSourceImage();
      for (let i = 0; i < WATER_FRAMES; i++) sheet.add(String(i), 0, (i * strip) / WATER_FRAMES, 0, strip / WATER_FRAMES, tall);
    }
    const w = wheel.water;
    const left = sprite.x + ((flipped ? 1 - w.x - w.w : w.x) - sprite.originX) * width;
    const water = this.add.image(left, sprite.y + (w.y - sprite.originY) * height, `fx_water_${key}`, '0').setOrigin(0, 0).setDisplaySize(w.w * width, w.h * height).setFlipX(flipped);
    this.keep(box, depth + 0.4);
    this.keep(front, depth + 0.5);
    this.keep(water, depth + 0.6);
    this.wheels.push({ box, picture, front, water, lean: wheel.lean, dir, id });
  }

  /** Turns each wheel in view: slowly while its mill idles, faster while it works. */
  private turnWheels(time: number, view: Phaser.Geom.Rectangle): void {
    for (const wheel of this.wheels) {
      // while the building pops into place its own painted wheel shows
      const settled = !this.popping.has(wheel.id);
      wheel.box.setVisible(settled);
      wheel.front.setVisible(settled);
      wheel.water.setVisible(settled);
      if (!view.contains(wheel.box.x, wheel.box.y)) continue;
      const spin = (time * wheelSpeed(this.chimneys.has(wheel.id))) % (Math.PI * 2);
      wheel.picture.setRotation((spin - wheel.lean) * wheel.dir);
      // the water keeps running, faster with the wheel
      wheel.water.setFrame(String(Math.floor(time / (this.chimneys.has(wheel.id) ? 70 : 130)) % WATER_FRAMES));
    }
  }

  /** What moves on a building's own picture: smoke, ripples, its flag (effects.ts). */
  private addEffects(id: string, sprite: Phaser.GameObjects.Sprite, flipped: boolean, depth: number): void {
    const { width, height } = this.baseSize(sprite);
    for (const [n, fx] of (EFFECTS[sprite.texture.key] ?? []).entries()) {
      const x = sprite.x + ((flipped ? 1 - fx.x : fx.x) - sprite.originX) * width;
      const y = sprite.y + (fx.y - sprite.originY) * height;
      if (fx.kind === 'flag') {
        const key = this.flagCanvas(sprite.texture.key, fx);
        const art = this.flagArt.get(key)!;
        const left = sprite.x + ((flipped ? 1 - fx.x - fx.w! : fx.x) - sprite.originX) * width;
        const image = this.add.image(left, y, key).setOrigin(0, 0).setDisplaySize(fx.w! * width, (art.canvas.height / sprite.frame.height) * height).setFlipX(flipped);
        this.keep(image, depth + 0.3);
        this.flags.push({ image, key, id });
        continue;
      }
      if (fx.kind === 'pole') {
        const size = POLE_FLAG.share * width;
        const image = this.add.image(x, y, poleFlagTexture(this)).setOrigin(POLE_FLAG.foot, 1).setDisplaySize(size, (size * POLE_FLAG.height) / POLE_FLAG.width);
        this.keep(image, depth + 0.7);
        this.poles.push({ image, id });
        continue;
      }
      const style = FX_STYLE[fx.kind];
      for (let i = 0; i < style.pieces; i++) {
        const image = this.add.image(x, y, style.texture).setTint(style.tint).setVisible(false);
        if (style.add) image.setBlendMode(Phaser.BlendModes.ADD);
        this.keep(image, depth + 0.7);
        this.pieces.push({ image, kind: fx.kind, x, y, width, i, seed: n + sprite.x * 0.01, id });
      }
    }
  }

  private moveEffects(time: number, view: Phaser.Geom.Rectangle): void {
    for (const p of this.pieces) {
      const shown = !this.popping.has(p.id) && view.contains(p.x, p.y);
      p.image.setVisible(shown);
      if (!shown) continue;
      const pose = fxPiece(p.kind, time, p.i, p.seed);
      const size = pose.size * p.width;
      p.image.setPosition(p.x + pose.dx * p.width, p.y + pose.dy * p.width).setDisplaySize(size, size * pose.squash).setAlpha(pose.alpha).setAngle(pose.angle);
    }
    // every pole flies the same cloth: drawn once a frame, and only while one is in view
    let flying = false;
    for (const p of this.poles) {
      const shown = !this.popping.has(p.id) && view.contains(p.image.x, p.image.y);
      p.image.setVisible(shown);
      flying ||= shown;
    }
    if (flying) wavePoleFlag(this, time);
    const waved = new Set<string>();
    for (const f of this.flags) {
      const shown = !this.popping.has(f.id) && view.contains(f.image.x, f.image.y);
      f.image.setVisible(shown);
      // buildings of one kind share a canvas: draw it once a frame
      if (!shown || waved.has(f.key)) continue;
      waved.add(f.key);
      this.waveFlag(f.key, time);
    }
  }

  /** The canvas a picture's painted flag is redrawn on, made once per picture. */
  private flagCanvas(picture: string, fx: Fx): string {
    const key = `flag_${picture}`;
    if (!this.flagArt.has(key)) {
      const source = this.textures.get(picture).getSourceImage() as HTMLImageElement;
      const sx = Math.round(fx.x * source.width);
      const sy = Math.round(fx.y * source.height);
      const canvas = this.textures.createCanvas(key, Math.round(fx.w! * source.width), Math.round(fx.h! * source.height))!;
      this.flagArt.set(key, { canvas, source, sx, sy });
      this.waveFlag(key, 0);
    }
    return key;
  }

  /** Redraws the flag a column at a time, so the wave is one smooth curve with no steps in it. */
  private waveFlag(key: string, time: number): void {
    const { canvas, source, sx, sy } = this.flagArt.get(key)!;
    const { width, height, context } = canvas;
    context.clearRect(0, 0, width, height);
    for (let x = 0; x < width; x++) {
      context.drawImage(source, sx + x, sy + flagShift(time, x / width) * width, 1, height, x, 0, 1, height);
    }
    canvas.refresh();
  }

  /** A building picture's resting size, remembered the first time it is touched. */
  private baseSize(sprite: Phaser.GameObjects.Sprite): { width: number; height: number } {
    let size = sprite.getData('rest') as { width: number; height: number } | undefined;
    if (!size) {
      size = { width: sprite.displayWidth, height: sprite.displayHeight };
      sprite.setData('rest', size);
    }
    return size;
  }

  /** Smoke over every workshop with a job still running; gone when it stops. */
  private syncSmoke(): void {
    const { factories, livestock, world, lastSimAt } = this.state();
    this.busyPens = new Set(livestock.filter((h) => h.animals.some((a) => a.status === 'PRODUCING')).map((h) => h.buildingInstanceId));
    const busy = new Set(factories.filter((f) => f.jobs.some((j) => j.readyAt > lastSimAt)).map((f) => f.buildingInstanceId));
    const still = useGameStore.getState().reducedMotion;
    for (const [id, emitter] of this.chimneys) {
      const b = world.buildings.find((x) => x.instanceId === id);
      if (!still && busy.has(id) && b) continue;
      emitter.destroy();
      this.chimneys.delete(id);
    }
    for (const b of world.buildings) {
      if (still || !busy.has(b.instanceId)) continue;
      const at = gridToScreen(b.originX + b.footprint.width / 2, b.originY + b.footprint.height / 2);
      const spot = { x: at.x + 12, y: at.y - DEFAULT_TILE_HEIGHT * 1.8 };
      const emitter = this.chimneys.get(b.instanceId);
      if (emitter) emitter.setPosition(spot.x, spot.y);
      else this.chimneys.set(b.instanceId, smoke(this, spot.x, spot.y, DEPTH.clouds - 1));
    }
  }

  /** A site that has just become a building gets its cheer. */
  private noticeFinished(): void {
    const { world, lastSimAt } = this.state();
    for (const b of world.buildings) {
      const site = !isBuilt(b, lastSimAt);
      if (site) this.sites.add(b.instanceId);
      else if (this.sites.delete(b.instanceId) && !useGameStore.getState().reducedMotion) {
        this.popping.set(b.instanceId, this.time.now);
        const at = gridToScreen(b.originX + b.footprint.width / 2, b.originY + b.footprint.height / 2);
        confetti(this, at.x, at.y - 30);
      }
    }
  }

  private spawnCloud(textureKey: 'cloud_a' | 'cloud_b'): void {
    const positions =
      textureKey === 'cloud_a'
        ? [{ x: -1700, y: 250 }, { x: -600, y: 1700 }]
        : [{ x: 1500, y: 700 }];
    const { width, height } = SPRITE_CLOUD_SIZE;
    for (const p of positions) {
      this.clouds.push(
        this.add.image(p.x, p.y, textureKey).setDisplaySize(width, height).setAlpha(CLOUD_ALPHA).setDepth(DEPTH.clouds),
      );
      // the shade falls down and to the right of the cloud, darker than the cloud is pale
      this.cloudShadows.push(
        this.add.image(p.x + SHADE_OFFSET.x, p.y + SHADE_OFFSET.y, textureKey).setDisplaySize(width, height).setTint(0x16240f).setAlpha(SHADE_ALPHA).setDepth(DEPTH.shade),
      );
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x, y, text, {
        fontSize: '15px',
        fontStyle: 'bold',
        color,
        stroke: '#2E1E14',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.fxLayer.add(label);

    if (useGameStore.getState().reducedMotion) {
      this.time.delayedCall(900, () => label.destroy());
      return;
    }

    this.tweens.add({
      targets: label,
      y: y - 36,
      alpha: 0,
      duration: 1100,
      ease: 'Cubic.easeOut',
      onComplete: () => label.destroy(),
    });
  }

  private loadManifestImages(): Promise<unknown> {
    const assets = [
      ...Object.values(SPRITE_MANIFEST).map((a) => [a.textureKey, a.url] as const),
      ...Object.entries(WORLD_TEXTURES),
    ];
    for (const sheet of VILLAGER_SHEETS) this.loadSheet(sheet);
    this.loadSheet(CHOP);

    const settled = assets.map(([key, url]) => {
      const img = new Image();
      const done = new Promise((resolve) => {
        img.addEventListener('load', resolve);
        img.addEventListener('error', resolve);
      });
      img.onload = () => {
        if (!this.sys || !this.sys.isActive() || !this.textures) return;
        if (this.textures.exists(key)) {
          this.textures.remove(key);
        }
        this.textures.addImage(key, img);
        if (key === 'npc_villager') {
          for (const npc of this.npcs) {
            npc.sprite.setTexture(key).setDisplaySize(SPRITE_MANIFEST[key].width, SPRITE_MANIFEST[key].height);
            this.dress(npc); // the plain villager is only the stand-in until the walk sheets arrive
          }
        } else if (key === 'cloud_a' || key === 'cloud_b') {
          this.spawnCloud(key);
        } else if (key.startsWith('ground_')) {
          this.renderTerrain();
        } else {
          this.growForest();
          this.renderBuildings();
        }
      };
      img.src = url;
      return done;
    });
    return Promise.all(settled);
  }

  private loadSheet(sheet: VillagerSheet): void {
    const img = new Image();
    img.onload = () => {
      if (!this.sys || !this.sys.isActive() || !this.textures) return;
      if (!this.textures.exists(sheet.key)) {
        this.textures.addSpriteSheet(sheet.key, img, { frameWidth: sheet.frameWidth, frameHeight: sheet.frameHeight });
      }
      for (const npc of this.npcs) this.dress(npc);
    };
    img.src = sheet.url;
  }

  /** Puts a villager's own look on, once its sheet has loaded. */
  private dress(npc: NpcAgent): void {
    const sheet = VILLAGER_SHEETS[npc.look % VILLAGER_SHEETS.length];
    if (!sheet || !this.textures.exists(sheet.key)) return;
    npc.sprite.setTexture(sheet.key, 1).setDisplaySize(sheet.width, sheet.height);
  }

  /** Moves each woodcutter to the pose of this moment, with a thud as the blade lands. */
  private chop(time: number): void {
    const frame = swingFrame(time);
    for (const cutter of this.choppers) {
      const landed = frame === 1 && String(cutter.sprite.frame.name) === '0';
      if (landed && this.cameras.main.worldView.contains(cutter.x, cutter.y)) soundEngine.play('chop');
      cutter.sprite.setFrame(frame);
    }
  }

  /** The wash follows the game's own day; lamps and windows light up for the evening. */
  private updateLight(): void {
    const { tint, alpha, glow } = useGameStore.getState().alwaysDay || this.state().level < 3
      ? { tint: 0, alpha: 0, glow: false }
      : daylightAt(gameMinuteOfDay(Date.now()));
    this.wash.setFillStyle(tint, alpha);
    const { lastSimAt } = this.state();
    this.weather = weatherAt(lastSimAt);
    const thick = this.weatherFx.set(this.weather);
    // fainter at night, when a pale patch over the town stands out
    for (const cloud of this.clouds) cloud.setAlpha(CLOUD_ALPHA * thick * (1 - alpha * 1.5));
    // and no shade by night: there is no sun to throw it
    for (const shade of this.cloudShadows) shade.setAlpha(SHADE_ALPHA * (1 - alpha * 2));
    if (glow !== this.glowing) {
      this.glowing = glow;
      this.renderBuildings();
    }
  }

  /** Fields and the market are heard while they are on screen. */
  private updateAmbience(): void {
    const view = this.cameras.main.worldView;
    const inView = (id: string) =>
      this.state().world.buildings.some((b) => {
        if (b.definitionId !== id) return false;
        const at = gridToScreen(b.originX + b.footprint.width / 2, b.originY + b.footprint.height / 2);
        return view.contains(at.x, at.y);
      });
    soundEngine.setAmbience({ field: inView('sawah'), market: inView('warung'), weather: this.weather });
  }

  update(time: number, delta: number): void {
    // before the reduced-motion check: the light changes too slowly to count as motion
    if (time - this.lightAt >= 1000) {
      this.lightAt = time;
      this.updateLight();
      this.updateAmbience();
    }
    if (useGameStore.getState().reducedMotion) return;
    this.weatherFx.update(delta);
    // from the clock, not a tween: the bubbles are rebuilt every second and must not jump
    for (const { box, y } of this.bobbers) box.y = y + Math.sin(time / 220) * 3;
    for (const c of this.critters) {
      if (!c.moving) continue;
      const at = critterPose(c.critter, c.index, time, true);
      c.sprite.setPosition(c.x + at.x, c.y + at.y).setFlipX(at.facingLeft);
    }
    this.chop(time);
    this.animateTown(time);
    this.moveLively(time);
    this.localTrain.update(time);
    this.flow(time);
    this.voiceNeed();
    const cloudStep = (delta / 1000) * 14;
    for (const [i, cloud] of this.clouds.entries()) {
      cloud.x += cloudStep;
      if (cloud.x > 2400) cloud.x = -2400;
      this.cloudShadows[i]?.setPosition(cloud.x + SHADE_OFFSET.x, cloud.y + SHADE_OFFSET.y);
    }
    const { world } = this.state();
    // A stalled tab must not teleport villagers, so one frame never counts for more than 0.1 s.
    const seconds = Math.min(delta, 100) / 1000;
    for (const npc of this.npcs) {
      const before = npc.walk;
      npc.walk = stepVillager(before, world, seconds, ECONOMY.villagers.speed, Math.random);
      npc.tiles += Math.hypot(npc.walk.x - before.x, npc.walk.y - before.y);
      this.placeVillager(npc, npc.walk.x - before.x, npc.walk.y - before.y);
    }
  }

  /** Puts the sprite on its tile, facing the way it goes, with a little bounce while walking. */
  private placeVillager(npc: NpcAgent, dx: number, dy: number): void {
    const { x, y, path } = npc.walk;
    const pos = gridToScreen(x + 0.5, y + 0.5);
    npc.sprite.setPosition(pos.x, pos.y).setDepth(DEPTH.standing + x + y + 1).setVisible(!useGameStore.getState().build);
    npc.basket?.setVisible(npc.sprite.visible);
    if (npc.sprite.texture.frameTotal > 2) {
      npc.sprite.setFrame(walkFrame(npc.tiles, path.length > 0, ECONOMY.villagers.framesPerTile, 4));
    }
    if (dx !== dy) npc.sprite.setFlipX(dx - dy < 0);
    if (npc.look % 3 === 0 && this.textures.exists('prop_basket')) {
      npc.basket ??= this.add.image(0, 0, 'prop_basket').setDisplaySize(16, 16);
      npc.basket.setPosition(pos.x + (npc.sprite.flipX ? -9 : 9), pos.y - 12).setDepth(npc.sprite.depth + 0.1);
    }
  }

  /** More residents, more people out walking (economy.json `villagers`). */
  private syncVillagers(): void {
    for (const npc of this.npcs) {
      npc.sprite.setVisible(!useGameStore.getState().build);
      npc.basket?.setVisible(npc.sprite.visible);
    }
    const { world, population } = this.state();
    const { min, max, perPeople } = ECONOMY.villagers;
    const wanted = Math.min(max, min + Math.floor(population / perPeople));
    const home = world.buildings.find((b) => b.definitionId === 'warung') ?? world.buildings[0];
    while (this.npcs.length < wanted) {
      const near = home ? { x: home.originX + this.npcs.length, y: home.originY } : { x: 2, y: 2 };
      const start = isWalkable(world, near.x, near.y) ? near : nearestWalkable(world, near);
      if (!start) return;
      const sprite = this.add
        .sprite(0, 0, 'npc_villager')
        .setOrigin(0.5, SPRITE_MANIFEST.npc_villager.originY);
      if (this.textures.exists('npc_villager')) {
        sprite.setDisplaySize(SPRITE_MANIFEST.npc_villager.width, SPRITE_MANIFEST.npc_villager.height);
      }
      const npc = {
        sprite,
        walk: { ...start, path: [], wait: this.npcs.length * 0.7 },
        look: this.npcs.length,
        tiles: 0,
      };
      this.dress(npc);
      this.placeVillager(npc, 0, 0);
      this.npcs.push(npc);
    }
    while (this.npcs.length > wanted) {
      const gone = this.npcs.pop()!;
      gone.sprite.destroy();
      gone.basket?.destroy();
    }
  }

  private setupInput(): void {
    const cam = this.cameras.main;
    this.input.mouse?.disableContextMenu();

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
        const p1 = this.input.pointer1;
        const p2 = this.input.pointer2;
        this.pinchStartDist = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
        this.pinchStartZoom = cam.zoom;
        this.isDragging = false;
        this.paint = null;
        this.carrying = this.boxing = false;
        window.clearTimeout(this.holding);
        this.pinchAt.set((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
        return;
      }

      // the right or middle button only ever moves the view, even while selecting many or placing
      this.panning = pointer.rightButtonDown() || pointer.middleButtonDown();
      if (this.panning) {
        window.clearTimeout(this.holding);
        this.paint = null;
        this.carrying = this.boxing = false;
        this.isDragging = true;
        this.dragDistance = 0;
        this.dragStart.set(pointer.x, pointer.y);
        this.camStart.set(cam.scrollX, cam.scrollY);
        return;
      }

      const arranging = useGameStore.getState();
      if (arranging.build) {
        const at = cam.getWorldPoint(pointer.x, pointer.y);
        const under = screenToTile(at.x, at.y);
        this.pressed = under;
        this.carrying = this.isPicked(this.buildingOn(under));
        // moving many, a drag from open ground draws a box instead of moving the camera
        this.boxing = !this.carrying && arranging.buildGroup !== null;
        this.lifted = false;
        const below = this.buildingOn(under);
        // press and hold picks a thing up, ready to be dragged
        if (below && !this.carrying && !this.soilOnly()) {
          this.holding = window.setTimeout(() => {
            const now = useGameStore.getState();
            if (!pointer.isDown || this.dragDistance > 8 || !now.build) return;
            if (now.buildGroup) now.setBuildGroup([...now.buildGroup, below.instanceId]);
            else now.pickInBuild(below.instanceId);
            this.carrying = this.lifted = true;
            this.isDragging = this.boxing = false;
          }, HOLD_MS);
        }
      } else if (this.startPaint(pointer)) return;

      this.isDragging = !this.carrying && !this.boxing;
      this.dragDistance = 0;
      this.dragStart.set(pointer.x, pointer.y);
      this.camStart.set(cam.scrollX, cam.scrollY);
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.input.pointer1.isDown && this.input.pointer2.isDown) {
        const p1 = this.input.pointer1;
        const p2 = this.input.pointer2;
        const dist = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
        if (this.pinchStartDist > 0) {
          this.zoomTo(
            Phaser.Math.Clamp(this.pinchStartZoom * (dist / this.pinchStartDist), 0.25 * PIXEL_RATIO, 2.4 * PIXEL_RATIO),
            this.pinchAt,
          );
        }
        // two fingers move the map as well
        const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
        cam.scrollX -= (mid.x - this.pinchAt.x) / cam.zoom;
        cam.scrollY -= (mid.y - this.pinchAt.y) / cam.zoom;
        this.pinchAt.set(mid.x, mid.y);
        return;
      }

      // a finger that travels is dragging, not holding
      if (pointer.isDown && Math.hypot(pointer.x - this.dragStart.x, pointer.y - this.dragStart.y) > 6 * PIXEL_RATIO) window.clearTimeout(this.holding);

      if (this.paint && pointer.isDown) {
        if (this.paint === 'haul') this.haulUnder(pointer);
        else if (this.paint === 'road') this.layRoad(pointer);
        else if (this.paint === 'sow') this.sowField(pointer);
        else this.paintField(pointer);
      }

      if (this.isDragging && pointer.isDown) {
        const dx = pointer.x - this.dragStart.x;
        const dy = pointer.y - this.dragStart.y;
        this.dragDistance = Math.hypot(dx, dy);
        if (this.dragDistance > 6 * PIXEL_RATIO) {
          cam.scrollX = this.camStart.x - dx / cam.zoom;
          cam.scrollY = this.camStart.y - dy / cam.zoom;
          const { world } = this.state();
          const middle = clampToMap({ x: cam.scrollX + cam.width / 2, y: cam.scrollY + cam.height / 2 }, world.width, world.height);
          cam.scrollX = middle.x - cam.width / 2;
          cam.scrollY = middle.y - cam.height / 2;
        }
      }

      const worldPoint = cam.getWorldPoint(pointer.x, pointer.y);
      const tile = screenToTile(worldPoint.x, worldPoint.y);
      const { width, height } = this.state().world;
      this.hoverTile =
        tile.x >= 0 && tile.x < width && tile.y >= 0 && tile.y < height ? tile : null;
      if (useGameStore.getState().build) useGameStore.getState().setBuildCursor(this.hoverTile);
      this.renderPreview();
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      // letting go after moving the view is not a tap
      if (this.panning) {
        this.panning = this.isDragging = false;
        return;
      }
      const painted = this.paint !== null;
      const carried = this.carrying;
      const boxed = this.boxing;
      window.clearTimeout(this.holding);
      this.carrying = this.boxing = false;
      const wasTap = this.dragDistance <= 8;
      this.paint = null;
      this.isDragging = false;
      this.pinchStartDist = 0;
      if (painted) return;

      const dropped = cam.getWorldPoint(pointer.x, pointer.y);
      if (useGameStore.getState().build) {
        const to = screenToTile(dropped.x, dropped.y);
        const moved = to.x !== this.pressed.x || to.y !== this.pressed.y;
        if ((carried || boxed) && moved) this.dragInBuild(this.pressed, to, carried);
        // letting go of what was just picked up leaves it in hand
        else if (wasTap && !this.lifted) this.tapInBuild(dropped);
        return;
      }

      if (!wasTap) return;

      const worldPoint = cam.getWorldPoint(pointer.x, pointer.y);
      const ui = useGameStore.getState();
      const busy = Boolean(ui.movingInstanceId || ui.placingBuildingId);
      if (!busy && this.station.tap(worldPoint)) return;
      if (!busy) {
        // the middle of a field is the field's own, even where a bubble of the field in front hangs over it
        const centred = this.state().world.buildings.find((b) => {
          if (b.definitionId !== 'sawah') return false;
          const middle = gridToScreen(b.originX + b.footprint.width / 2, b.originY + b.footprint.height / 2);
          return Math.hypot(worldPoint.x - middle.x, worldPoint.y - middle.y) <= FIELD_CENTRE_TAP;
        });
        if (centred) {
          ui.setSelectedTile({ x: centred.originX, y: centred.originY }, centred.instanceId);
          return;
        }
        const sign = this.bubbles.find((b) => b.area.contains(worldPoint.x, worldPoint.y));
        if (sign) {
          const collected = this.controller.dispatch(sign.command);
          ui.setLastError(collected.ok ? null : (collected.error ?? null));
          return;
        }
        // then signs, and what is drawn under the finger, roof and all, before the ground behind it
        const under = screenToTile(worldPoint.x, worldPoint.y);
        const field = this.state().world.buildings.find((b) => b.definitionId === 'sawah' && b.originX === under.x && b.originY === under.y);
        const seen = this.signs.find((s) => s.area.contains(worldPoint.x, worldPoint.y))?.building ?? field ?? this.buildingSeenAt(worldPoint);
        if (seen) {
          ui.setSelectedTile({ x: seen.originX, y: seen.originY }, seen.instanceId);
          return;
        }
      }

      const tile = screenToTile(worldPoint.x, worldPoint.y);
      const state = this.state();
      if (
        tile.x < 0 ||
        tile.x >= state.world.width ||
        tile.y < 0 ||
        tile.y >= state.world.height
      ) {
        return;
      }

      if (ui.movingInstanceId) {
        const moved = this.controller.dispatch({
          type: 'MOVE_BUILDING',
          buildingInstanceId: ui.movingInstanceId,
          originX: tile.x,
          originY: tile.y,
        });
        if (moved.ok) ui.cancelPlacing();
        ui.setLastError(moved.ok ? null : (moved.error ?? null));
        return;
      }

      if (ui.placingBuildingId) {
        ui.setSelectedTile(tile, null);
        const result = this.controller.dispatch({
          type: 'PLACE_BUILDING',
          definitionId: ui.placingBuildingId,
          originX: tile.x,
          originY: tile.y,
          timestampMs: Date.now(),
        });

        if (result.ok) {
          ui.setLastError(null);
          ui.cancelPlacing();
        } else if (result.error) {
          ui.setLastError(result.error);
        }
        return;
      }

      const hitBuilding = state.world.buildings.find(
        (b) =>
          tile.x >= b.originX &&
          tile.x < b.originX + b.footprint.width &&
          tile.y >= b.originY &&
          tile.y < b.originY + b.footprint.height,
      );
      ui.setSelectedTile(tile, hitBuilding?.instanceId ?? null);
    });

    this.input.on(
      'wheel',
      (
        pointer: Phaser.Input.Pointer,
        _currentlyOver: Phaser.GameObjects.GameObject[],
        _deltaX: number,
        deltaY: number,
      ) => {
        const zoomFactor = deltaY > 0 ? 0.9 : 1.1;
        this.zoomTo(Phaser.Math.Clamp(cam.zoom * zoomFactor, 0.2 * PIXEL_RATIO, 2.4 * PIXEL_RATIO), pointer);
      },
    );

    this.input.keyboard?.on('keydown-ESC', () => {
      useGameStore.getState().cancelPlacing();
      this.renderPreview();
    });
  }

  /** The front-most building whose picture covers this point. Fields lie flat and go by their tile. */
  private buildingSeenAt(point: { x: number; y: number }): PlacedBuilding | undefined {
    const front = [...this.pictures].sort((a, b) => b.sprite.depth - a.sprite.depth);
    const hit = front.find(({ sprite }) => {
      const at = texturePoint(point, sprite);
      return at !== null && (this.textures.getPixelAlpha(at.x, at.y, sprite.texture.key) ?? 0) > 20;
    });
    return hit && this.state().world.buildings.find((b) => b.instanceId === hit.id);
  }

  /** Zooms while what is under `at` (the cursor, or between two fingers) stays under it. */
  private zoomTo(zoom: number, at: { x: number; y: number }): void {
    const cam = this.cameras.main;
    const next = scrollAfterZoom({ x: cam.scrollX, y: cam.scrollY }, cam, at, cam.zoom, zoom);
    cam.setZoom(zoom);
    cam.setScroll(next.x, next.y);
  }

  private keepMiddle(size: Phaser.Structs.Size): void {
    const cam = this.cameras.main;
    cam.scrollX += (this.viewSize.width - size.width) / 2;
    cam.scrollY += (this.viewSize.height - size.height) / 2;
    this.viewSize = { width: size.width, height: size.height };
  }

  private fieldUnder(pointer: Phaser.Input.Pointer) {
    const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tile = screenToTile(worldPoint.x, worldPoint.y);
    const state = this.state();
    const field = state.world.buildings.find(
      (b) => b.definitionId === 'sawah' && b.originX === tile.x && b.originY === tile.y,
    );
    return state.cropPlots.find((p) => p.buildingInstanceId === field?.instanceId);
  }

  /** A press on a ripe field harvests; on an empty one it plants the chosen crop. */
  private startPaint(pointer: Phaser.Input.Pointer): boolean {
    const ui = useGameStore.getState();
    if (ui.placingBuildingId && (isSurface(ui.placingBuildingId) || ui.placingBuildingId === 'sawah') && !ui.movingInstanceId) {
      // a road, a river or rice fields are drawn: every tile the finger crosses is laid
      this.paint = 'road';
      this.dragDistance = 0;
      this.layRoad(pointer);
      return true;
    }
    if (ui.placingBuildingId) return false;
    if (ui.sowing) {
      // sown like a road is laid: every empty field the finger crosses
      this.paint = 'sow';
      this.dragDistance = 0;
      this.sowField(pointer);
      return true;
    }
    // a press on felled logs hauls them, and every other pile the finger then crosses
    if (!ui.movingInstanceId && this.haulUnder(pointer)) {
      this.paint = 'haul';
      this.dragDistance = 0;
      return true;
    }
    const plot = this.fieldUnder(pointer);
    // with no field under the finger, a roof keeps the press for itself
    if (!plot && this.buildingSeenAt(this.cameras.main.getWorldPoint(pointer.x, pointer.y))) return false;
    // a swipe harvests; an empty field is tapped, and asks what to sow
    this.paint = plot?.status === 'READY' ? 'harvest' : null;
    if (!this.paint) return false;
    this.dragDistance = 0;
    this.paintField(pointer);
    return true;
  }

  /** Hauls the finished patch under the pointer, if there is one. */
  private haulUnder(pointer: Phaser.Input.Pointer): boolean {
    const at = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tile = screenToTile(at.x, at.y);
    const { px, py } = patchAt(tile.x, tile.y);
    const now = Date.now();
    if (!this.state().logging.some((job) => job.patch === patchKey(px, py) && job.readyAt <= now)) return false;
    return this.controller.dispatch({ type: 'HAUL_LOGS', x: tile.x, y: tile.y, timestampMs: now }).ok;
  }

  private layRoad(pointer: Phaser.Input.Pointer): void {
    const at = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tile = screenToTile(at.x, at.y);
    const terrain = this.state().world.terrain[tile.y]?.[tile.x];
    const kind = useGameStore.getState().placingBuildingId;
    // tiles already laid are passed over quietly
    if (!kind || terrain === undefined || isRoad(terrain) || (kind === 'rail' && isRail(terrain)) || (kind === 'river' && terrain === 'river')) return;
    if (kind === 'sawah' && this.buildingOn(tile)) return;
    const placed = this.controller.dispatch({ type: 'PLACE_BUILDING', definitionId: kind, originX: tile.x, originY: tile.y, timestampMs: Date.now() });
    useGameStore.getState().setLastError(placed.ok ? null : (placed.error ?? null));
  }

  private sowField(pointer: Phaser.Input.Pointer): void {
    const plot = this.fieldUnder(pointer);
    const ui = useGameStore.getState();
    if (plot?.status !== 'EMPTY' || !ui.sowing) return;
    const sown = this.controller.dispatch({ type: 'PLANT_CROP', buildingInstanceId: plot.buildingInstanceId, cropId: ui.sowing, timestampMs: Date.now(), compost: ui.useCompost });
    ui.setLastError(sown.ok ? null : (sown.error ?? null));
  }

  private paintField(pointer: Phaser.Input.Pointer): void {
    const plot = this.fieldUnder(pointer);
    if (plot?.status !== 'READY') return;
    const error = this.controller.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: plot.buildingInstanceId }).error;
    if (error) useGameStore.getState().setLastError(error);
  }

  private drawIsoTile(
    g: Phaser.GameObjects.Graphics,
    gx: number,
    gy: number,
    fillColor: number,
    alpha: number,
    strokeColor?: number,
  ): void {
    const top = gridToScreen(gx, gy);
    const right = gridToScreen(gx + 1, gy);
    const bottom = gridToScreen(gx + 1, gy + 1);
    const left = gridToScreen(gx, gy + 1);

    g.fillStyle(fillColor, alpha);
    g.beginPath();
    g.moveTo(top.x, top.y);
    g.lineTo(right.x, right.y);
    g.lineTo(bottom.x, bottom.y);
    g.lineTo(left.x, left.y);
    g.closePath();
    g.fillPath();

    if (strokeColor !== undefined) {
      g.lineStyle(1, strokeColor, 0.35);
      g.strokePath();
    }
  }

  private renderTerrain(): void {
    const { world } = this.state();
    const ground = Object.keys(WORLD_TEXTURES).filter((k) => /^(ground|bank|bridge)_/.test(k) && this.textures.exists(k));
    const bridges = world.buildings.filter((b) => b.definitionId === 'landmark_jembatan');
    const drawn = [world.terrain, world.unlockedCells, ground.length, JSON.stringify([...bridges, ...stationsOf(world)].map((b) => [b.originX, b.originY, b.flipped]))];
    if (drawn.every((part, i) => part === this.drawnTerrain[i])) return;
    this.drawnTerrain = drawn;
    const shown = bridgeWater(world.terrain, bridges);

    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const terrain = shown[y][x];
        const key =
          terrain === 'grass' || terrain === 'rail'
            ? `ground_grass_${(x + y) % 2 === 0 ? 'b' : 'a'}`
            : // a bridge stands over the river it crosses
              `ground_${terrain === 'bridge' || terrain === 'rail_bridge' ? 'river' : terrain}`;
        // the map's water rows are the island's beach, drawn with the island
        if (terrain === 'water' || !this.textures.exists(key)) continue;

        // Images are created once and reused: this runs on every state change.
        const i = y * world.width + x;
        let tile = this.tiles[i];
        if (!tile) {
          const c = gridToScreen(x + 0.5, y + 0.5);
          tile = this.add.image(c.x, c.y, key);
          this.tiles[i] = tile;
          this.terrainLayer.add(tile);
        }
        tile
          .setTexture(key)
          .setDisplaySize(DEFAULT_TILE_WIDTH + 2, DEFAULT_TILE_HEIGHT + 1)
          .setTint(!world.unlockedCells[y][x] ? 0x8aa978 : terrain === 'river' || terrain === 'bridge' || terrain === 'rail_bridge' ? 0x8fe0f5 : 0xffffff);
      }
    }
    this.drawWater(shown, world.width, world.height);
    this.rails?.destroy();
    this.rails = this.add.graphics();
    this.terrainLayer.add(this.rails);
    drawRails(this.rails, world);
    this.localTrain.setWorld(world);
  }

  /** The river's banks, what grows on them and its bridges, laid over the flat tiles. */
  private drawWater(shown: WorldState['terrain'], width: number, height: number): void {
    for (const art of this.waterArt) art.destroy();
    const ground = this.add.graphics();
    this.glints = this.add.graphics();
    this.terrainLayer.add([ground, this.glints]);
    this.waterArt = [ground, this.glints];
    this.streams = [];
    const plants: Array<{ x: number; y: number; kind: string; roll: number }> = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const terrain = shown[y][x];
        if (terrain !== 'river' && terrain !== 'bridge' && terrain !== 'rail_bridge') continue;
        const shape = waterShape(shown, x, y);
        drawBanks(ground, x, y, shape);
        if (shape.bridge || terrain === 'rail_bridge') continue;
        const centre = gridToScreen(x + 0.5, y + 0.5);
        this.streams.push({ x, y, axis: waterFlow(shown, x, y), cx: centre.x, cy: centre.y });
        for (const a of accessories(x, y, shape)) plants.push({ x: x + a.u, y: y + a.v, kind: a.kind, roll: a.roll });
      }
    }
    // far ones first, so a nearer plant stands in front
    for (const { x, y, kind, roll } of plants.sort((a, b) => a.x + a.y - (b.x + b.y))) {
      if (!this.textures.exists(`bank_${kind}`)) continue;
      const at = gridToScreen(x, y);
      const plant = this.add.image(at.x, at.y + 3, `bank_${kind}`).setOrigin(0.5, kind === 'lily' ? 0.5 : 0.9);
      plant.setScale((BANK_WIDTH[kind] * (0.85 + 0.3 * roll)) / plant.width).setFlipX(roll > 0.5);
      this.terrainLayer.add(plant);
      this.waterArt.push(plant);
    }
    for (const run of bridgeRuns(shown)) this.placeBridge(run);
  }

  /** One span of the river bridge: the deck lies under whoever crosses, the near rail's slices stand above them. */
  private placeBridge({ x, y, axis, length }: BridgeRun): void {
    // the picture is 512x384 at three times the map's size, its first tile's corner at (ox, 110) (river_bridge.py)
    const ox = (Math.floor((512 - (length + 1) * 96) / 2) + 96) / 512;
    const top = gridToScreen(x, y);
    const mirrored = axis === 'y';
    for (let k = -1; k < length; k++) {
      const key = k < 0 ? `bridge_river_${length}` : `bridge_river_${length}_front_${k}`;
      if (!this.textures.exists(key)) return;
      // the other direction is the same picture in a mirror, so its corner is mirrored too
      const art = this.add.image(top.x, top.y, key).setOrigin(mirrored ? 1 - ox : ox, 110 / 384).setScale(1 / 3).setFlipX(mirrored);
      if (k < 0) this.terrainLayer.add(art);
      else art.setDepth(DEPTH.standing + x + y + k + 1.9);
      this.waterArt.push(art);
    }
  }

  /** Moves the light on the water; only the tiles in view are drawn, a dozen times a second. */
  private flow(time: number): void {
    if (!this.glints || time - this.glintAt < 80) return;
    this.glintAt = time;
    this.glints.clear();
    const view = this.cameras.main.worldView;
    for (const { x, y, axis, cx, cy } of this.streams) {
      if (cx < view.x - 64 || cx > view.right + 64 || cy < view.y - 32 || cy > view.bottom + 32) continue;
      drawGlints(this.glints, x, y, axis, time);
    }
  }

  /** Plants the forest on locked land; replanted only when land opens or art arrives. */
  private growForest(): void {
    const { world } = this.state();
    const { orderSeed, logging } = this.state();
    const loaded = [
      'deco_tree', 'deco_tree_banana', 'deco_tree_bamboo', 'deco_bush',
      'world_jungle_a', 'world_jungle_b', 'world_jungle_c', 'world_rock_a',
    ].filter((k) => this.textures.exists(k));
    const from = [world.unlockedCells, loaded.length, logging];
    if (from.every((part, i) => part === this.grownFrom[i])) return;
    this.grownFrom = from;

    for (const tree of this.forest) tree.destroy();
    // a patch being logged shows its woodcutter and stumps instead of trees
    const busy = new Set(logging.map((job) => job.patch));
    this.forest = forestSpots(world, orderSeed)
      .filter((spot) => loaded.includes(spot.tree) && !hidesTunnel(spot.x, spot.y) && !busy.has(patchKey(spot.x >> 1, spot.y >> 1)))
      .map((spot) => {
        const pos = gridToScreen(spot.x + 0.5 + spot.dx, spot.y + 0.5 + spot.dy);
        const clump = spot.tree.startsWith('world_');
        const { originY, width, height } = clump
          ? { originY: 0.85, ...(SCENERY_SIZES as Record<string, { width: number; height: number }>)[spot.tree] }
          : SPRITE_MANIFEST[spot.tree];
        return this.add
          .image(pos.x, pos.y, spot.tree)
          .setOrigin(0.5, originY)
          .setDisplaySize(width * spot.scale, height * spot.scale)
          // two greens so the canopy has depth
          .setTint(noise(spot.x, spot.y, 16) > 0.5 ? 0xffffff : 0xe4efd8)
          .setDepth(DEPTH.standing + spot.x + spot.y + 1);
      });
  }

  /** The grid of open land and every plot's outline, the picked one brighter (GDD v4 §4.11). */
  private drawPlots(): void {
    const { world } = this.state();
    const { buildPick, buildGroup } = useGameStore.getState();
    const g = this.add.graphics();
    this.keep(g, 2);
    world.unlockedCells.forEach((row, y) => row.forEach((open, x) => open && this.drawIsoTile(g, x, y, 0xffffff, 0, 0xfff9ea)));
    for (const key of useGameStore.getState().soilPick) {
      const [x, y] = key.split(',').map(Number);
      // a tile already turned to grass by the draft is no longer marked
      if (world.terrain[y]?.[x] === 'fertile') this.drawIsoTile(g, x, y, 0x3d8ad1, 0.6);
    }
    for (const b of world.buildings) {
      const picked = b.instanceId === buildPick || Boolean(buildGroup?.includes(b.instanceId));
      for (let dy = 0; dy < b.footprint.height; dy++) {
        for (let dx = 0; dx < b.footprint.width; dx++) this.drawIsoTile(g, b.originX + dx, b.originY + dy, picked ? 0x3d8ad1 : 0xe5a93c, picked ? 0.6 : 0.25);
      }
    }
  }

  private buildingOn(tile: { x: number; y: number }): PlacedBuilding | undefined {
    return this.state().world.buildings.find(
      (b) => tile.x >= b.originX && tile.x < b.originX + b.footprint.width && tile.y >= b.originY && tile.y < b.originY + b.footprint.height,
    );
  }

  /** Is this building the one, or among the ones, picked up? */
  private isPicked(b: PlacedBuilding | undefined): boolean {
    const { buildPick, buildGroup } = useGameStore.getState();
    return Boolean(b && (b.instanceId === buildPick || buildGroup?.includes(b.instanceId)));
  }

  /** Before Arrange opens, its screen is there for soil alone: buildings stay where they are. */
  private soilOnly(): boolean {
    return this.state().level < ECONOMY.buildMode.level;
  }

  /** A tap in build mode: put down what is picked, or pick up what is there. */
  private tapInBuild(point: { x: number; y: number }): void {
    const ui = useGameStore.getState();
    const town = this.state();
    const tile = screenToTile(point.x, point.y);
    const on = this.buildingOn(tile);
    if (this.soilOnly()) {
      if (isBareSoil(town, tile.x, tile.y)) ui.toggleSoil([`${tile.x},${tile.y}`]);
      return;
    }
    if (ui.buildGroup) {
      const id = (on ?? (ui.buildGroup.length ? undefined : this.buildingSeenAt(point)))?.instanceId;
      // with no building picked, a tap on bare soil marks it; checked first so a tall neighbour cannot take the tap
      if (!on && !ui.buildGroup.length && isBareSoil(town, tile.x, tile.y)) return ui.toggleSoil([`${tile.x},${tile.y}`]);
      if (id) return ui.setBuildGroup(ui.buildGroup.includes(id) ? ui.buildGroup.filter((x) => x !== id) : [...ui.buildGroup, id]);
    } else {
      const picked = town.world.buildings.some((b) => b.instanceId === ui.buildPick) || town.stored.some((x) => x.building.instanceId === ui.buildPick);
      // the ground decides; a tall picture counts only while nothing is being carried
      const other = on ?? (picked ? undefined : this.buildingSeenAt(point));
      if (other && other.instanceId !== ui.buildPick) return ui.pickInBuild(other.instanceId);
      if (!picked) return ui.pickInBuild(null);
    }
    if (tile.x < 0 || tile.y < 0 || tile.x >= town.world.width || tile.y >= town.world.height) return;
    this.putDown(carryStep(town, ui.buildPick, ui.buildGroup, tile));
  }

  /** The end of a drag in build mode: carry what was held, or take in what the box covered. */
  private dragInBuild(from: { x: number; y: number }, to: { x: number; y: number }, held: boolean): void {
    const ui = useGameStore.getState();
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (held) {
      if (ui.buildGroup) return this.putDown({ type: 'MOVE_GROUP', buildingInstanceIds: ui.buildGroup, dx, dy });
      const carried = this.state().world.buildings.find((b) => b.instanceId === ui.buildPick);
      if (carried) this.putDown(carryStep(this.state(), ui.buildPick, null, { x: carried.originX + dx, y: carried.originY + dy }));
      return;
    }
    const [x0, x1] = [Math.min(from.x, to.x), Math.max(from.x, to.x)];
    const [y0, y1] = [Math.min(from.y, to.y), Math.max(from.y, to.y)];
    const boxed = this.state().world.buildings.filter(
      (b) => b.originX <= x1 && b.originX + b.footprint.width > x0 && b.originY <= y1 && b.originY + b.footprint.height > y0,
    );
    // a box takes buildings; one over open ground, with none picked yet, takes the soil instead
    if (this.soilOnly() || (!ui.buildGroup?.length && (ui.soilPick.length || !boxed.length))) {
      const soil: string[] = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (isBareSoil(this.state(), x, y)) soil.push(`${x},${y}`);
      if (soil.length) ui.toggleSoil(soil);
      return;
    }
    ui.setBuildGroup([...new Set([...(ui.buildGroup ?? []), ...boxed.map((b) => b.instanceId)])]);
  }

  private putDown(step: Parameters<typeof addStep>[2] | null): void {
    const ui = useGameStore.getState();
    if (!ui.build || !step) return;
    const res = addStep(this.controller.getState() as GameState, ui.build, step);
    ui.setLastError(res.ok ? null : res.error);
    if (!res.ok) {
      if (!ui.reducedMotion) this.cameras.main.shake(120, 0.004);
      return;
    }
    ui.setBuild(res.draft);
    if (!ui.reducedMotion) this.settleDown(step.type === 'MOVE_GROUP' ? step.buildingInstanceIds : 'buildingInstanceId' in step ? [step.buildingInstanceId] : []);
    // a group stays selected, to be nudged again
    if (step.type !== 'MOVE_GROUP') ui.pickInBuild(null);
  }

  /** What was just put down lands with the usual pop and dust. */
  private settleDown(ids: string[]): void {
    for (const b of this.state().world.buildings) {
      if (!ids.includes(b.instanceId)) continue;
      this.popping.set(b.instanceId, this.time.now);
      const at = gridToScreen(b.originX + b.footprint.width / 2, b.originY + b.footprint.height / 2);
      dust(this, at.x, at.y);
    }
  }

  private renderBuildings(): void {
    for (const object of this.structures) {
      this.tweens.killTweensOf(object);
      object.destroy();
    }
    this.structures = [];
    this.bubbles = [];
    this.bobbers = [];
    this.critters = [];
    this.signs = [];
    this.pictures = [];
    this.wheels = [];
    this.pieces = [];
    this.flags = [];
    this.poles = [];
    this.choppers = [];
    this.lively = [];
    const state = this.state();
    const sorted = [...state.world.buildings].sort(
      (a, b) => a.originX + a.originY - (b.originX + b.originY),
    );

    for (const b of sorted) {
      this.drawBuilding(b);
    }
    this.drawLogging();
    this.drawLights();
    if (useGameStore.getState().build) this.drawPlots();
    else {
      this.drawTownMarks();
      this.drawWaiting();
      this.drawFirstChop();
    }
    this.fadeRoofs();
    this.noticeFinished();
    this.syncSmoke();
    this.drawVendors();
    this.syncEgrets();
    this.syncVolcano();
    this.leafy = [
      // fields are left out: a flat diamond swayed off its tile no longer lies on the grid
      ...(this.structures.filter((o) => o instanceof Phaser.GameObjects.Sprite && /^(deco_tree|deco_bush)/.test(o.texture.key)) as Phaser.GameObjects.Sprite[]),
      ...(this.forest.filter((tree) => !tree.texture.key.startsWith('world_')) as unknown as Phaser.GameObjects.Sprite[]),
    ];
  }

  /** Patches being logged: the woodcutter and a countdown, then the felled logs to haul. */
  private drawMark(x: number, y: number, text: string, colour: string): void {
    this.pill(x, y, text, Phaser.Display.Color.HexStringToColor(colour).color, '#2E1E14');
  }

  /** A rounded tag for a number: countdowns and the needs view. Returns where it can be tapped. */
  private pill(x: number, y: number, text: string, fill = 0x3d2a18, ink = '#FFF9EA'): Phaser.Geom.Rectangle {
    const label = this.add.text(0, 0, text, { fontFamily: SIGN_FONT, fontSize: '13px', fontStyle: 'bold', color: ink }).setOrigin(0.5);
    const w = label.width + 18;
    const h = 22;
    const back = this.add.graphics();
    back.fillStyle(0x2e1e14, 1).fillRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 6, 13);
    back.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 11);
    this.keep(this.add.container(x, y, [back, label]), DEPTH.badges + 1);
    return new Phaser.Geom.Rectangle(x - w / 2 - 2, y - h / 2 - 2, w + 4, h + 6);
  }

  /** The village's league tier as a round medal on the gate, colour by tier, from the day the league opens. */
  private drawTierBadge(gate: Phaser.GameObjects.Sprite, depth: number): void {
    const state = this.state();
    if (!leagueOpen(state)) return;
    const tier = state.league.tier;
    const colour = Phaser.Display.Color.HexStringToColor(ECONOMY.league.badgeColors[tier] ?? '#6fae3c').color;
    const top = gate.y - gate.originY * gate.displayHeight;
    const medal = this.add.graphics({ x: gate.x, y: top + 10 });
    medal.fillStyle(0x2e1e14, 1).fillCircle(0, 0, 9);
    medal.fillStyle(colour, 1).fillCircle(0, 0, 7.5);
    medal.fillStyle(0xfff9ea, 0.85).fillCircle(-2, -2, 2.2);
    // one small star per tier above the first, so the rank reads without a colour
    for (let i = 0; i < tier; i++) medal.fillStyle(0xfff9ea, 1).fillCircle(-6 + (12 / Math.max(1, tier)) * (i + 0.5), 12, 1.6);
    this.keep(medal, depth + 1);
  }

  /** A thin bar on a growing field's soil that fills as the crop ripens. */
  private fieldBar(x: number, y: number, ratio: number): void {
    const bar = this.add.graphics();
    bar.fillStyle(0x2e1e14, 0.7).fillRoundedRect(x - 16, y - 4, 32, 8, 4);
    bar.fillStyle(0x7cc65a, 1).fillRoundedRect(x - 14, y - 2, Math.max(4, 28 * Math.min(1, ratio)), 4, 2);
    this.keep(bar, DEPTH.badges);
  }

  /** A small round badge on a field: a tick when it is ripe, a seedling when it is bare. Returns a finger-sized tap area. */
  private fieldBadge(x: number, y: number, ring: number, art: string | null, mark: string, bob: boolean): Phaser.Geom.Rectangle {
    const back = this.add.graphics();
    back.fillStyle(0x2e1e14, 1).fillCircle(0, 1, 10.5);
    back.fillStyle(ring, 1).fillCircle(0, 0, 9);
    back.fillStyle(0xfff9ea, 1).fillCircle(0, 0, 6.5);
    const parts: Phaser.GameObjects.GameObject[] = [back];
    if (art && this.textures.exists(art)) parts.push(this.add.image(0, 0, art).setDisplaySize(11, 11));
    else parts.push(this.add.text(0, 0, mark, { fontFamily: SIGN_FONT, fontSize: '11px', fontStyle: 'bold', color: '#2F7A2C' }).setOrigin(0.5));
    const box = this.add.container(x, y, parts);
    this.keep(box, DEPTH.badges + 1);
    if (bob) this.bobbers.push({ box, y });
    return new Phaser.Geom.Rectangle(x - 18, y - 16, 36, 32);
  }

  /**
   * A round speech bubble holding a picture, so what waits here is read without words.
   * `ring` says what kind of call it is; `done` adds a tick for something to pick up.
   */
  private bubble(x: number, y: number, art: string | null, ring: number, done = false, mark = '', scale = 1, progress?: number): Phaser.Geom.Rectangle {
    const back = this.add.graphics();
    back.fillStyle(0x2e1e14, 1).fillCircle(0, 2, 21).fillTriangle(-9, 16, 9, 16, 0, 30);
    back.fillStyle(ring, 1).fillCircle(0, 0, 19).fillTriangle(-6, 15, 6, 15, 0, 25);
    back.fillStyle(0xfff9ea, 1).fillCircle(0, 0, 15);
    const parts: Phaser.GameObjects.GameObject[] = [back];
    if (progress !== undefined) {
      // a ring that fills clockwise from the top as the work gets done, drawn over the bubble's coloured band
      const arc = this.add.graphics();
      // a dark track under it, so what is left to grow reads at a glance
      arc.lineStyle(5, 0x2e1e14, 0.6).beginPath().arc(0, 0, 17, 0, Math.PI * 2, false).strokePath();
      arc.lineStyle(5, 0x7cc65a, 1).beginPath().arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.03, Math.min(1, progress)), false).strokePath();
      parts.push(arc);
    }
    if (art && this.textures.exists(art)) parts.push(this.add.image(0, 0, art).setDisplaySize(24, 24));
    else parts.push(this.add.text(0, 0, mark, { fontFamily: SIGN_FONT, fontSize: '14px', fontStyle: 'bold', color: '#2E1E14' }).setOrigin(0.5));
    if (done) {
      const tick = this.add.graphics();
      tick.fillStyle(0xffffff, 1).fillCircle(14, -13, 9);
      tick.fillStyle(0x2f7a2c, 1).fillCircle(14, -13, 7);
      tick.lineStyle(2, 0xffffff, 1).lineBetween(11, -13, 13, -10).lineBetween(13, -10, 18, -16);
      parts.push(tick);
    }
    const box = this.add.container(x, y, parts).setScale(scale);
    this.keep(box, DEPTH.badges + 1);
    this.bobbers.push({ box, y });
    // a small bubble covers only its circle, not the tail: the tail reaches down over whatever stands below it
    return new Phaser.Geom.Rectangle(x - (scale < 1 ? 20 : 22) * scale, y - (scale < 1 ? 20 : 22) * scale, (scale < 1 ? 40 : 44) * scale, (scale < 1 ? 36 : 52) * scale);
  }

  /** After dark, light shows at the windows and lamps of what stands, and nowhere else. */
  private drawLights(): void {
    if (!this.glowing) return;
    for (const { sprite } of this.pictures) {
      for (const light of LIGHTS[sprite.texture.key] ?? []) {
        const fx = sprite.flipX ? 1 - light.x : light.x;
        const x = sprite.x + (fx - sprite.originX) * sprite.displayWidth;
        const y = sprite.y + (light.y - sprite.originY) * sprite.displayHeight;
        // a building or a tree standing in front hides the light behind it
        const inFront = (other: Phaser.GameObjects.GameObject) => other instanceof Phaser.GameObjects.Image && other.depth > sprite.depth && this.covers(other, x, y);
        if (this.pictures.some((p) => inFront(p.sprite)) || this.forest.some(inFront)) continue;
        // a window is only a glow over the painted one; no shape of its own
        const window = light.kind === 'window';
        const halo = window ? sprite.displayWidth * 0.11 : Math.max(30, sprite.displayWidth * light.spread);
        this.keep(this.add.image(x, y, window ? 'kk_window' : 'kk_glow').setDisplaySize(halo, halo).setBlendMode(Phaser.BlendModes.ADD), DEPTH.glow);
        if (!window) {
          // a small bright core: larger reads as a floating ball
          this.keep(this.add.circle(x, y, Math.min(3, Math.max(1.5, sprite.displayWidth * 0.06)), 0xfff1b8, 0.85), DEPTH.glow);
        }
      }
    }
  }

  private covers(sprite: Phaser.GameObjects.Image, x: number, y: number): boolean {
    const bounds = sprite.getBounds();
    if (!bounds.contains(x, y)) return false;
    const fx = (x - bounds.x) / bounds.width;
    const px = Math.floor((sprite.flipX ? 1 - fx : fx) * sprite.frame.width);
    const py = Math.floor(((y - bounds.y) / bounds.height) * sprite.frame.height);
    return (this.textures.getPixelAlpha(px, py, sprite.texture.key) ?? 0) > 128;
  }

  /** Countdowns over building sites and, in the needs view, each house's needs. */
  private drawTownMarks(): void {
    const state = this.state();
    const now = state.lastSimAt;
    const view = useGameStore.getState().needsView;
    for (const b of state.world.buildings) {
      const at = gridToScreen(b.originX + b.footprint.width / 2, b.originY + b.footprint.height / 2);
      const y = at.y - DEFAULT_TILE_HEIGHT * 1.4;
      if (!isBuilt(b, now)) {
        // the same ring bubble as everything else that is being made; a new building knows when it began,
        // an upgrade does not, so it shows the hammer alone
        const fresh = b.level === 1 && b.readyAt > b.placedAt;
        const ratio = fresh ? Math.min(1, Math.max(0, (now - b.placedAt) / (b.readyAt - b.placedAt))) : undefined;
        this.bubble(at.x, y - 8, 'ui_build', 0x8a6a45, false, '', 1, ratio);
      } else if (view && b.definitionId === 'rumah') {
        // a tick or a cross beside the count, so colour is not the only sign
        const met = needsMet(state.world, b, now) as string[];
        const wanted = (nextStage(b) ?? ECONOMY.town.stages[ECONOMY.town.stages.length - 1]).needs;
        const have = wanted.filter((need) => met.includes(need)).length;
        this.drawMark(at.x, y, `${have === wanted.length ? '✓' : '✗'} ${have}/${wanted.length}`, have === wanted.length ? '#bfe3a8' : '#f4b59a');
      }
    }
  }

  /** A building drawn across a field that wants attention is shown half through. */
  private fadeRoofs(): void {
    const { cropPlots, world } = this.state();
    const wanting = new Set(cropPlots.filter((p) => p.status !== 'GROWING').map((p) => p.buildingInstanceId));
    const spots = world.buildings.filter((b) => wanting.has(b.instanceId)).map((b) => ({ ...gridToScreen(b.originX + 0.5, b.originY + 0.5), depth: b.originX + b.originY }));
    for (const { sprite } of this.pictures) {
      const bounds = sprite.getBounds();
      const hides = spots.some((s) => DEPTH.standing + s.depth + 1 < sprite.depth && bounds.contains(s.x, s.y));
      sprite.setAlpha(hides ? 0.55 : 1);
    }
  }

  /** Until the first patch is cut, a bouncing arrow points at the bush below the camp. */
  private drawFirstChop(): void {
    const state = this.state();
    if (state.level >= 3 || tipsDone(state).log) return;
    const at = gridToScreen(5, 7); // below the camp, inside a phone's first view
    const arrow = this.add.text(at.x, at.y - 34, '▼', { fontFamily: SIGN_FONT, fontSize: '30px', color: '#FFD166', stroke: '#2E1E14', strokeThickness: 5 }).setOrigin(0.5);
    this.keep(arrow, DEPTH.badges + 2);
    if (!useGameStore.getState().reducedMotion) this.tweens.add({ targets: arrow, y: arrow.y - 10, duration: 500, yoyo: true, repeat: -1 });
  }

  /** A bubble over whatever stands idle, so it can be seen without opening it. */
  private drawWaiting(): void {
    const state = this.state();
    const idle = waiting(state);
    // a new town has a few fields and needs telling which is empty; a big farm only gets a faint plus on each
    const fewFields = idle.filter((w) => w.kind === 'field').length <= ECONOMY.waitingBubbles.fieldsUpTo;
    for (const { kind, building: b } of idle) {
      const at = gridToScreen(b.originX + b.footprint.width / 2, b.originY + b.footprint.height / 2);
      if (kind === 'field' && fewFields) {
        // bare soil gets a plain "+" and no crop picture: a crop on it would read as planted
        this.signs.push({ area: this.fieldBadge(at.x, at.y - DEFAULT_TILE_HEIGHT * FIELD_BADGE_RISE, 0x7cc65a, 'ui_sprout', '+', false), building: b });
        continue;
      }
      // fields are many and small: a faint plus on the soil, no bubble
      if (kind === 'field') {
        const plus = this.add.text(at.x, at.y, '+', { fontFamily: SIGN_FONT, fontSize: '18px', fontStyle: 'bold', color: '#F3EAD3' }).setOrigin(0.5).setAlpha(0.55);
        this.keep(plus, DEPTH.badges);
        // a field's small plus gets a finger-sized target
        const area = plus.getBounds();
        Phaser.Geom.Rectangle.Inflate(area, 14, 8);
        this.signs.push({ area, building: b });
        continue;
      }
      const herd = state.livestock.find((l) => l.buildingInstanceId === b.instanceId);
      const y = at.y - DEFAULT_TILE_HEIGHT * 1.6;
      if (kind === 'short') {
        // nobody to work it: people, on red
        this.signs.push({ area: this.bubble(at.x, y, 'ui_people', 0xc0452f, false, '!'), building: b });
        continue;
      }
      // a hungry pen shows what it eats; an idle workshop shows the hammer
      const area = herd
        ? this.bubble(at.x, y, `item_${STARTER_LIVESTOCK[herd.definitionId].feedItemId}`, 0xc0452f, false, '!')
        : this.bubble(at.x, y, 'ui_build', 0x8a6a45, false, 'Zz');
      this.signs.push({ area, building: b });
    }
  }

  private drawLogging(): void {
    const now = Date.now();
    const back = this.state().logging.some((job) => job.patch === HILLS && job.readyAt <= now);
    const hut = back ? this.state().world.buildings.find((b) => b.definitionId === 'rumah_penebang') : undefined;
    if (hut) {
      // parties from the hills have no patch to stand on, so their load waits over the hut
      const at = gridToScreen(hut.originX + 1, hut.originY + 1);
      this.bubbles.push({ area: this.bubble(at.x, at.y - DEFAULT_TILE_HEIGHT * 2.4, 'item_bambu', 0xe5a93c, true, '✓'), command: { type: 'HAUL_GATHERING', timestampMs: now } });
    }
    for (const job of this.state().logging) {
      if (job.patch === HILLS) continue;
      const [px, py] = job.patch.split(',').map(Number);
      const x = px * PATCH;
      const y = py * PATCH;
      const at = gridToScreen(x + 1, y + 1);
      const ready = job.readyAt <= now;
      // in front of the trees of the patches just beyond, so the work is never hidden
      const depth = DEPTH.standing + x + y + 7;

      // while chopping, what is being cut stands there; afterwards its wood lies on the ground
      const type = patchType(this.state().orderSeed, px, py);
      const art = ready ? 'deco_logs' : CUTTING[type];
      if (this.textures.exists(art)) {
        if (art === 'world_rock_a') this.keep(this.add.image(at.x, at.y, art).setOrigin(0.5, 0.85).setDisplaySize(56, 44), depth);
        else this.addWorldSprite(art, at.x, at.y, depth);
      }
      // the stump left standing where the tree was: under the woodcutter's axe, and beside the logs once it is down
      if (this.textures.exists('deco_stump')) this.addWorldSprite('deco_stump', ready ? at.x - 20 : at.x + 2, at.y + (ready ? 9 : 7), depth - 0.2);
      if (!ready && this.textures.exists(CHOP.key)) {
        // facing the stump from its right; mirrored art mirrors the feet inside the frame too
        const still = useGameStore.getState().reducedMotion;
        const cutter = this.add
          .sprite(at.x + 22, at.y + 6, CHOP.key, still ? 1 : swingFrame(this.time.now))
          .setOrigin(1 - CHOP.originX, CHOP.originY)
          .setDisplaySize(CHOP.width, CHOP.height)
          .setFlipX(true);
        this.keep(cutter, depth + 0.5);
        if (!still) this.choppers.push({ sprite: cutter, x: at.x, y: at.y });
      }

      const y2 = at.y - DEFAULT_TILE_HEIGHT * 1.6;
      if (ready) this.bubbles.push({ area: this.bubble(at.x, y2, 'item_kayu', 0xe5a93c, true, '✓'), command: { type: 'HAUL_LOGS', x, y, timestampMs: now } });
      else {
        // the same ring as every other piece of work; the length of the cut is known from its kind
        const whole = Math.max(job.readyAt - now, patchMs(this.state(), type));
        this.bubble(at.x, y2, 'item_kayu', 0x8a6a45, false, '', 1, 1 - (job.readyAt - now) / whole);
      }
    }
  }

  private drawBuilding(b: PlacedBuilding): void {
    const def = STARTER_BUILDINGS[b.definitionId];
    const site = !isBuilt(b, this.state().lastSimAt);
    // a house under improvement shows as a building site too, and grows a stage when it is done
    // a bought house style covers every stage; it changes looks only
    const style = b.definitionId === 'rumah' ? this.state().worn.house : undefined;
    // a workshop grown to level 3 wears its bigger building
    const grown = b.level >= 3 && SPRITE_MANIFEST[`up_${b.definitionId}`] ? `up_${b.definitionId}` : undefined;
    const era = b.definitionId === 'rumah' && !style ? houseLook(this.state(), b.level) : undefined;
    const key = site ? 'bldg_scaffold' : grown ? grown : style ? `bldg_${style}` : era ? era : b.definitionId === 'rumah' && b.level > 1 ? `bldg_house_lvl${b.level}` : def?.assetKey;
    const manifest = key ? SPRITE_MANIFEST[key] : undefined;
    const center = gridToScreen(
      b.originX + b.footprint.width / 2,
      b.originY + b.footprint.height / 2,
    );

    // Roads lie flat under everything; anything else sorts by the middle of its footprint.
    const depth =
      isSurface(b.definitionId)
        ? 1
        : DEPTH.standing + b.originX + b.originY + (b.footprint.width + b.footprint.height) / 2;
    if (manifest && this.textures.exists(manifest.textureKey)) {
      // the scaffold is drawn for a 2x2 plot and shrunk for smaller ones
      const sprite = this.addWorldSprite(manifest.textureKey, center.x, center.y, depth, site ? (b.footprint.width + b.footprint.height) / 4 : footprintScale(manifest.footprint, b.footprint), !site && b.flipped);
      if (!site && (b.definitionId === 'landmark_gapura' || b.definitionId === 'shop_gapura')) this.drawTierBadge(sprite, depth);
      if (site && this.textures.exists(CHOP.key)) {
        const builder = this.add.sprite(center.x + 26, center.y + 22, CHOP.key, 1).setOrigin(1 - CHOP.originX, CHOP.originY).setDisplaySize(CHOP.width, CHOP.height).setFlipX(true);
        this.keep(builder, depth + 2); // in front of whatever stands beside the site
        if (!useGameStore.getState().reducedMotion) this.choppers.push({ sprite: builder, x: center.x, y: center.y });
      }
      // picked up in build mode: lifted off its plot
      if (useGameStore.getState().build && this.isPicked(b)) sprite.y -= LIFT_PX;
      if (b.definitionId !== 'sawah') this.pictures.push({ sprite, id: b.instanceId });
      if (MILL_WHEELS[sprite.texture.key] && !site && !useGameStore.getState().reducedMotion) this.addWheel(b.instanceId, sprite, !!b.flipped, depth);
      if (!site && !useGameStore.getState().reducedMotion) this.addEffects(b.instanceId, sprite, !!b.flipped, depth);
      if (!site) this.drawCritters(b, center, depth);
      if (!site && LIVING_LANDMARKS[b.definitionId]) this.drawLively(LIVING_LANDMARKS[b.definitionId], center, depth, !!b.flipped, footprintScale(manifest.footprint, b.footprint));
    }

    const state = this.state();
    const plot = state.cropPlots.find((p) => p.buildingInstanceId === b.instanceId);
    const factory = state.factories.find((f) => f.buildingInstanceId === b.instanceId);
    const herd = state.livestock.find((l) => l.buildingInstanceId === b.instanceId);
    const animalReady = herd?.animals.some((a) => a.status === 'READY');
    const nextAnimal = herd?.animals
      .filter((a) => a.status === 'PRODUCING' && a.startedAt && a.readyAt)
      .sort((x, y) => x.readyAt! - y.readyAt!)[0];

    if (plot?.status === 'GROWING' && this.textures.exists('crop_growing')) {
      this.addWorldSprite('crop_growing', center.x, center.y, depth + 0.1, b.footprint.width / 2);
    } else if (plot?.status === 'READY') {
      // each crop has its own ripe field; one with no picture of its own stands as the first
      const own = `crop_ready_${plot.cropId ?? plot.lastCrop ?? ''}`;
      const key = this.textures.exists(own) ? own : 'crop_ready';
      if (this.textures.exists(key)) this.addWorldSprite(key, center.x, center.y, depth + 0.1, b.footprint.width / 2);
    }

    if (useGameStore.getState().build) return;

    let badgeIcon = '';
    let progressRatio: number | null = null;
    // the game's own clock, as the sim and the building-site timers use: the device clock can run ahead of or behind it
    const now = state.lastSimAt;

    if (plot?.status === 'READY' || animalReady) {
      badgeIcon = 'badge_ready';
    } else if (plot?.status === 'GROWING' && plot.plantedAt && plot.readyAt) {
      progressRatio = Math.min(
        1,
        Math.max(0, (now - plot.plantedAt) / Math.max(1, plot.readyAt - plot.plantedAt)),
      );
      badgeIcon = 'badge_growing';
    } else if (nextAnimal?.startedAt && nextAnimal.readyAt) {
      progressRatio = Math.min(
        1,
        Math.max(0, (now - nextAnimal.startedAt) / Math.max(1, nextAnimal.readyAt - nextAnimal.startedAt)),
      );
      badgeIcon = 'badge_animal';
    } else if (factory?.jobs.some((j) => j.readyAt <= now)) {
      badgeIcon = 'badge_production';
    } else if (factory?.jobs.length) {
      const job = factory.jobs[0];
      progressRatio = Math.min(
        1,
        Math.max(0, (now - job.startedAt) / Math.max(1, job.readyAt - job.startedAt)),
      );
      badgeIcon = 'hud_timer';
    }

    if (plot) {
      // Fields sit side by side, so no text: a short bar on the soil fills as the crop ripens, and a bare icon takes over when it is ripe.
      if (plot.status === 'GROWING' && progressRatio !== null) {
        // the field's own crop art shows what grows; a thin bar on the soil shows how far. Nothing covers the field, so a tap opens it.
        this.fieldBar(center.x, center.y + 6, progressRatio);
      }
      if (plot.status === 'READY') {
        // a small tick badge on the plot's far edge; one tap on it harvests, a tap on the field itself opens it
        const area = this.fieldBadge(center.x, center.y - DEFAULT_TILE_HEIGHT * FIELD_BADGE_RISE, 0xe5a93c, null, '✓', false);
        this.bubbles.push({ area, command: { type: 'HARVEST_CROP', buildingInstanceId: b.instanceId } });
      }
      return;
    }

    const y = center.y - DEFAULT_TILE_HEIGHT * 1.5;
    const buildingInstanceId = b.instanceId;
    if (badgeIcon === 'badge_production' && factory) {
      const job = factory.jobs.find((j) => j.readyAt <= now)!;
      this.bubbles.push({ area: this.bubble(center.x, y, `item_${job.recipeId}`, 0xe5a93c, true, '✓'), command: { type: 'COLLECT_PRODUCTION', buildingInstanceId } });
    } else if (badgeIcon === 'badge_ready' && herd) {
      this.bubbles.push({ area: this.bubble(center.x, y, `item_${STARTER_LIVESTOCK[herd.definitionId].productItemId}`, 0xe5a93c, true, '✓'), command: { type: 'COLLECT_ANIMAL_PRODUCT', buildingInstanceId } });
    } else if (progressRatio !== null) {
      // the same ring bubble as a field's, over the building: what is being made, and how far along it is
      const art = herd && nextAnimal ? `item_${STARTER_LIVESTOCK[herd.definitionId].productItemId}` : factory?.jobs.length ? `item_${factory.jobs[0].recipeId}` : null;
      // the ring is the timer: no number beside it (the building's sheet has the time left)
      this.bubble(center.x, y, art, 0x8a6a45, false, '', 1, progressRatio);
    }
  }

  /** Each animal of a pen as its own sprite, in front of the building it lives in. */
  private drawCritters(b: PlacedBuilding, center: { x: number; y: number }, depth: number): void {
    const critter = CRITTERS[b.definitionId];
    const herd = this.state().livestock.find((l) => l.buildingInstanceId === b.instanceId);
    if (!critter || !herd || !this.textures.exists(critter.art)) return;
    const still = useGameStore.getState().reducedMotion;
    herd.animals.forEach((animal, index) => {
      const moving = !still && animal.status !== 'IDLE';
      const at = critterPose(critter, index, this.time.now, moving);
      const sprite = this.add.image(center.x + at.x, center.y + at.y, critter.art).setOrigin(0.5, 0.85);
      sprite.setScale(critter.size / Math.max(sprite.width, sprite.height)).setFlipX(at.facingLeft);
      // nearer the bottom of the yard is nearer the eye
      this.keep(sprite, depth + 0.3 + (at.y - critter.yard.y) / 1000);
      this.critters.push({ sprite, critter, index, x: center.x, y: center.y, moving });
    });
  }

  /** The people of a landmark, and the part of its picture that passes in front of them. */
  private drawLively(life: LivingLandmark, center: { x: number; y: number }, depth: number, flipped: boolean, scale: number): void {
    const walkers = Array.from({ length: life.walk.people }, (_, index) => {
      const sheet = VILLAGER_SHEETS[(index * 3 + 1) % VILLAGER_SHEETS.length];
      const sprite = this.add.sprite(center.x, center.y, sheet.key, 1).setOrigin(0.5, 0.92).setDisplaySize(sheet.width, sheet.height);
      this.keep(sprite, depth + 0.2);
      return { sprite, sheet };
    });
    if (life.front && this.textures.exists(life.front)) this.addWorldSprite(life.front, center.x, center.y, depth + 0.4, scale, flipped);
    this.lively.push({ life, center, flipped, walkers });
    this.moveLively(this.time.now);
  }

  private moveLively(time: number): void {
    const still = useGameStore.getState().reducedMotion;
    for (const { life, center, flipped, walkers } of this.lively) {
      // with motion reduced they stand where a moment of the walk would put them
      const now = still ? 3000 : time;
      walkers.forEach(({ sprite, sheet }, index) => {
        const at = walkerPose(life.walk, index, now, flipped);
        sprite.setPosition(center.x + at.x, center.y + at.y).setFlipX(at.facingLeft);
        if (!this.textures.exists(sheet.key)) return;
        if (sprite.texture.key !== sheet.key) sprite.setTexture(sheet.key, 1).setDisplaySize(sheet.width, sheet.height);
        sprite.setFrame(walkFrame(at.tiles, !still, ECONOMY.villagers.framesPerTile, 4));
      });
    }
  }

  private keep(object: Phaser.GameObjects.GameObject & { setDepth(depth: number): unknown }, depth: number): void {
    object.setDepth(depth);
    this.structures.push(object);
  }

  private addWorldSprite(key: string, x: number, y: number, depth: number, scale = 1, flip = false): Phaser.GameObjects.Sprite {
    const { originX, originY, width, height } = SPRITE_MANIFEST[key];
    const sprite = this.add.sprite(x, y, key).setOrigin(originX, originY).setDisplaySize(width * scale, height * scale).setFlipX(flip);
    this.keep(sprite, depth);
    return sprite;
  }

  /** While placing something houses need: the tiles it reaches and the houses it would serve. */
  private drawReach(def: { id: string; footprint: { width: number; height: number } }, x: number, y: number): void {
    const reach = (ECONOMY.town.reach as Record<string, number>)[def.id];
    if (reach === undefined) return;
    const { world } = this.state();
    const { width, height } = def.footprint;
    for (let ty = y - reach - 1; ty < y + height + reach + 1; ty++) {
      for (let tx = x - reach - 1; tx < x + width + reach + 1; tx++) {
        if (tx >= 0 && ty >= 0 && world.unlockedCells[ty]?.[tx]) this.drawIsoTile(this.previewGraphics, tx, ty, 0x5ab4d6, 0.18);
      }
    }
    const here = { instanceId: '', definitionId: def.id, originX: x, originY: y, footprint: def.footprint, placedAt: 0, readyAt: 0, level: 1 };
    for (const house of world.buildings) {
      if (house.definitionId !== 'rumah' || distance(here, house) > reach) continue;
      for (let dy = 0; dy < house.footprint.height; dy++) {
        for (let dx = 0; dx < house.footprint.width; dx++) this.drawIsoTile(this.previewGraphics, house.originX + dx, house.originY + dy, 0xffd66b, 0.5, 0xffd66b);
      }
    }
  }

  private renderPreview(): void {
    this.previewGraphics.clear();
    if (!this.hoverTile) return;

    const ui = useGameStore.getState();
    if (ui.build) {
      const town = this.state();
      const tile = this.hoverTile;
      if (this.boxing) {
        for (let y = Math.min(this.pressed.y, tile.y); y <= Math.max(this.pressed.y, tile.y); y++) {
          for (let x = Math.min(this.pressed.x, tile.x); x <= Math.max(this.pressed.x, tile.x); x++) this.drawIsoTile(this.previewGraphics, x, y, 0x3d8ad1, 0.35, 0x3d8ad1);
        }
        return;
      }
      const step = carryStep(town, ui.buildPick, ui.buildGroup, tile);
      if (!step) return;
      const fits = addStep(this.controller.getState() as GameState, ui.build, step).ok;
      const colour = fits ? 0x4d9a4e : 0xd1493b;
      const carried =
        step.type === 'MOVE_GROUP'
          ? town.world.buildings.filter((b) => step.buildingInstanceIds.includes(b.instanceId)).map((b) => ({ ...b, originX: b.originX + step.dx, originY: b.originY + step.dy }))
          : [town.world.buildings.find((b) => b.instanceId === ui.buildPick) ?? town.stored.find((x) => x.building.instanceId === ui.buildPick)!.building].map((b) => ({ ...b, originX: tile.x, originY: tile.y }));
      for (const b of carried) {
        this.drawReach({ id: b.definitionId, footprint: b.footprint }, b.originX, b.originY);
        for (let dy = 0; dy < b.footprint.height; dy++) {
          for (let dx = 0; dx < b.footprint.width; dx++) this.drawIsoTile(this.previewGraphics, b.originX + dx, b.originY + dy, colour, 0.55, colour);
        }
      }
      return;
    }
    const defId = ui.placingBuildingId;
    if (!defId) {
      this.drawIsoTile(
        this.previewGraphics,
        this.hoverTile.x,
        this.hoverTile.y,
        0xe5a93c,
        0.35,
        0xe5a93c,
      );
      return;
    }

    const state = this.state();
    const base = buildingFor(defId, state.world.buildings);
    if (!base) return;
    // a turned building keeps its turned footprint while it is being moved
    const moving = state.world.buildings.find((b) => b.instanceId === ui.movingInstanceId);
    const def = moving ? { ...base, footprint: moving.footprint } : base;

    const check = ui.movingInstanceId
      ? validateMove(state.world, def, ui.movingInstanceId, this.hoverTile.x, this.hoverTile.y)
      : validatePlacement(
          state.world,
          def,
          this.hoverTile.x,
          this.hoverTile.y,
          state.currency,
          state.level,
          state.population,
        );

    this.drawReach(def, this.hoverTile.x, this.hoverTile.y);
    const previewColor = check.valid ? 0x4d9a4e : 0xd1493b;
    for (let dy = 0; dy < def.footprint.height; dy++) {
      for (let dx = 0; dx < def.footprint.width; dx++) {
        const gx = this.hoverTile.x + dx;
        const gy = this.hoverTile.y + dy;
        if (gx < state.world.width && gy < state.world.height) {
          this.drawIsoTile(
            this.previewGraphics,
            gx,
            gy,
            previewColor,
            0.55,
            previewColor,
          );
        }
      }
    }
  }

  shutdown(): void {
    this.scale.off('resize', this.keepMiddle, this);
    this.unsubState?.();
    this.unsubHome?.();
    this.unsubEvents?.();
    this.unsubCommands?.();
  }
}

export { DEFAULT_TILE_WIDTH };

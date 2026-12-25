/** Landmarks that move: who walks on them, what sails under them, and the part drawn in front of both. */

/** A spot on a landmark, in game px from the middle of its footprint. */
export type Spot = readonly [number, number];

export interface LivingLandmark {
  /** The picture of what stands between the viewer and the walkers, where something does. */
  front?: string;
  /** Villagers go along this path and back. */
  walk: { path: readonly Spot[]; people: number; seconds: number };
  /** A boat comes out from under, where the path starts, and goes back. */
  boat?: { art: string; width: number; path: readonly Spot[]; seconds: number };
}

/** The paths are printed by tools/asset-pipeline/landmark_sprites.py, traced on the chosen picture. */
/** An open-front landmark's stroll: nothing of the picture passes in front, so the path keeps to the near side. */
const stroll = (path: readonly Spot[]): LivingLandmark => ({ walk: { path, people: 4, seconds: 24 } });

export const LIVING_LANDMARKS: Record<string, LivingLandmark> = {
  landmark_irigasi: stroll([[-214, 14], [-22, 112], [22, 112], [214, 14]]),
  landmark_pasar_besar: stroll([[-190, 12], [-20, 100], [20, 100], [190, 12]]),
  landmark_balai_desa: stroll([[-219, 8], [-136, 53], [-15, 99], [122, 38]]),
  landmark_gapura: stroll([[10, 112], [75, 78], [140, 45], [196, 14]]),
  landmark_alun_alun: stroll([[-166, 8], [-75, 61], [0, 75], [45, 53], [152, 8]]),
  landmark_stasiun: stroll([[-165, -40], [-20, 35], [40, 50], [120, 20]]),
  landmark_candi: stroll([[-214, 14], [-22, 115], [22, 115], [214, 14]]),
  landmark_jembatan: {
    front: 'landmark_jembatan_front',
    walk: { path: [[-99, -46], [-77, -45], [-53, -42], [-29, -39], [-4, -29], [20, -16], [44, 0], [66, 20], [88, 36]], people: 3, seconds: 14 },
    boat: { art: 'boat_jukung', width: 34, path: [[-13, 3], [-29, 9], [-23, 19], [-4, 28], [9, 34]], seconds: 8 },
  },
};

/** 0 → 1 → 0, one way taking `seconds`; `offset` spreads several of them out. */
const thereAndBack = (time: number, seconds: number, offset: number) => {
  const turn = (time / (seconds * 1000) + offset) % 2;
  return { k: turn < 1 ? turn : 2 - turn, back: turn >= 1 };
};

/** The spot a share `k` of the way along a path, and which way the path runs there. */
function along(path: readonly Spot[], k: number) {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const walked = k * lengths.reduce((a, b) => a + b, 0);
  let left = walked;
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
  const t = left / lengths[i];
  const [from, to] = [path[i], path[i + 1]];
  return { x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t, leftward: to[0] < from[0], walked };
}

export function walkerPose(walk: LivingLandmark['walk'], index: number, time: number, flipped: boolean) {
  const { k, back } = thereAndBack(time, walk.seconds, (index * 2) / walk.people);
  const at = along(walk.path, k);
  return {
    x: flipped ? -at.x : at.x,
    y: at.y,
    /** Walk sheets face right. */
    facingLeft: at.leftward !== back !== flipped,
    tiles: at.walked / 36,
  };
}

export function boatPose(boat: NonNullable<LivingLandmark['boat']>, time: number, flipped: boolean) {
  const { k, back } = thereAndBack(time, boat.seconds, 0);
  const at = along(boat.path, k);
  return { x: flipped ? -at.x : at.x, y: at.y, alpha: Math.min(1, k * 4), facingLeft: at.leftward !== back !== flipped };
}

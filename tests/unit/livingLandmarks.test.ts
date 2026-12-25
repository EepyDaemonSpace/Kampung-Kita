import { describe, expect, it } from 'vitest';
import { boatPose, LIVING_LANDMARKS, walkerPose } from '@/data/assets/landmarks';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';

const { walk, boat: bridgeBoat } = LIVING_LANDMARKS.landmark_jembatan;
const boat = bridgeBoat!;

describe('a living landmark', () => {
  it('walks its people along the deck and back', () => {
    const [first, last] = [walk.path[0], walk.path[walk.path.length - 1]];
    const start = walkerPose(walk, 0, 0, false);
    expect([start.x, start.y]).toEqual(first);
    expect(walkerPose(walk, 0, walk.seconds * 1000 - 1, false).x).toBeCloseTo(last[0], 0);
    expect(walkerPose(walk, 0, walk.seconds * 2000, false).x).toBeCloseTo(start.x);
    expect(walkerPose(walk, 0, walk.seconds * 1500, false).facingLeft).toBe(true);
  });

  it('mirrors with a turned building, and hides the boat under the arch', () => {
    expect(walkerPose(walk, 1, 500, true).x).toBeCloseTo(-walkerPose(walk, 1, 500, false).x);
    expect(boatPose(boat, 0, false).alpha).toBe(0);
  });
});

describe('every project landmark', () => {
  it('has people on the ground of its own plot', () => {
    // projects with a landmark to put up; the others only open land or a perk
    for (const id of Object.keys(ECONOMY.projects).filter((p) => STARTER_BUILDINGS[`landmark_${p}`])) {
      const life = LIVING_LANDMARKS[`landmark_${id}`];
      const { width, height } = STARTER_BUILDINGS[`landmark_${id}`].footprint;
      // inside the diamond of the plot
      for (const [x, y] of life.walk.path) if (width === height) expect(Math.abs(x) / (width * 32) + Math.abs(y) / (height * 16)).toBeLessThan(1);
    }
  });
});

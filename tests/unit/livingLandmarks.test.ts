import { describe, expect, it } from 'vitest';
import { boatPose, LIVING_LANDMARKS, walkerPose } from '@/data/assets/landmarks';

const { walk, boat } = LIVING_LANDMARKS.landmark_jembatan;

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

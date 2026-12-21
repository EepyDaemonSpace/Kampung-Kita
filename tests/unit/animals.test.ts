import { describe, expect, it } from 'vitest';
import {
  advanceLivestock,
  collectHerd,
  createLivestockState,
  feedHerd,
  STARTER_LIVESTOCK,
} from '@/domain/livestock/livestock';

const COOP = STARTER_LIVESTOCK.kandang_ayam;
const T = 5_000;
const MIN20 = 20 * 60_000;
const count = (herd: ReturnType<typeof createLivestockState>, status: string) =>
  herd.animals.filter((a) => a.status === status).length;

function fed() {
  const herd = createLivestockState('b', 'kandang_ayam');
  return feedHerd(herd, COOP, { capacity: 20, items: { pakan_ayam: 2 } }, T);
}

describe('animal herds (GDD v3 §4.2)', () => {
  it('feeds only as many animals as there is feed for', () => {
    const res = fed();
    expect(res.ok).toBe(true);
    expect(res.livestock.animals).toHaveLength(3);
    expect(count(res.livestock, 'PRODUCING')).toBe(2);
    expect(res.inventory.items.pakan_ayam).toBeUndefined();
  });

  it('gives one telur per fed animal after 20 minutes', () => {
    const early = advanceLivestock(fed().livestock, T + MIN20 - 1);
    expect(count(early, 'READY')).toBe(0);
    const done = advanceLivestock(fed().livestock, T + MIN20);
    const res = collectHerd(done, COOP, { capacity: 20, items: {} });
    expect(res.inventory.items.telur).toBe(2);
    expect(res.xpAwarded).toBe(8);
    expect(count(res.livestock, 'IDLE')).toBe(3);
  });

  it('keeps the product on the animal when the lumbung has no room for it', () => {
    const done = advanceLivestock(fed().livestock, T + MIN20);
    const res = collectHerd(done, COOP, { capacity: 1, items: {} });
    expect(res.inventory.items.telur).toBe(1);
    expect(count(res.livestock, 'READY')).toBe(1);
    expect(collectHerd(res.livestock, COOP, res.inventory)).toMatchObject({
      ok: false,
      error: 'CAPACITY_EXCEEDED',
    });
  });

  it('says why when nothing can be fed', () => {
    const herd = createLivestockState('b', 'kandang_ayam');
    expect(feedHerd(herd, COOP, { capacity: 5, items: {} }, T).error).toBe('INSUFFICIENT_INPUTS');
  });
});

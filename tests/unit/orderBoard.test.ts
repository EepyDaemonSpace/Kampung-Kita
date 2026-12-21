import { describe, expect, it } from 'vitest';
import { differentOrder, RESIDENTS, type TownOrder } from '@/domain/orders/orders';

describe('the order board', () => {
  it('gives each neighbour one slot while another is free', () => {
    let seq = 0;
    const board: TownOrder[] = [];
    for (let slot = 0; slot < RESIDENTS.length; slot++) {
      const next = differentOrder(7, seq, ['padi', 'jagung', 'beras', 'singkong', 'cabai'], 8, board);
      seq = next.seq;
      board.push(next.order);
    }
    expect(new Set(board.map((o) => o.resident)).size).toBe(RESIDENTS.length);
  });
});

/** After dark a soft glow sits on each building's own painted windows. */
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LIGHTS } from '@/data/assets/lights';

describe('night lights', () => {
  it('covers every building picture, so none is left with windows that stay dark', () => {
    const pictures = readdirSync('src/assets/gen')
      .filter((f) => /^(bldg_|up_).*\.webp$/.test(f) && !f.includes('scaffold'))
      .map((f) => f.replace('.webp', ''));
    expect(pictures.filter((id) => !LIGHTS[id]?.length)).toEqual([]);
  });

  it('puts every light inside its picture', () => {
    for (const [id, lights] of Object.entries(LIGHTS)) {
      for (const { x, y } of lights) {
        expect(x > 0 && x < 1 && y > 0 && y < 1, id).toBe(true);
      }
    }
  });
});

import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/data/balance/economy';
import { cropWeatherFactor, weatherAt } from '@/domain/weather/weather';
import { ambienceNotes } from '@/game/audio/ambience';

const BLOCK = ECONOMY.weather.blockHours * 3_600_000;
const find = (want: string) => {
  for (let block = 0; block < 500; block++) if (weatherAt(block * BLOCK) === want) return block * BLOCK;
  throw new Error(`no ${want}`);
};

describe('weather', () => {
  it('holds for a whole block and is the same every time it is asked', () => {
    const at = 100 * BLOCK;
    expect(weatherAt(at + BLOCK - 1)).toBe(weatherAt(at));
  });

  it('brings every kind of day', () => {
    const blocks = new Set(Array.from({ length: 500 }, (_, i) => weatherAt(i * BLOCK)));
    expect([...blocks].sort()).toEqual(['berawan', 'cerah', 'hujan', 'panas']);
  });

  it('only rain speeds crops', () => {
    expect(cropWeatherFactor(find('hujan'))).toBe(ECONOMY.weather.rainGrowthFactor);
    expect(cropWeatherFactor(find('cerah'))).toBe(1);
    expect(cropWeatherFactor(find('panas'))).toBe(1);
  });

  it('is heard: no birds in the rain, cicadas in the heat', () => {
    const voices = (weather: 'hujan' | 'panas' | 'cerah') =>
      Array.from({ length: 8 }, (_, step) => ambienceNotes(step, { field: true, market: false, weather }, false)).flat().map((n) => n.voice);
    expect(voices('hujan')).toEqual([]);
    expect(voices('panas')).toContain('cicada');
    expect(voices('cerah')).toContain('bird');
  });
});

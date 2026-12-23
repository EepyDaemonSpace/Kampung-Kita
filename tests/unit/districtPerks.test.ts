/** Each district's reward is something the town can feel (GDD v4 §4.7, task 124). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { tendedFields } from '@/domain/farming/care';
import { getItemCount } from '@/domain/inventory/inventory';
import { unloadBoat } from '@/domain/pinisi/pinisi';
import { sellPay } from '@/domain/season/fieldRules';
import { populationCap } from '@/domain/town/town';
import { coffeeTeaFactor, hasPerk, marketDayFactor, millSpeed, pinisiExtra, pondFish } from '@/domain/world/perks';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const SATURDAY = new Date(2026, 11, 19, 9).getTime();
const MONDAY = new Date(2026, 11, 21, 9).getTime();
const town = (done: string[] = [], at = MONDAY, patch: Partial<GameState> = {}): GameState => ({ ...townState(at), districtsDone: done, ...patch });
const P = ECONOMY.perks;

describe('Pusat Kampung: the Lurah\'s house', () => {
  it('cannot be built before the reward is claimed, and can after', () => {
    // the Lurah's house stands on a 3x3 plot, so the land beside the usual spot is opened for it
    const open = (state: GameState): GameState => ({ ...state, world: { ...state.world, unlockedCells: state.world.unlockedCells.map((row, y) => row.map((c, x) => (x >= 8 && x < 11 && y >= 6 && y < 9 ? true : c))) } });
    const place = (done: string[]) => new GameController(open(town(done, MONDAY, { level: 5 }))).dispatch({ type: 'PLACE_BUILDING', definitionId: 'rumah_lurah', originX: 8, originY: 6, timestampMs: MONDAY });
    expect(place([])).toMatchObject({ ok: false, error: 'LOCKED' });
    expect(place(['pusat'])).toMatchObject({ ok: true });
  });

  it('adds room for residents', () => {
    const s = town(['pusat']);
    const house = { instanceId: 'l', definitionId: 'rumah_lurah', originX: 8, originY: 6, footprint: { width: 2, height: 2 }, level: 1, placedAt: 0, readyAt: 0 };
    expect(populationCap([...s.world.buildings, house]) - populationCap(s.world.buildings)).toBe(ECONOMY.community.rumah_lurah.capBonus);
  });
});

describe('Sawah Utara: more of the farm tended', () => {
  it('adds fully tended fields', () => {
    expect(tendedFields(town(['sawah_utara'])) - tendedFields(town())).toBe(P.sawah_utara.fieldCare);
  });
});

describe('Tepi Sungai: the water mill and the pond', () => {
  it('speeds only the rice mill', () => {
    expect(millSpeed(town(['tepi_sungai']), 'penggilingan')).toBeCloseTo(1 - P.tepi_sungai.millSpeed);
    expect(millSpeed(town(['tepi_sungai']), 'dapur_keripik')).toBe(1);
    expect(millSpeed(town(), 'penggilingan')).toBe(1);
  });

  it('gives the pond one more fish', () => {
    expect(pondFish(town(['tepi_sungai']), 'lele')).toBe(P.tepi_sungai.pondFish);
    expect(pondFish(town(['tepi_sungai']), 'telur')).toBe(0);
    expect(pondFish(town(), 'lele')).toBe(0);
  });
});

describe('Pasar Lama: market days', () => {
  it('pay more at the weekend, and only with the reward', () => {
    expect(marketDayFactor(town(['pasar_lama'], SATURDAY))).toBeCloseTo(1 + P.pasar_lama.marketDay);
    expect(marketDayFactor(town(['pasar_lama'], MONDAY))).toBe(1);
    expect(marketDayFactor(town([], SATURDAY))).toBe(1);
  });

  it('reach what the lumbung pays for a good', () => {
    const [weekend, weekday] = [town(['pasar_lama'], SATURDAY), town(['pasar_lama'], MONDAY)];
    expect(sellPay(weekend, 'padi', 20) / sellPay(weekday, 'padi', 20)).toBeGreaterThan(1.05);
  });
});

describe('Pelabuhan: the second crate', () => {
  const returned = (done: string[]) => {
    const s = town(done, MONDAY, { level: 30 });
    return unloadBoat({ ...s, voyage: { island: 'bali', returnsAt: MONDAY - 1 } });
  };

  it('brings more home from every voyage', () => {
    const [plain, rich] = [returned([]), returned(['pelabuhan'])];
    expect(plain.ok && rich.ok).toBe(true);
    if (!plain.ok || !rich.ok) return;
    expect(getItemCount(rich.state.inventory, ECONOMY.islands.bali.gives) - getItemCount(plain.state.inventory, ECONOMY.islands.bali.gives)).toBe(P.pelabuhan.pinisiCrate);
    expect(pinisiExtra(town(['pelabuhan']))).toBe(P.pelabuhan.pinisiCrate);
  });
});

describe('Kaki Gunung: coffee and tea', () => {
  it('sell for more, and nothing else does', () => {
    const s = town(['kaki_gunung']);
    expect(coffeeTeaFactor(s, 'kopi')).toBeCloseTo(1 + P.kaki_gunung.coffeeTea);
    expect(coffeeTeaFactor(s, 'teh_manis')).toBeCloseTo(1 + P.kaki_gunung.coffeeTea);
    expect(coffeeTeaFactor(s, 'padi')).toBe(1);
    expect(coffeeTeaFactor(town(), 'kopi')).toBe(1);
  });

  it('a claimed district is a district with its perk', () => {
    expect(hasPerk(town(['kaki_gunung']), 'kaki_gunung')).toBe(true);
    expect(hasPerk(town(), 'kaki_gunung')).toBe(false);
  });
});

import { ownedBuildings } from '@/domain/world/store';
import { landmarkLocked, prestigeLocked } from '@/domain/projects/projects';
import { perkLocked } from '@/domain/world/perks';
import React, { useEffect, useState } from 'react';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { ECONOMY } from '@/data/balance/economy';
import { buildCost, buildingFor, STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import buildArt from '@/assets/gen/hud_build.webp';
import townIcon from '@/assets/gen/hud_population.webp';
import farmIcon from '@/assets/gen/icon_rice.webp';
import kitchenIcon from '@/assets/gen/icon_prepared_meal.webp';
import decoIcon from '@/assets/gen/hud_star.webp';
import { goodName, Slot } from '@/ui/game';
import { buildPlan, extraBuilders } from '@/domain/town/construction';
import { hasRank } from '@/domain/town/rank';
import { formatTime } from '@/shared/formatTime';
import { t } from '@/data/localization/strings';
import { nextCapBuilding, populationCap } from '@/domain/town/town';
import type { BuildingCategory } from '@/domain/world/types';
import { tipTab } from '@/domain/progression/tips';
import { readClosed } from '@/ui/hud/TipsList';
import { stationsOf } from '@/domain/world/rail';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, Panel } from '@/ui/theme';

type Tab = 'town' | 'farm' | 'kitchen' | 'deco';

const TAB_OF: Record<BuildingCategory, Tab> = {
  residential: 'town',
  civic: 'town',
  commercial: 'town',
  agriculture: 'farm',
  livestock: 'farm',
  infrastructure: 'farm',
  production: 'kitchen',
  decoration: 'deco',
};
const TABS: Tab[] = ['town', 'farm', 'kitchen', 'deco'];
const TAB_ART: Record<Tab, string> = { town: townIcon, farm: farmIcon, kitchen: kitchenIcon, deco: decoIcon };

export function BuildMenu(): React.ReactElement | null {
  const { buildMenuOpen, snapshot, locale, dispatch, startPlacing, toggleBuildMenu, setLastError } =
    useGameStore();
  const [tab, setTab] = useState<Tab>('town');
  const level1to4 = snapshot !== null && snapshot.level < 5;
  // while the first tips are on, the menu opens where the next one is done
  useEffect(() => {
    if (buildMenuOpen && snapshot && level1to4 && !readClosed()) setTab(tipTab(snapshot) ?? 'town');
    // only on opening: choosing a tab afterwards must stick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildMenuOpen]);
  if (!buildMenuOpen || !snapshot) return null;

  const { currency, level, population, world, materials } = snapshot;

  const cards = Object.keys(STARTER_BUILDINGS)
    // shop decorations are listed once bought
    .filter((id) => !id.startsWith('shop_') || snapshot.owned.includes(id))
    // a landmark appears once its project is finished
    .filter((id) => !landmarkLocked(snapshot, id) && !prestigeLocked(snapshot, id) && !perkLocked(snapshot, id))
    // track starts at the station's platform
    .filter((id) => id !== 'rail' || stationsOf(world).length > 0)
    .map((id) => buildingFor(id, ownedBuildings(snapshot))!)
    .filter((def) => TAB_OF[def.category] === tab)
    // what is more than a few levels off is not worth showing yet
    .filter((def) => def.unlockLevel <= level + 3)
    // a one-off building that already stands is not offered again
    .filter((def) => !(def.maxCount === 1 && ownedBuildings(snapshot).some((b) => b.definitionId === def.id)));

  return (
    <Panel
      testId="build-menu"
      title={t(locale, 'build.title')}
      art={buildArt}
      onClose={toggleBuildMenu}
      tabs={
        <div className="kk-tabs" role="tablist">
          {TABS.map((id) => (
            <button key={id} type="button" role="tab" data-testid={`tab-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>
              <img src={TAB_ART[id]} alt="" width={28} height={28} />
              {t(locale, `tab.${id}`)}
            </button>
          ))}
        </div>
      }
    >
      <div className="kk-grid">
          {cards.map((def) => {
            const unlocked = level >= def.unlockLevel;
            const peopleNeeded = def.requiresPopulation ?? 0;
            const full =
              def.maxCount !== undefined &&
              world.buildings.filter((b) => b.definitionId === def.id).length >= def.maxCount;
            const noRoom =
              def.category === 'residential' &&
              population + ECONOMY.house.population > populationCap(world.buildings);
            const cost = buildCost(def, ownedBuildings(snapshot));
            const plan = buildPlan(world.buildings, def, snapshot.lastSimAt, extraBuilders(snapshot));
            const owed = Object.entries(plan.materials);
            const wait = plan.readyAt - snapshot.lastSimAt;
            const rankLocked = def.minRank !== undefined && !hasRank(population, def.minRank);
            const stocked = owed.every(([id, amount]) => (materials[id] ?? 0) >= amount);
            const can = unlocked && !rankLocked && currency >= cost && stocked && population >= peopleNeeded && !full && !noRoom;
            const roomFrom = noRoom ? nextCapBuilding(world.buildings, level) : undefined;
            const capBonus = (ECONOMY.community as Record<string, { capBonus: number }>)[def.id]?.capBonus;
            const art = SPRITE_MANIFEST[def.assetKey];
            return (
              <button
                key={def.id}
                type="button"
                className="kk-tile"
                data-testid={`build-card-${def.id}`}
                disabled={!can}
                onClick={() => startPlacing(def.id)}
              >
                <span className="kk-art">
                  {art && <img className="art" src={art.url} alt="" />}
                  {(!unlocked || rankLocked) && (
                    <span className="kk-lock">
                      <Icon name="lock" size={20} /> {unlocked ? t(locale, `rank.${def.minRank}`) : `Lv ${def.unlockLevel}`}
                    </span>
                  )}
                </span>
                <strong>{t(locale, def.nameKey)}</strong>
                <span className={`kk-tag${currency < cost ? ' short' : ''}`}>
                  {cost > 0 ? (
                    <>
                      <Icon name="coin" /> {cost}
                    </>
                  ) : (
                    t(locale, 'build.free')
                  )}
                </span>
                {owed.length > 0 && (
                  <span className="kk-slots">
                    {owed.map(([id, amount]) => (
                      <Slot key={id} id={id} name={goodName(locale, id)} have={materials[id] ?? 0} need={amount} small />
                    ))}
                  </span>
                )}
                {wait > 0 && (
                  <span className="kk-time">
                    <Icon name="timer" size={16} /> {formatTime(wait)}
                  </span>
                )}
                {unlocked && population < peopleNeeded && (
                  <span className="kk-tag short">
                    <Icon name="population" size={20} /> {population}/{peopleNeeded}
                  </span>
                )}
                {unlocked && full && <span className="kk-need">{t(locale, 'error.MAX_COUNT_REACHED')}</span>}
                {noRoom && (
                  <span className="kk-tag short" title={t(locale, 'error.POPULATION_LIMIT')}>
                    <Icon name="population" size={20} />
                    {roomFrom ? ` ↑ ${t(locale, `building.${roomFrom}`)}` : ` ${population}/${populationCap(world.buildings)}`}
                  </span>
                )}
                {capBonus && (
                  <span className="kk-tag good" title={t(locale, 'build.cap_bonus')}>
                    <Icon name="population" size={20} /> +{capBonus}
                  </span>
                )}
              </button>
            );
          })}
      </div>
    </Panel>
  );
}

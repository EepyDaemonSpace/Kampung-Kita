import { offerPay } from '@/domain/season/fieldRules';
import { Stars } from '@/ui/Stars';
import React from 'react';
import houseArt from '@/assets/gen/bldg_house_lvl1.webp';
import hallArt from '@/assets/gen/bldg_civic_hall.webp';
import boatArt from '@/assets/gen/icon_lele.webp';
import checkArt from '@/assets/gen/hud_check.webp';
import starArt from '@/assets/gen/hud_star.webp';
import kepengArt from '@/assets/gen/hud_kepeng.webp';
import lockArt from '@/assets/gen/hud_lock.webp';
import { PORTRAITS } from '@/data/assets/itemIcons';
import { unlockNameKey } from '@/data/localization/unlockNames';
import { claimableDistricts } from '@/domain/world/districts';
import { roadAhead } from '@/domain/progression/road';
import { LevelRoad } from '@/ui/panels/LevelRoad';
import flagArt from '@/assets/gen/deco_bendera.webp';
import { BoostSection } from '@/ui/panels/BoostSection';
import { DistrictsSection } from '@/ui/panels/DistrictsSection';
import { LeagueSection } from '@/ui/panels/LeagueSection';
import { NeedsCard } from '@/ui/panels/NeedsCard';
import { MissionsSection } from '@/ui/panels/MissionsSection';
import kereta from '@/assets/gen/veh_kereta.webp';
import { ECONOMY } from '@/data/balance/economy';
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import guideArt from '@/assets/gen/hud_guide.webp';
import { EarlyNote, Glyph, goodName, Slot } from '@/ui/game';
import { earlyLeft } from '@/domain/kereta/kereta';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { t } from '@/data/localization/strings';
import { getItemCount, specialNeeded } from '@/domain/inventory/inventory';
import { nextRank, rankOf } from '@/domain/town/rank';
import { populationCap } from '@/domain/town/town';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { CelebrationSection } from '@/ui/panels/CelebrationSection';
import { RegionSection } from '@/ui/panels/RegionSection';
import { activeEvent } from '@/domain/events/events';
import { ShopSection } from '@/ui/panels/ShopSection';
import { TopUpSection } from '@/ui/panels/TopUpSection';
import { NeighboursSection } from '@/ui/panels/NeighboursSection';
import { ProjectsSection } from '@/ui/panels/ProjectsSection';
import { Icon, Panel } from '@/ui/theme';
import type { GameCommand } from '@/application/controllers/gameController';

const TOWN_TABS = ['village', 'neighbours', 'projects', 'trade', 'region', 'tasks', 'league', 'shop'] as const;
type TownTab = (typeof TOWN_TABS)[number];

/** A card per part of the town: its picture, and the level it opens at (GDD v4 §8). */
const CARDS: Record<TownTab, { art: string; level: number }> = {
  village: { art: houseArt, level: 1 },
  neighbours: { art: PORTRAITS.bu_sari, level: ECONOMY.introducedAtLevel.trust },
  projects: { art: hallArt, level: ECONOMY.introducedAtLevel.projects },
  trade: { art: kereta, level: ECONOMY.features.kereta.level },
  region: { art: boatArt, level: ECONOMY.features.truk.level },
  tasks: { art: checkArt, level: ECONOMY.login.level },
  league: { art: flagArt, level: ECONOMY.league.level },
  // the first Kepeng arrives with level 2: before that the shop only shows what cannot be bought yet
  shop: { art: kepengArt, level: ECONOMY.store.shopLevel },
};

/** The train, the market and today's tasks (GDD v3 §4.6, §4.9, §4.10). */
export function TownPanel(): React.ReactElement | null {
  const { snapshot, townOpen, locale, dispatch, toggleTown, setLastError, needsView, toggleNeedsView } = useGameStore();
  const { townSection, openTown } = useGameStore();
  // 'road' and 'topup' are pages without a card among the hub's
  const tab = townSection as TownTab | 'road' | 'topup' | null;
  if (!townOpen || !snapshot || !dispatch) return null;

  const run = (cmd: GameCommand) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
  };
  const locked = (feature: 'kereta' | 'pasar') => (
    <div className="kk-card">
      <span>
        <Icon name="lock" size={14} /> {t(locale, `feature.${feature}`)}
      </span>
      <span>Lv {ECONOMY.features[feature].level}</span>
    </div>
  );

  const { train, market } = snapshot;
  const upcoming = nextRank(snapshot.population);
  const trainHue = (ECONOMY.store.items as Record<string, { hue?: number }>)[snapshot.worn.train ?? '']?.hue;
  const away = train?.returnsAt != null ? train.returnsAt - snapshot.lastSimAt : null;
  // a dot on a tab says something there can be done now
  const ready: Partial<Record<TownTab, boolean>> = {
    region:
      (snapshot.truck?.returnsAt != null && snapshot.truck.returnsAt <= snapshot.lastSimAt) ||
      (snapshot.voyage !== null && snapshot.voyage.returnsAt <= snapshot.lastSimAt),
    tasks: snapshot.level >= ECONOMY.events.level && activeEvent(snapshot.lastSimAt) !== null,
    neighbours: snapshot.contracts.some((c) => getItemCount(snapshot.inventory, c.itemId) > 0),
    trade:
      (away !== null && away <= 0) ||
      (away === null && Boolean(train?.wagons.some((w) => !w.loaded && getItemCount(snapshot.inventory, w.itemId) >= w.quantity))),
  };

  return (
    <Panel
      testId="town-panel"
      title={tab === null ? t(locale, 'hud.village') : t(locale, tab === 'road' ? 'road.title' : tab === 'topup' ? 'shop.topup' : `town.tab.${tab}`)}
      art={tab === 'topup' ? kepengArt : tab && tab !== 'road' ? CARDS[tab].art : guideArt}
      onClose={toggleTown}
      tabs={
        tab !== null ? (
          <div className="kk-tabs">
            <button type="button" data-testid="town-back" onClick={() => openTown(null)}>
              ‹ {t(locale, 'hub.back')}
            </button>
          </div>
        ) : undefined
      }
    >
      {tab === null && (
        <div className="kk-hub">
          <button type="button" className="wide" data-testid="town-tab-road" onClick={() => openTown('road')}>
            <strong>
              {t(locale, 'road.title')} · Lv {snapshot.level}
              {claimableDistricts(snapshot) > 0 && <span className="kk-badge">!</span>}
            </strong>
            <span className="kk-road">
              {roadAhead(snapshot.level)
                .slice(0, 3)
                .map((stop) => {
                  const id = stop.unlocks[0];
                  return (
                    <span key={stop.level} title={t(locale, unlockNameKey(id))}>
                      <img src={ITEM_ICONS[id] ?? SPRITE_MANIFEST[STARTER_BUILDINGS[id]?.assetKey ?? '']?.url ?? starArt} alt={t(locale, unlockNameKey(id))} />
                      <b>Lv {stop.level}</b>
                    </span>
                  );
                })}
            </span>
          </button>
          {/* a card appears a few levels before it opens, so the hub starts small */}
          {TOWN_TABS.filter((id) => CARDS[id].level <= snapshot.level + 3).map((id) => {
            const locked = snapshot.level < CARDS[id].level;
            return (
              <button key={id} type="button" data-testid={`town-tab-${id}`} className={locked ? 'locked' : undefined} onClick={() => openTown(id)}>
                <img src={locked ? lockArt : CARDS[id].art} alt="" />
                {t(locale, `town.tab.${id}`)}
                {locked && <span>Lv {CARDS[id].level}</span>}
                {ready[id] && <span aria-label={t(locale, 'town.ready')}> ●</span>}
              </button>
            );
          })}
        </div>
      )}
      {tab === 'road' && (
        <>
          <DistrictsSection />
          <LevelRoad level={snapshot.level} />
        </>
      )}
      {tab === 'village' && <NeedsCard />}
      {tab === 'village' && (
      <div className="kk-card column" data-testid="town-rank">
        <div className="kk-bottom">
          <strong>{t(locale, `rank.${rankOf(snapshot.population)}`)}</strong>
          <span className="kk-tag" data-testid="era" title={t(locale, 'era.label')}>
            {t(locale, `era.${(['candi', 'stasiun', 'alun_alun', 'gapura'] as const).find((id) => snapshot.projects[id]?.done) ?? 'dusun'}`)}
          </span>
        </div>
        {upcoming && (
          <div className="kk-who" title={`${t(locale, 'rank.next')}: ${t(locale, `rank.${upcoming.rank}`)}`}>
            <span>➜ {t(locale, `rank.${upcoming.rank}`)}</span>
            <span className="kk-meter2 kk-grow">
              <i style={{ width: `${Math.min(100, (snapshot.population / upcoming.residents) * 100)}%` }} />
              <b>
                {snapshot.population}/{upcoming.residents}
              </b>
            </span>
          </div>
        )}
        <div className="kk-bottom">
          <span className="kk-tag" data-testid="hud-population" title={t(locale, 'hud.population')}>
            <Icon name="population" size={24} /> {snapshot.population}/{populationCap(snapshot.world.buildings)}
          </span>
          <span className="kk-tag" data-testid="hud-buildings" title={t(locale, 'hud.buildings')}>
            <Icon name="buildings" size={24} /> {snapshot.world.buildings.length}
          </span>
          <span className="kk-tag" data-testid="hud-jamu" title={t(locale, 'hud.jamu')}>
            <Icon name="jamu" size={24} /> {snapshot.jamu}
          </span>
        </div>
        <button type="button" className="kk-btn" data-testid="btn-needs-view" aria-pressed={needsView} onClick={toggleNeedsView}>
          {t(locale, 'needs.view')}: {t(locale, needsView ? 'settings.on' : 'settings.off')}
        </button>
      </div>
      )}

      {tab === 'shop' && (
        <>
          <BoostSection />
          <ShopSection />
        </>
      )}
      {tab === 'topup' && <TopUpSection />}
      {tab === 'league' && <LeagueSection />}
      {tab === 'region' && <RegionSection />}
      {tab === 'neighbours' && <NeighboursSection />}
      {tab === 'projects' &&
        (snapshot.level >= ECONOMY.introducedAtLevel.projects ? (
          <ProjectsSection />
        ) : (
          <div className="kk-card">
            <span>
              <Icon name="lock" size={14} /> {t(locale, 'projects.title')}
            </span>
            <span>Lv {ECONOMY.introducedAtLevel.projects}</span>
          </div>
        ))}

      {tab === 'trade' && (
        <>
      {!train ? (
        locked('kereta')
      ) : (
        <>
          <h3 className="kk-section">{t(locale, 'feature.kereta')}</h3>
          <img className="kk-vehicle" src={kereta} alt="" style={trainHue ? { filter: `hue-rotate(${trainHue}deg)` } : undefined} />
          {away !== null && (
            <div className="kk-card" data-testid="train-status">
              {away > 0 ? (
                <>
                  <span>
                    <Icon name="timer" size={14} /> {formatTime(away)}
                  </span>
                  {snapshot.jamu > 0 && (
                    <button
                      type="button"
                      data-testid="btn-jamu-train"
                      onClick={() => run({ type: 'USE_JAMU', target: { kind: 'train' } })}
                      className="kk-btn gold"
                    >
                      {t(locale, 'action.use_jamu')}
                    </button>
                  )}
                </>
              ) : (
                <button type="button" data-testid="btn-unload" onClick={() => run({ type: 'UNLOAD_TRAIN' })} className="kk-btn leaf">
                  {t(locale, 'action.unload')}
                </button>
              )}
            </div>
          )}
          {away === null && <EarlyNote ms={earlyLeft(train.openedAt, snapshot.lastSimAt, ECONOMY.early.trainMinutes)} />}
          {away === null && (
            <div className="kk-items">
              {train.wagons.map((wagon, index) => {
                const have = getItemCount(snapshot.inventory, wagon.itemId);
                return (
                  <div key={index} className="kk-card kk-item">
                    <Slot
                      id={wagon.itemId}
                      name={goodName(locale, wagon.itemId)}
                      have={wagon.loaded ? wagon.quantity : have}
                      need={wagon.quantity}
                      special={!wagon.loaded && have >= wagon.quantity ? specialNeeded(snapshot.inventory, wagon.itemId, wagon.quantity) : 0}
                    />
                    {wagon.loaded ? (
                      <Icon name="check" size={32} />
                    ) : (
                      <>
                        <button
                          type="button"
                          data-testid={`btn-load-wagon-${index}`}
                          disabled={have < wagon.quantity}
                          onClick={() => run({ type: 'LOAD_WAGON', index, timestampMs: Date.now() })}
                          className="kk-btn leaf"
                        >
                          {t(locale, 'action.load')}
                        </button>
                        {!train.swapped && (
                          <button type="button" data-testid={`btn-swap-wagon-${index}`} aria-label={t(locale, 'action.swap')} title={t(locale, 'action.swap')} onClick={() => run({ type: 'SWAP_WAGON', index })} className="kk-btn">
                            <Glyph name="swap" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {market.offers.length === 0 ? (
        locked('pasar')
      ) : (
        <>
          <h3 className="kk-section">{t(locale, 'feature.pasar')}</h3>
          <div className="kk-items">
            {market.offers.map((offer, index) => (
              <div key={index} className="kk-card kk-item" data-testid={`market-offer-${index}`}>
                <span className={`kk-tag${offer.kind === 'buy' ? '' : ' good'}`}>{t(locale, offer.kind === 'buy' ? 'market.buy' : 'market.sell')}</span>
                <Slot id={offer.itemId} name={goodName(locale, offer.itemId)} qty={offer.quantity} />
                <button type="button" data-testid={`btn-take-${index}`} disabled={offer.taken} onClick={() => run({ type: 'TAKE_OFFER', index })} className="kk-btn gold">
                  {offer.taken ? (
                    <Icon name="check" />
                  ) : (
                    <>
                      {offer.kind === 'buy' ? '−' : '+'}
                      {offer.kind === 'buy' ? offer.price : offerPay(snapshot, offer)} <Icon name="coin" size={20} />
                      {offer.kind === 'sell' && getItemCount(snapshot.inventory, offer.itemId) >= offer.quantity && (
                        <Stars n={specialNeeded(snapshot.inventory, offer.itemId, offer.quantity)} locale={locale} />
                      )}
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
        </>
      )}

        </>
      )}

      {tab === 'tasks' && (
        <>
          <MissionsSection />
          <CelebrationSection />
        </>
      )}
    </Panel>
  );
}

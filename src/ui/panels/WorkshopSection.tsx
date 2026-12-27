import { slotsOf, timeFactor } from '@/domain/production/mastery';
import { MasteryCard } from '@/ui/panels/MasteryCard';
import { Stars } from '@/ui/Stars';
import React from 'react';
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import { goodName, Slot, TimeChip } from '@/ui/game';
import { ECONOMY, slotCost, sourceOf } from '@/data/balance/economy';
import type { RecipeDefinition } from '@/data/recipes/starterRecipes';
import { t, type Locale } from '@/data/localization/strings';
import { getItemCount, specialNeeded, type InventoryState } from '@/domain/inventory/inventory';
import type { FactoryState } from '@/domain/production/production';
import type { GameCommand } from '@/application/controllers/gameController';
import { connectedToWarung } from '@/domain/world/roads';
import { formatTime } from '@/shared/formatTime';
import { useGameStore } from '@/ui/stores/useGameStore';
import { helperSlots } from '@/domain/trust/trust';
import { Icon } from '@/ui/theme';

interface Props {
  factory: FactoryState;
  recipes: RecipeDefinition[];
  inventory: InventoryState;
  level: number;
  now: number;
  locale: Locale;
  run: (cmd: GameCommand) => void;
}

/** Queue slots, recipes and collection for one workshop (GDD v3 §4.3). */
export function WorkshopSection({ factory, recipes, inventory, level, now, locale, run }: Props): React.ReactElement {
  const buildingInstanceId = factory.buildingInstanceId;
  const snapshot = useGameStore((s) => s.snapshot);
  const world = snapshot?.world;
  const slots = snapshot ? slotsOf(snapshot, factory) : factory.slots;
  const speed = snapshot ? timeFactor(snapshot, factory.buildingTypeId) : 1;
  const workshop = world?.buildings.find((b) => b.instanceId === buildingInstanceId);
  const helpers = useGameStore((s) => (s.snapshot ? helperSlots(s.snapshot) : 0));
  const used = useGameStore((s) => s.snapshot?.helped.length ?? 0);
  const helped = useGameStore((s) => s.snapshot?.helped.includes(buildingInstanceId) ?? false);
  const joined = Boolean(world && workshop && connectedToWarung(world, workshop));
  const again = recipes.find((recipe) => recipe.id === factory.lastRecipeId && level >= recipe.unlockLevel);

  return (
    <>
      <div className="kk-queue">
        {Array.from({ length: slots }, (_, index) => {
          const job = factory.jobs[index];
          const done = job && job.readyAt <= now;
          const waiting = job && index > 0 && factory.jobs[index - 1].readyAt > now;
          const pct = job ? Math.min(100, Math.max(0, ((now - job.startedAt) / Math.max(1, job.readyAt - job.startedAt)) * 100)) : 0;
          const name = job ? goodName(locale, job.recipeId) : t(locale, 'workshop.empty_slot');
          return (
            <div key={index} className={`kk-pot${done ? ' done' : ''}`} data-testid={`slot-${index}`} title={name}>
              <span className="ring" style={{ '--pct': `${done ? 100 : waiting ? 0 : pct}%` } as React.CSSProperties}>
                {job ? <img src={ITEM_ICONS[job.recipeId]} alt={name} /> : <b aria-label={name}>+</b>}
                {done && <i className="tick" aria-label={t(locale, 'workshop.ready')}>✓</i>}
              </span>
              {job && !done && !waiting && <b className="left">{formatTime(job.readyAt - now)}</b>}
              {waiting && (
                <button type="button" className="kk-btn icon" aria-label={`${t(locale, 'workshop.cancel')} ${name}`} title={t(locale, 'workshop.cancel')} onClick={() => run({ type: 'CANCEL_JOB', buildingInstanceId, index })}>
                  ✕
                </button>
              )}
            </div>
          );
        })}
      </div>

      {factory.jobs.some((j) => j.readyAt <= now) && (
        <button type="button" className="kk-btn gold wide" data-testid="btn-collect-production" onClick={() => run({ type: 'COLLECT_PRODUCTION', buildingInstanceId })}>
          {t(locale, 'action.collect')}
        </button>
      )}

      {(helpers > 0 || joined) && (
        <div className="kk-bottom">
          {helpers > 0 && (
            <button
              type="button"
              className={`kk-btn${helped ? ' leaf' : ''}`}
              data-testid="btn-helper"
              aria-pressed={helped}
              disabled={!helped && used >= helpers}
              onClick={() => run({ type: 'SET_HELPER', buildingInstanceId })}
            >
              <Icon name="population" size={24} /> {t(locale, 'helper.label')} {used}/{helpers}
            </button>
          )}
          {joined && (
            <span className="kk-tag good" data-testid="road-bonus">
              <Icon name="check" size={18} /> {t(locale, 'workshop.road_bonus')}
            </span>
          )}
        </div>
      )}

      {again && factory.jobs.length < slots && (
        <button type="button" className="kk-btn leaf wide" data-testid="btn-repeat" onClick={() => run({ type: 'START_PRODUCTION', buildingInstanceId, recipeId: again.id, timestampMs: Date.now() })}>
          ↻ <img src={ITEM_ICONS[again.id]} alt="" width={28} height={28} /> {t(locale, again.nameKey)}
        </button>
      )}

      {recipes
        .filter((recipe) => level >= recipe.unlockLevel)
        .map((recipe) => {
          const full = factory.jobs.length >= slots;
          const short =
            recipe.inputs.some((i) => getItemCount(inventory, i.itemId) < i.quantity) ||
            Object.entries(recipe.materialInputs).some(([id, need]) => (snapshot?.materials[id] ?? 0) < need);
          return (
            <div key={recipe.id} className="kk-card column">
              <div className="kk-title">
                <strong>{t(locale, recipe.nameKey)}</strong>
                <TimeChip ms={recipe.durationMs * speed * (joined ? 1 - ECONOMY.roads.speed : 1)} />
              </div>
              <span className="kk-slots">
                {recipe.inputs.map((i) => {
                  const have = getItemCount(inventory, i.itemId);
                  return (
                    <Slot
                      key={i.itemId}
                      id={i.itemId}
                      name={goodName(locale, i.itemId)}
                      have={have}
                      need={i.quantity}
                      special={have >= i.quantity ? specialNeeded(inventory, i.itemId, i.quantity) : 0}
                      note={have < i.quantity ? <span data-testid={`source-${i.itemId}`}>{t(locale, `building.${sourceOf(i.itemId)}`)}</span> : undefined}
                      small
                    />
                  );
                })}
                {Object.entries(recipe.materialInputs).map(([id, need]) => (
                  <Slot key={id} id={id} name={goodName(locale, id)} have={snapshot?.materials[id] ?? 0} need={need} small />
                ))}
                <span className="kk-arrow" aria-hidden="true">➜</span>
                <Slot id={recipe.outputs[0].itemId} name={goodName(locale, recipe.outputs[0].itemId)} qty={recipe.outputs[0].quantity > 1 ? recipe.outputs[0].quantity : undefined} />
              </span>
              <button
                type="button"
                className="kk-btn leaf wide"
                data-testid={`btn-start-${recipe.id}`}
                aria-label={`${t(locale, 'action.make')} ${t(locale, recipe.nameKey)}`}
                disabled={full || short}
                onClick={() => run({ type: 'START_PRODUCTION', buildingInstanceId, recipeId: recipe.id, timestampMs: Date.now() })}
              >
                <Icon name="build" size={26} /> {t(locale, 'action.make')}
              </button>
              {(full || short) && <span className="kk-need">{t(locale, full ? 'error.QUEUE_FULL' : 'error.INSUFFICIENT_INPUTS')}</span>}
            </div>
          );
        })}

      {/* below the recipes: what you came to do is never pushed out of sight */}
      <MasteryCard type={factory.buildingTypeId} run={run} />

      {snapshot && snapshot.slotsBought < ECONOMY.conveniences.slotMax && factory.slots >= ECONOMY.queue.maxSlots && (
        <button type="button" className="kk-btn" data-testid="btn-kepeng-slot" disabled={snapshot.kepeng < ECONOMY.conveniences.slotPrice} onClick={() => run({ type: 'BUY_KEPENG_SLOT', buildingInstanceId })}>
          {t(locale, 'workshop.buy_slot')} · {ECONOMY.conveniences.slotPrice} {t(locale, 'shop.kepeng')}
        </button>
      )}
      {factory.slots < ECONOMY.queue.maxSlots && (
        <button type="button" className="kk-btn" data-testid="btn-buy-slot" onClick={() => run({ type: 'BUY_SLOT', buildingInstanceId })}>
          {t(locale, 'workshop.buy_slot')} <Icon name="coin" /> {slotCost(factory.slots)}
        </button>
      )}
    </>
  );
}

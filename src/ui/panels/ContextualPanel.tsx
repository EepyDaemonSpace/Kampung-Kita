import { isRail, isRoad, isSurface } from '@/domain/world/surfaces';
import React, { useState } from 'react';
import { ITEM_ICONS } from '@/data/assets/itemIcons';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { Glyph, goodName, Meter, Slot } from '@/ui/game';
import { cropCycleFactor, cycleOn, isNight } from '@/domain/daylight/cycle';
import { fieldCount, tendedFields } from '@/domain/farming/care';
import { cropTimeFactor } from '@/domain/store/boosters';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { ECONOMY, sourceOf } from '@/data/balance/economy';
import { STARTER_CROPS } from '@/data/crops/starterCrops';
import { STARTER_RECIPES } from '@/data/recipes/starterRecipes';
import { t } from '@/data/localization/strings';
import { getItemCount } from '@/domain/inventory/inventory';
import { planting, soilMatters, startSoil } from '@/domain/season/fieldRules';
import { isBuilt } from '@/domain/town/construction';
import { crew, staffed } from '@/domain/town/workers';
import { CrewSection } from '@/ui/panels/CrewSection';
import { HouseSection } from '@/ui/panels/HouseSection';
import { STARTER_LIVESTOCK } from '@/domain/livestock/livestock';
import { formatTime } from '@/shared/formatTime';
import { cropWeatherFactor } from '@/domain/weather/weather';
import { FunctionCard } from '@/ui/panels/FunctionCard';
import { HutSection } from '@/ui/panels/HutSection';
import { WorkshopSection } from '@/ui/panels/WorkshopSection';
import { useGameStore } from '@/ui/stores/useGameStore';
import { Icon, Panel } from '@/ui/theme';

export function ContextualPanel(): React.ReactElement | null {
  const { snapshot, selectedBuildingInstanceId, selectedTile, locale, dispatch, setSelectedTile, setLastError, setLastCrop, startMoving, useCompost, toggleCompost, lastCropId, placingBuildingId } =
    useGameStore();
  /** Removing takes a second tap on the same building. */
  const [armed, setArmed] = useState<string | null>(null);
  /** With this on, the crop picked next is also drawn over other fields by dragging. */
  const [byDrag, setByDrag] = useState(false);

  if (!snapshot || !dispatch) return null;
  const run = (cmd: Parameters<typeof dispatch>[0]) => {
    const res = dispatch(cmd);
    setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
    return res.ok;
  };
  // a road or a river is ground rather than a building, so it gets its own small sheet
  const laid = selectedTile ? snapshot.world.terrain[selectedTile.y]?.[selectedTile.x] : undefined;
  if (!selectedBuildingInstanceId && selectedTile && (laid === 'river' || isRail(laid) || isRoad(laid))) {
    return (
      <Panel testId="road-panel" title={t(locale, `building.${laid === 'rail_bridge' ? 'rail' : laid}`)} onClose={() => setSelectedTile(null, null)}>
        <button
          type="button"
          className="kk-btn brick wide"
          data-testid="btn-remove-road"
          onClick={() => {
            const res = dispatch({ type: 'REMOVE_ROAD', x: selectedTile.x, y: selectedTile.y });
            setLastError(res.ok ? null : (res.error ?? 'UNKNOWN'));
            if (res.ok) setSelectedTile(null, null);
          }}
        >
          {t(locale, isRail(laid) ? 'rail.remove' : 'road.remove')} <Icon name="coin" /> +{Math.floor(ECONOMY.buildings[isRail(laid) ? 'rail' : laid && isSurface(laid) ? laid : 'road'].cost * 0.5)}
        </button>
      </Panel>
    );
  }
  // fertile ground looks like farm land, so it answers a tap like it
  if (
    !selectedBuildingInstanceId &&
    !placingBuildingId &&
    selectedTile &&
    snapshot.world.terrain[selectedTile.y]?.[selectedTile.x] === 'fertile' &&
    snapshot.world.unlockedCells[selectedTile.y]?.[selectedTile.x]
  ) {
    return (
      <Panel testId="soil-panel" title={t(locale, 'soil.fertile.title')} art={ITEM_ICONS.padi} compact onClose={() => setSelectedTile(null, null)}>
        <span>{t(locale, 'soil.fertile.hint')}</span>
        <div className="kk-bottom">
          <button
            type="button"
            className="kk-btn leaf"
            data-testid="btn-build-field-here"
            onClick={() => {
              const at = { x: selectedTile.x, y: selectedTile.y };
              if (run({ type: 'PLACE_BUILDING', definitionId: 'sawah', originX: at.x, originY: at.y, timestampMs: Date.now() })) {
                const built = useGameStore.getState().snapshot?.world.buildings.find((b) => b.originX === at.x && b.originY === at.y);
                setSelectedTile(at, built?.instanceId ?? null);
              }
            }}
          >
            <Icon name="build" size={26} /> {t(locale, 'soil.fertile.build')}
          </button>
        </div>
        {/* works before Arrange opens: below that level it picks soil and nothing else */}
        <button
          type="button"
          className="kk-btn"
          data-testid="btn-soil-many"
          onClick={() => {
            const ui = useGameStore.getState();
            const key = `${selectedTile.x},${selectedTile.y}`;
            setSelectedTile(null, null);
            ui.enterBuild();
            ui.setBuildGroup([]);
            ui.toggleSoil([key]);
          }}
        >
          {t(locale, 'build.many')}
        </button>
        {/* clearing cannot be undone: the first tap asks */}
        <button
          type="button"
          className={`kk-btn brick${armed === 'soil' ? ' armed' : ''}`}
          data-testid="btn-clear-soil"
          onClick={() => {
            if (armed !== 'soil') return setArmed('soil');
            setArmed(null);
            if (run({ type: 'CLEAR_SOIL', cells: [{ x: selectedTile.x, y: selectedTile.y }] })) setSelectedTile(null, null);
          }}
        >
          <Glyph name="trash" /> {t(locale, armed === 'soil' ? 'action.remove_sure' : 'soil.fertile.clear')}
        </button>
      </Panel>
    );
  }
  if (!selectedBuildingInstanceId) return null;
  const building = snapshot.world.buildings.find((b) => b.instanceId === selectedBuildingInstanceId);
  if (!building) return null;

  const def = STARTER_BUILDINGS[building.definitionId];
  const plot = snapshot.cropPlots.find((p) => p.buildingInstanceId === building.instanceId);
  const herd = snapshot.livestock.find((l) => l.buildingInstanceId === building.instanceId);
  const factory = snapshot.factories.find((f) => f.buildingInstanceId === building.instanceId);
  const animal = herd ? STARTER_LIVESTOCK[herd.definitionId] : undefined;
  const built = isBuilt(building, snapshot.lastSimAt);
  const short = crew(building) > 0 && !staffed(snapshot).has(building.instanceId);

  const fieldsWith = (wanted: 'EMPTY' | 'READY') =>
    snapshot.cropPlots.filter((p) => p.status === wanted).map((p) => p.buildingInstanceId);
  const emptyFields = fieldsWith('EMPTY');
  const readyFields = fieldsWith('READY');
  // "Plant all" repeats what was planted last, never a dearer crop than the player chose
  const lastCrop = STARTER_CROPS[lastCropId ?? plot?.lastCrop ?? 'padi'];
  const repeatCount = lastCrop
    ? Math.min(emptyFields.length, lastCrop.plantingCost ? Math.floor(snapshot.currency / lastCrop.plantingCost) : emptyFields.length)
    : 0;

  /** A jamu button for this building's running timer, when the player holds one. */
  const jamu = (kind: 'field' | 'workshop' | 'herd', running: boolean) =>
    running && snapshot.jamu > 0 ? (
      <button
        type="button"
        className="kk-btn gold"
        data-testid={`btn-jamu-${kind}`}
        onClick={() => run({ type: 'USE_JAMU', target: { kind, buildingInstanceId: building.instanceId } })}
      >
        <Icon name="timer" /> {t(locale, 'action.use_jamu')} ({snapshot.jamu})
      </button>
    ) : null;

  const grown =
    plot?.status === 'GROWING' && plot.plantedAt && plot.readyAt
      ? Math.min(100, ((snapshot.lastSimAt - plot.plantedAt) / Math.max(1, plot.readyAt - plot.plantedAt)) * 100)
      : null;

  // what is planted: its picture takes the sheet's medallion and its name sits by the state
  const planted = plot && plot.status !== 'EMPTY' ? (plot.cropId ?? plot.lastCrop) : undefined;
  const plantedArt = planted ? ITEM_ICONS[planted] : undefined;

  return (
    <Panel
      testId="contextual-panel"
      compact={Boolean(plot)}
      title={def ? t(locale, def.nameKey) : building.definitionId}
      art={plantedArt || SPRITE_MANIFEST[def?.assetKey ?? '']?.url}
      onClose={() => setSelectedTile(null, null)}
    >
      {!built && (
        <div className="kk-card column" data-testid="site-status">
          <strong>
            {t(locale, 'site.building')} <Icon name="timer" size={16} /> {formatTime(building.readyAt - snapshot.lastSimAt)}
          </strong>
          {snapshot.jamu > 0 && (
            <button type="button" className="kk-btn gold" data-testid="btn-jamu-site" onClick={() => run({ type: 'USE_JAMU', target: { kind: 'building', buildingInstanceId: building.instanceId } })}>
              <Icon name="timer" /> {t(locale, 'action.use_jamu')} ({snapshot.jamu})
            </button>
          )}
        </div>
      )}
      {/* a building with no sheet of its own says what it is for */}
      {built && <FunctionCard building={building} />}
      {built && building.definitionId === 'rumah' && <HouseSection house={building} />}
      {built && building.definitionId === 'rumah_penebang' && <HutSection building={building} run={run} />}

      {built && plot && (
        <>
          <div className="kk-card column" data-testid="field-status">
            <div className="kk-bottom">
              {planted && (
                <span className="kk-tag good" data-testid="field-crop">
                  {plantedArt && <img src={plantedArt} alt="" />} {goodName(locale, planted)}
                </span>
              )}
              <strong>{t(locale, `field.${plot.status}`)}</strong>
              {plot.status === 'GROWING' && plot.readyAt && (
                <span className="kk-time">
                  <Icon name="timer" size={16} /> {formatTime(plot.readyAt - snapshot.lastSimAt)}
                </span>
              )}
              {plot.status !== 'EMPTY' && plot.units !== undefined && (
                <span className="kk-tag" data-testid="field-units">×{plot.units}</span>
              )}
              {cycleOn(snapshot) && plot.status === 'EMPTY' && (
                <span className="kk-tag" title={t(locale, isNight(snapshot.lastSimAt) ? 'clock.night.crops' : 'clock.day.crops')}>
                  <Icon name={isNight(snapshot.lastSimAt) ? 'moon' : 'sun'} size={20} /> {isNight(snapshot.lastSimAt) ? '−' : '+'}
                  {Math.round(Math.abs(1 - cropCycleFactor(snapshot)) * 100)}%
                </span>
              )}
              {fieldCount(snapshot) > tendedFields(snapshot) && (
                <span className="kk-tag short" data-testid="field-care" title={t(locale, 'care.hint')}>
                  XP {tendedFields(snapshot)}/{fieldCount(snapshot)}
                </span>
              )}
              {soilMatters(snapshot) && (
                <span className="kk-tag" data-testid="field-soil" title={t(locale, 'soil.label')}>
                  {t(locale, 'soil.label')} {startSoil(snapshot, plot, building)}/{ECONOMY.soil.max}
                </span>
              )}
            </div>
            {grown !== null && <Meter value={grown} max={100}>{Math.floor(grown)}%</Meter>}
          </div>
          {plot.status === 'EMPTY' && soilMatters(snapshot) && snapshot.compost > 0 && (
            <button type="button" className="kk-btn" data-testid="btn-compost" aria-pressed={useCompost} onClick={toggleCompost}>
              {t(locale, 'soil.compost')} ({snapshot.compost}): {t(locale, useCompost ? 'settings.on' : 'settings.off')}
            </button>
          )}
          {jamu('field', plot.status === 'GROWING')}
          {plot.status === 'EMPTY' && cropWeatherFactor(snapshot.lastSimAt) < 1 && (
            <span className="kk-tag" data-testid="field-rain">{t(locale, 'weather.effect.hujan')}</span>
          )}
          {plot.status === 'EMPTY' && (
            <div className="kk-grid">
              {Object.values(STARTER_CROPS)
                // what can be planted, plus the next crops to look forward to
                .filter((crop) => crop.unlockLevel <= snapshot.level + 2)
                .map((crop) => {
                  const unlocked = snapshot.level >= crop.unlockLevel;
                  return (
                    <button
                      key={crop.id}
                      type="button"
                      className="kk-tile"
                      data-testid={`btn-plant-${crop.id}`}
                      disabled={!unlocked || snapshot.currency < crop.plantingCost}
                      onClick={() => {
                        run({ type: 'PLANT_CROP', buildingInstanceId: building.instanceId, cropId: crop.id, timestampMs: Date.now(), compost: useCompost });
                        // remembered for "plant all"; the next field still asks what to sow
                        setLastCrop(crop.id);
                        if (byDrag && emptyFields.length > 1) {
                          setByDrag(false);
                          useGameStore.getState().startSowing(crop.id);
                        }
                      }}
                    >
                      <img src={ITEM_ICONS[crop.id]} alt="" width={40} height={40} />
                      <strong>
                        {t(locale, crop.displayNameKey)}
                        {unlocked && ` ×${planting(snapshot, plot, building, crop.id, useCompost).units}`}
                        {unlocked && planting(snapshot, plot, building, crop.id, useCompost).special && ' ★'}
                      </strong>
                      {unlocked ? (
                        <>
                          <span className="kk-price">
                            <Icon name="coin" size={18} /> {crop.plantingCost}
                          </span>
                          <span className="kk-price">
                            <Icon name="timer" size={18} /> {formatTime(Math.round(crop.growthDurationMs * cropTimeFactor(snapshot) * cropCycleFactor(snapshot) * cropWeatherFactor(snapshot.lastSimAt)))}
                          </span>
                        </>
                      ) : (
                        <span className="kk-need">
                          <Icon name="lock" size={14} /> Lv {crop.unlockLevel}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          )}
          {plot.status === 'EMPTY' && emptyFields.length > 1 && (
            <button type="button" className="kk-btn" data-testid="btn-sow-drag" aria-pressed={byDrag} onClick={() => setByDrag(!byDrag)}>
              {t(locale, 'action.sow_drag')}: {t(locale, byDrag ? 'settings.on' : 'settings.off')}
            </button>
          )}
          {plot.status === 'EMPTY' && emptyFields.length > 1 && lastCrop && repeatCount > 0 && (
            <button
              type="button"
              className="kk-btn leaf"
              data-testid="btn-plant-all"
              onClick={() => run({ type: 'PLANT_MANY', buildingInstanceIds: emptyFields, cropId: lastCrop.id, timestampMs: Date.now(), compost: useCompost })}
            >
              {t(locale, 'action.plant_all')}: {t(locale, lastCrop.displayNameKey)} ({repeatCount}) · {repeatCount * lastCrop.plantingCost} {t(locale, 'hud.currency').toLowerCase()}
            </button>
          )}
          {plot.status === 'READY' && (
            <div className="kk-row">
              <button
                type="button"
                className="kk-btn leaf kk-grow"
                data-testid="btn-harvest-crop"
                onClick={() => run({ type: 'HARVEST_CROP', buildingInstanceId: building.instanceId })}
              >
                <Icon name="check" /> {t(locale, 'action.harvest')}
              </button>
              {readyFields.length > 1 && (
                <button
                  type="button"
                  className="kk-btn leaf kk-grow"
                  data-testid="btn-harvest-all"
                  onClick={() => run({ type: 'HARVEST_MANY', buildingInstanceIds: readyFields })}
                >
                  {t(locale, 'action.harvest_all')} ({readyFields.length})
                </button>
              )}
            </div>
          )}
        </>
      )}

      {built && herd && animal && (
        <>
          <div className="kk-bottom" data-testid="herd-status">
            {(['IDLE', 'PRODUCING', 'READY'] as const).map((status) => (
              <span key={status} className={`kk-tag${status === 'READY' ? ' good' : ''}`} title={t(locale, `herd.${status}`)}>
                <Icon name={status === 'IDLE' ? 'pause' : status === 'READY' ? 'check' : 'timer'} size={22} />
                {t(locale, `herd.${status}`)} {herd.animals.filter((a) => a.status === status).length}
              </span>
            ))}
          </div>
          {animal.tickets && (
            <div className="kk-card" data-testid="park-tickets">
              {t(locale, 'park.tickets')}: <Icon name="coin" /> {animal.tickets} <Icon name="timer" /> {formatTime(animal.durationMs)}
            </div>
          )}
          {jamu('herd', herd.animals.some((a) => a.status === 'PRODUCING'))}
          {herd.animals.some((a) => a.status === 'IDLE') && (
            <button
              type="button"
              className="kk-btn leaf"
              data-testid="btn-feed"
              disabled={getItemCount(snapshot.inventory, animal.feedItemId) < animal.feedQuantity}
              onClick={() => run({ type: 'FEED_ANIMAL', buildingInstanceId: building.instanceId, timestampMs: Date.now() })}
            >
              <Slot id={animal.feedItemId} name={goodName(locale, animal.feedItemId)} have={getItemCount(snapshot.inventory, animal.feedItemId)} need={animal.feedQuantity} small />
              {t(locale, 'action.feed')}
            </button>
          )}
          {herd.animals.some((a) => a.status === 'IDLE') && getItemCount(snapshot.inventory, animal.feedItemId) < animal.feedQuantity && (
            <span>
              {t(locale, 'source.from')} {t(locale, `building.${sourceOf(animal.feedItemId)}`)}
            </span>
          )}
          {herd.animals.some((a) => a.status === 'READY') && (
            <button
              type="button"
              className="kk-btn gold"
              data-testid="btn-collect-animals"
              onClick={() => run({ type: 'COLLECT_ANIMAL_PRODUCT', buildingInstanceId: building.instanceId })}
            >
              <img src={ITEM_ICONS[animal.productItemId]} alt="" width={28} height={28} />
              {t(locale, 'action.collect')}
            </button>
          )}
        </>
      )}

      {factory && jamu('workshop', factory.jobs.some((j) => j.readyAt > snapshot.lastSimAt))}
      {/* with nobody to work it, say so before offering anything to make */}
      {built && short && <CrewSection building={building} run={run} />}
      {built && factory && (
        <WorkshopSection
          factory={factory}
          recipes={Object.values(STARTER_RECIPES).filter((r) => r.buildingTypeId === factory.buildingTypeId)}
          inventory={snapshot.inventory}
          level={snapshot.level}
          now={snapshot.lastSimAt}
          locale={locale}
          run={run}
        />
      )}

      {built && !short && <CrewSection building={building} run={run} />}

      <div className="kk-bottom kk-manage">
        {!plot && (
          <button
            type="button"
            className="kk-btn icon"
            data-testid="btn-rotate-building"
            aria-label={t(locale, 'action.rotate')}
            title={t(locale, 'action.rotate')}
            onClick={() => run({ type: 'ROTATE_BUILDING', buildingInstanceId: building.instanceId })}
          >
            <Glyph name="rotate" />
          </button>
        )}
        <button
          type="button"
          className="kk-btn icon"
          data-testid="btn-move-building"
          aria-label={t(locale, 'action.move')}
          title={t(locale, 'action.move')}
          onClick={() => startMoving(building.instanceId, building.definitionId)}
        >
          <Glyph name="move" />
        </button>
        <span className="kk-grow" />
        <button
          type="button"
          className={`kk-btn brick${armed === building.instanceId ? ' armed' : ' icon'}`}
          data-testid="btn-remove-building"
          aria-label={t(locale, armed === building.instanceId ? 'action.remove_sure' : 'action.remove')}
          title={t(locale, 'action.remove')}
          onClick={() => {
            if (armed !== building.instanceId) return setArmed(building.instanceId);
            setArmed(null);
            if (run({ type: 'REMOVE_BUILDING', buildingInstanceId: building.instanceId })) {
              useGameStore.getState().setRemovedAt(snapshot.lastSimAt);
              setSelectedTile(null, null);
            }
          }}
        >
          <Glyph name="trash" />
          {armed === building.instanceId && ` ${t(locale, 'action.remove_sure')}`}
        </button>
      </div>
    </Panel>
  );
}

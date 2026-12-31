import '../three.js';
import { mapBuffers } from '../../mapped/buffer-pool.js';
import { cityFor } from '../../mapped/city.js';
import { dayClock } from '../../mapped/day-clock.js';
import { openingLight } from '../../mapped/flight-clock.js';
import { readCenter } from '../../mapped/mode-address.js';
import { mapShelf } from '../../mapped/map-shelf.js';
import { mapOpening } from '../../mapped/opening/index.js';
import { tellFailure } from '../../mapped/open-failure.js';
import { regionFiles } from '../../mapped/region-files.js';
import { regionFor } from '../../mapped/regions.js';
import { closePackWorkers } from '../../pictures/pack.js';
import { placeName, say } from '../../shared/copy/index.js';
import { standaloneEntry } from '../../../../src/shared/server/map-entry.mjs';
import { isLocalApp, standaloneMode } from '../../shared/entry-pass.js';
import { coverLoading } from '../../shared/loading-cover.js';
import { offerReload, pageLifetime, savePageState } from '../../shared/page-entry.js';
import { touch } from '../../world-real/picture-size.js';
import { battleOpening } from '../opening/index.js';
import { battleClockLayout } from './clock.js';
import { battleToResume, dropBattle, returnBattle } from './kept.js';
import { keepPlace } from './keeper.js';
import { battleMusic } from './music.js';
import { battleNavigation } from './navigation.js';
import { operationPlan } from './plan.js';
import { battlePrefetch } from './prefetch.js';
import { battleStage } from './stage.js';

function useRecovery() {
  if (!history.state) return;
  const { mapRecovery, argosCheckpoint, argosOperation, ...state } = history.state;
  if (argosOperation) state.argosOperation = { ...argosOperation, fresh: false };
  history.replaceState(state, '');
}

export async function openBattlePage(configuration, initialCover, billboards) {
  if (standaloneMode() === 'battle' && location.pathname + location.search === standaloneEntry('battle')) {
    dropBattle(window);
    history.replaceState(null, '');
  }
  if (!history.state?.mapRecovery && battleToResume(window, cityFor(configuration).id) && returnBattle(window)) tellFailure('page_closed');
  configuration = new URLSearchParams(location.search);
  const city = cityFor(configuration), seoul = city.id === 'seoul';
  const recovery = history.state?.mapRecovery ?? history.state?.argosCheckpoint;
  const operation = history.state?.argosOperation, direct = !seoul || Boolean(recovery?.start || operation);
  const at = recovery?.there ?? readCenter(configuration.get('at'));
  const region = regionFor(recovery?.region ?? configuration.get('region') ?? (seoul ? 'jongno' : 'gyeongan'),
    at && { latitude: at[0], longitude: at[1] }, city.regions);
  const host = document.getElementById('scene'), stage = document.querySelector('.stage');
  const base = import.meta.env.BASE_URL + city.path, shelf = mapShelf(), files = regionFiles(base, shelf);
  const intro = battleOpening(), cover = () => intro.on ? intro.cover() : coverLoading(true, true);
  let store;
  try { store = sessionStorage; } catch { /* Recovery requires storage. */ }
  const field = battleStage({ store, apart: touch, cover });
  const plan = operationPlan({ city, base, files, guard: field.guard });
  const prefetch = battlePrefetch({ base, files, shelf, intro: direct ? undefined : intro });
  const { clock, named } = openingLight(configuration);
  const day = dayClock({ stage, clock: recovery?.clock ?? clock, named, battle: true, storageKey: 'lq-battle-time-speed', layout: battleClockLayout, spaceToPlay: false,
    flow() { map.renderer?.flow(day.now); }, relight() { map.renderer?.light(day.now); },
  });
  let music, stopKeeping, preparing;
  document.body.dataset.battleSetup = '';

  const map = mapOpening({ host, files, page: {
    region: () => region.id,
    needsTiles: () => '지도 조각 목록을 열지 못했습니다.',
    async modules() {
      const [{ makeMappedWorld }, { battleOnMap }] = await Promise.all([import('../../world-real/map.js'), import('../on-map/index.js')]);
      return { makeMappedWorld, battleOnMap };
    },
    coming({ index, signal }) {
      preparing = Promise.all([
        !direct && plan.ready(index, signal), prefetch.battle(signal),
        seoul && !isLocalApp() && prefetch.starts(signal), music.ready,
      ]);
      preparing.catch(() => {});
    },
    make({ makeMappedWorld, battleOnMap }, mount, { data, signal, index, opened }) {
      return makeMappedWorld(mount, data, undefined, signal, day.now, undefined, {
        index, region: opened, base, city, battle: direct, battleReady: true, battleSoon: true, deferOpening: !direct,
        operation, recovery, at: at && map.frame().point(at[1], at[0]), shelf, received: amount => initialCover?.phase('tiles', amount),
      }, { mode: battleOnMap, billboards });
    },
    async prepare() {
      await preparing;
      field.guard.ready();
    },
    shown() {
      host.dataset.mode = '3d';
      if (direct) navigation.recovered();
      day.show('3d', true);
      music.sync();
    },
    opened: useRecovery,
    handOver(place) {
      field.handOver({ ...place, clock: day.now }, { switching: navigation.switching, fighting: navigation.active });
    },
    failed(_next, failure, error) {
      console.error(error);
      offerReload(failure);
      document.getElementById('go-home').hidden = false;
      tellFailure('map_failed');
    },
    ended: () => initialCover?.close(),
  } });
  stopKeeping = keepPlace(() => {
    const start = navigation.active && !navigation.switching && !map.loading ? map.renderer?.mode?.recoveryStart : undefined;
    return start?.navigation && { clock: day.now, start, region: map.view().opened, there: map.coords(start.at) };
  });
  const lifetime = pageLifetime(() => stopKeeping(), () => music?.close(), () => map.leave(), day.close,
    () => plan.release(), () => intro.dispose(), () => initialCover?.close(), () => shelf.clear?.(), closePackWorkers, () => mapBuffers.clear());
  function rename() {
    stage.setAttribute('aria-label', say('{NAME} 게임 지도', { NAME: placeName(region.title) }));
  }
  addEventListener('lq:language', rename, { signal: lifetime.signal });
  rename();
  savePageState();
  music = battleMusic(stage, lifetime.signal);
  const navigation = battleNavigation({
    map, plan, field, intro, host, city: city.id, day, cover, ...lifetime, stopKeeping, stopMusic: music.stop,
  });
  window.__lqResources = () => ({
    mode: map.mode ?? null, battle: navigation.active, shelf: shelf.stats?.() ?? null,
    soundtrack: music.stats(), map: map.renderer?.resourceCounts?.() ?? null,
  });
  const scene = await map.choose('3d');
  if (!scene || lifetime.signal.aborted) return;
  if (!direct) await navigation.deploy();
}

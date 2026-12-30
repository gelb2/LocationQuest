// 정본: [공용 지도와 두 모드](../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 지도 화면의 시작. 공용 지도(mapped/opening) 위에 일반모드(explore)와 게임모드(battle/on-page)를 얹고, 모드를 고르고 바꾼다.
import { mountModeFade } from './mode-fade.js';
import { modeChanger } from './change-mode.js';
import { homeMark } from './mode-history.js';
import { sourceHistory } from '../../../public/source-reader/history.mjs';
import { watchRelease } from './new-release.js';
import { mapModeAddress, readCenter, regionAddress } from './mode-address.js';
import { oneMode, reopensFor2d } from './one-mode.js';
import { reloadInFront } from './open-failure.js';
import { coverLoading, spareBoot } from '../boot.js';
import { openCity } from '../shared/entry-pass.js';
import { mountExploreChrome } from './explore-chrome.js';
import { openingLight, withClock } from './flight-clock.js';
import { dayClock } from './day-clock.js';
import { placeName, say, written } from '../shared/copy/index.js';
import { withRing } from './load-scene.js';
import { adPorts } from './ad-ports.js';
import { mapBuffers } from './buffer-pool.js';
import { mapShelf } from './map-shelf.js';
import { regionFiles } from './region-files.js';
import { mapOverlay } from './overlay.js';
import { lostTilesNotice } from './lost-tiles.js';
import { movingCover } from './moving-cover.js';
import { wholeWait } from './whole-wait.js';
import { acrossAddress } from './opening/across.js';
import { flatAddress, selectArrival } from './opening/pin-view.js';
import { mapOpening } from './opening/index.js';
import { nextStep } from './next-step.js';
import * as rule from '../world-real/camera/explore-zoom.js';
import { regionFor } from './regions.js';
import { citiesBeside, cityFor } from './city.js';
import { loadTileAreas } from './load-tiles.js';
import { courseLink, loadMapTools, openExplore, prepareMapAmbience } from '../explore/index.js';
import { battleOpening } from '../battle/opening/index.js';
import { battleStage } from '../battle/on-page/stage.js';
import { keepPlace } from '../battle/on-page/keeper.js';
import { operationPlan } from '../battle/on-page/plan.js';
import { battlePrefetch } from '../battle/on-page/prefetch.js';
import { closePackWorkers } from '../pictures/pack.js';
import { closeAudioContexts } from '../../../game-mode/src/audio/context.js';
import { clearSoundtrack, soundtrackStats } from '../../../game-mode/src/ui/soundtrack.js';

const { buttonStep } = rule;
const warmAmbience = () => prepareMapAmbience().catch(console.error);

const element = id => document.getElementById(id), never = () => new Promise(() => {});

/** 그림을 그릴 지도. 게임모드는 지도가 부르지 않고 여기서 얹어 준다. 둘을 함께 받아 첫 화면에서 기다리지 않게 한다. */
const mapModules = async next => {
  const { billboards, loadPixelAds } = adPorts();
  if (next === '2d') {
    const [map, { pixelAds }] = await Promise.all([import('../pixel-real/map.js'), loadPixelAds()]);
    return { ...map, pixelAds };
  }
  const [map, { battleOnMap }, tools] = await Promise.all([import('../world-real/map.js'), import('../battle/on-map/index.js'), loadMapTools()]);
  return { ...map, ...tools, battleOnMap, billboards };
};

/** 주소가 여는 도시와 구역, 처음 볼 자리. 남산 판과 전투는 여는 구역이 정해져 있다. */
function readAddress(configuration) {
  const board = configuration.getAll('view').includes('board');
  if (board) {
    configuration.set('city', 'seoul');
    configuration.delete('tiles');
    configuration.set('region', 'namsan');
    configuration.set('view', 'board');
    history.replaceState(null, '', '?' + configuration);
  }
  // 전투(battle=)는 두 도시의 3D 조각 지도에서 켠다. 광주는 시작 자리가 있는 구역을, 서울은 주소의 구역을 연다. 서울에서 구역을 적지 않으면 종로·광화문이다.
  const battle = configuration.has('battle') && !board, asked = cityFor(configuration);
  if (battle && asked.id === 'gwangju' && !configuration.has('at')) configuration.set('region', 'gyeongan');
  else if (battle && !asked.regions.some(({ id }) => id === configuration.get('region'))) configuration.set('region', 'jongno');
  const city = cityFor(configuration), [west, south, east, north] = city.bbox;
  const recovery = history.state?.mapRecovery ?? (battle ? history.state?.argosCheckpoint : undefined);
  // `at` 은 그 자리를 위에서 내려다보며 열고, `spot` 은 장소로 내려간다. 둘 다 없으면 지금 미션이 구역을 정한다.
  const over = recovery?.there ?? readCenter(configuration.get('at')), near = readCenter(configuration.get('spot')) ?? over;
  return {
    board, battle, city, recovery, over, fixed: configuration.has('region') || Boolean(near),
    region: regionFor(configuration.get('region'), near && { latitude: near[0], longitude: near[1] }, city.regions),
    inCity: spot => spot && spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north,
  };
}

/** 문서에 처음부터 있는 자리를 지도 화면에 맞춘다. */
function dress({ overlay, panel, stageNote, status, chrome, city }) {
  written(status, at => { at.textContent = chrome ? '' : say('지도에서 장소를 누르세요.'); });
  stageNote.hidden = true;
  element('benchmark').hidden = true;
  overlay.querySelector('p').remove();
  panel.querySelector('p').remove();
  element('follow').hidden = true;
}

/** 방문 기록에 적힌 것 가운데 한 번만 쓰는 것을 지운다. '처음부터'는 방문 기록을 지우므로 한 번만 따른다. 나중에 새로 고치면 이어서 연다. */
function useOnce(battle, recovered) {
  if (battle && history.state?.argosOperation?.fresh) history.replaceState({ ...history.state, argosOperation: { ...history.state.argosOperation, fresh: false } }, '');
  if (recovered && (history.state?.mapRecovery || history.state?.argosCheckpoint)) {
    const { mapRecovery, argosCheckpoint, ...state } = history.state;
    history.replaceState(state, '');
  }
}

/** 2D 지도가 이어 그리는 다른 도시와, 두 도시의 동네 이름. */
function citiesAround(city, files) {
  const neighbours = citiesBeside(city.id);
  let areas;
  return { neighbours, areas: () => areas ??= Promise.all([files.areas(), ...neighbours.map(({ path }) => loadTileAreas(import.meta.env.BASE_URL + path))]) };
}

/** 2D 지도를 끌어 다른 도시로 갔을 때, 보던 자리에서 그 도시의 3D 지도를 여는 주소. 이 도시를 보고 있으면 undefined 다. 3D 지도는 도시 하나의 조각만 든다. */
function addressAcross(map, city, clock, pin) {
  const { renderer } = map.view(), at = renderer?.wide && renderer.looking(), id = at && renderer.cityAt(at);
  if (!id || id === city.id) return undefined;
  const center = map.coords(at), [latitude, longitude] = center, there = cityFor(new URLSearchParams({ city: id }));
  return location.pathname + acrossAddress(withClock(location.search, clock), id, regionFor(null, { latitude, longitude }, there.regions).id, center, renderer.selectedPin(), pin);
}

/** 장소 판에서 고른 다른 도시도 둘러보기다. 새 페이지가 첫 화면으로 가지 않고 그 도시의 탐색을 잇는다. `offstage()` 가 참인 전투와 첫 화면, 모드가 바뀌는 동안에는 어떻게 눌러도 떠나지 않는다. */
function followCities(trail, offstage) {
  trail.addEventListener('click', event => {
    const link = event.target.closest('.cities a');
    if (!link) return;
    if (offstage()) { event.preventDefault(); return; }
    if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openCity(link.href);
  });
}

/** 둘러보기에서 2D와 3D를 오가고 시점을 바꾸는 단추. */
function viewButtons(map, modes, city, day, boot, explore, pressed) {
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-mode]');
    if (!button) return;
    pressed();
    const across = button.dataset.mode === '3d' && !modes.battle && !boot?.onScreen && !modes.switching && !map.loading && addressAcross(map, city, day.now, explore.nearPin());
    if (across) openCity(across); else modes.look(button.dataset.mode);
  });
  for (const [id, press] of Object.entries({ 'zoom-in': map => map.zoom(buttonStep), 'zoom-out': map => map.zoom(1 / buttonStep), reset: map => map.reset(), 'close-view': map => map.detailView() }))
    element(id).addEventListener('click', () => { if (map.renderer) press(map.renderer); });
}

function attachExplorerEvents({ chrome, trail, homeKey, modes, map, plan, intro, boot, day, shelf, visits, rename }) {
  addEventListener('lq:language', rename);
  if (chrome) {
    trail.querySelector('.place-close').hidden = false;
    homeKey.hidden = false;
    homeKey.onclick = () => modes.leave('home');
    addEventListener('lq:argos-resortie', ({ detail }) => modes.resortie(detail.operation, detail.failed));
    // 메인화면으로 나가는 결산 판이 떠 있는 동안 첫 화면의 메뉴 뒤에서 보일 첫 그림을 준비한다. 전투는 그대로 이어진다.
    addEventListener('lq:argos-leaving', ({ detail: { to } }) => { const mode = map.renderer?.mode; if (to === 'home') mode?.readyExplore?.(); else mode?.dropExplore?.(); });
    addEventListener('lq:argos-leave', ({ detail: { to, ...panel } }) => modes.leave(to, panel));
    addEventListener('popstate', () => {
      if (plan.open) document.querySelector('dialog.argos-operation[open]')?.close();
      intro.quit();
      visits.visit(new URLSearchParams(location.search));
    });
    followCities(trail, () => modes.battle || modes.switching || Boolean(boot?.onScreen));
    // 켜 둔 사이 새 판이 나오면 비행 중인 첫 화면은 바로 새로 연다. 탐색과 전투는 하던 것을 끊지 않고 다음에 모드에 들어갈 때 새로 연다.
    watchRelease(() => {
      modes.outdate();
      if (boot?.looking && map.renderer?.flyingOver && !boot.loading && !plan.open && !modes.switching) reloadInFront();
    });
  }
  keepPlace(() => {
    const start = modes.battle && chrome && !modes.switching && !map.loading ? map.renderer?.mode?.recoveryStart : undefined;
    return start?.navigation && { clock: day.now, start, region: map.view().opened, there: map.coords(start.at) };
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    // 한 항목에서 실패해도 이후 화면에 앞 지도의 작업자·오디오·배열이 남지 않게 한다.
    const errors = [];
    for (const release of [
      () => map.leave(), () => plan.release(), () => shelf.clear?.(), () => intro?.dispose?.(),
      () => closePackWorkers(), () => clearSoundtrack(), () => closeAudioContexts(), () => mapBuffers.clear(),
    ]) {
      try { release(); } catch (error) { errors.push(error); }
    }
    if (errors.length) console.error(new AggregateError(errors, '지도를 떠나며 자원을 정리하지 못했습니다.'));
  });
  window.__lqResources = () => ({
    mode: map.mode ?? null,
    battle: modes.battle,
    shelf: shelf.stats?.() ?? null,
    soundtrack: soundtrackStats(),
    map: map.renderer?.resourceCounts?.() ?? null,
  });
}

/** `music` 은 음악 플레이어의 코드와 정식 사운드트랙을 다 받는 때다. */
export function startMappedExplorer(configuration, boot, cover, music) {
  const { board, city, recovery, over, fixed, region: first, inCity, battle: fighting } = readAddress(configuration);
  const base = import.meta.env.BASE_URL + city.path, shelf = mapShelf(), files = regionFiles(base, shelf), seoul = city.id === 'seoul';
  const host = element('scene'), stage = document.querySelector('.stage'), trail = element('place-panel'), controls = document.querySelector('.tools');
  const status = element('walk-status'), stageNote = document.querySelector('.stage-note'), detail = element('close-view'), homeKey = element('go-home');
  const buttons = [...document.querySelectorAll('.modes button')], still = configuration.get('still') === '1';
  const chrome = !board && window.top === window && !configuration.has('still') && configuration.get('scene') !== 'illustration' ? mountExploreChrome(stage, trail) : undefined;
  if (chrome) sourceHistory();
  // 출격하기를 누른 뒤의 로딩 화면. 그 화면이 덮은 투입에는 로딩 막을 더 덮지 않는다.
  const intro = chrome && battleOpening(), fade = chrome && intro.instead(mountModeFade()), apart = Boolean(chrome) && oneMode();
  let tabStore;
  try { tabStore = window.sessionStorage; } catch { /* 저장을 거부하면 표시 없이 연다. */ }
  // 첫 화면으로 들어온 페이지에는 로딩 막의 원본이 따로 없어 첫 화면을 다시 덮는다.
  const loadingCover = () => intro?.on ? intro.cover() : boot ? boot.cover() : coverLoading(true, true);
  files.index();
  const { clock: firstClock, named } = openingLight(configuration);
  const day = dayClock({ stage, light: element('light'), clock: recovery?.clock ?? firstClock, named, still, battle: fighting,
    flow() { map.renderer?.flow?.(day.sun(map.mode)); }, relight() { map.renderer?.light(day.sun(map.mode)); } });
  const upcoming = nextStep(element('next'), element('next-course'));
  const overlay = mapOverlay(element('overlay'), () => modes.battle), field = battleStage({ store: tabStore, apart, cover: loadingCover });
  const moving = movingCover(element('overlay'), [host, controls, document.querySelector('.modes'), homeKey, element('timeline')]);
  const lostTiles = lostTilesNotice(element('overlay'), () => map.renderer?.refetchTiles?.());
  const standing = wholeWait({ away: back => modes.battle || boot?.looking || back && boot?.onScreen, cover: () => moving(() => overlay.show('3D 지도 여는 중'), files.keeping), also: () => files.keeping, uncover: overlay.hide });
  const plan = operationPlan({ city, base, files, guard: field.guard }), prefetch = battlePrefetch({ allowed: Boolean(chrome), base, files, shelf, plan, intro }), spare = chrome && seoul && !boot ? spareBoot() : undefined;
  // `together` 는 첫 지도를 만드는 동안 함께 받는 것, `flatSoon` 은 2D를 보이기 전에 3D를 먼저 세우는 중인지, `flatFirst` 는 2D 주소의 2D를 처음 여는 중인지다. 뒤에 세운 3D가 보던 자리를 잇지 않는다.
  let together = {}, flatSoon = false, flatFirst = false, flatOpening;
  const around = citiesAround(city, files);
  dress({ overlay: element('overlay'), panel: document.querySelector('.panel-foot'), stageNote, status, chrome, city });
  if (chrome) courseLink(upcoming, element('course-now'), configuration.has('run'));

  const settled = fixed ? undefined : upcoming.then(step => {
    const spot = step.spot ?? step.spots?.[0];
    if (inCity(spot)) explore.titles.settle(regionFor(null, spot, city.regions));
  });
  const map = mapOpening({ host, files, places: { configuration, upcoming, aimed: over, inCity }, onBoot: () => boot?.onScreen && !boot.lent, page: {
    settled, sun: view => day.sun(view), modules: mapModules, region: () => explore.titles.region.id, goal: () => explore.guide.goalId,
    leaving: () => explore.changeView(), fresh: () => flatFirst,
    chosen: () => map.view().data?.places.landmarks[explore.stops.selected],
    refuses2d(renderer) {
      if (!reopensFor2d({ touch: apart, battleReady: renderer?.mode?.battleReady })) return false;
      const address = flatAddress(withClock(location.search, day.now), map, city.id, explore.titles.region.id, explore.stops.selected, explore.nearPin());
      history.replaceState(history.state, '', address);
      reloadInFront();
      return true;
    },
    // `tiles=0` 은 조각 없이 구역 하나를 연다.
    wantsTiles: keep => keep || configuration.get('tiles') !== '0',
    needsTiles: next => boot?.looking || modes.battle && next === '3d' ? '서울 지도 조각 목록을 열지 못했습니다.' : board && next === '3d' && '남산 지도 조각 목록을 열지 못했습니다.',
    starting(next) {
      day.hide();
      controls.hidden = true;
      explore.stops.enable(false);
      buttons.forEach(button => button.setAttribute('aria-pressed', 'false'));
      if (apart && !boot && next === '3d') cover ??= coverLoading(modes.battle);
      if (!cover) overlay.show(next === '2d' || flatSoon ? '2D 지도 여는 중' : '3D 지도 여는 중');
    },
    forget() { explore.stops.drop(); explore.guide.reset(); },
    restored: place => explore.guide.keep(place),
    coming,
    make(module, mount, { next, data, ring, signal, tiled, wide, index, opened, first, there, view }) {
      const { press } = explore, time = day.sun(next), at = there ?? over;
      if (wide) return module.makePixelScene(mount, data, index => press(index), { city, region: explore.titles.region, pixelAds: module.pixelAds, index, opened, neighbours: around.neighbours, at: at && map.frame().point(at[1], at[0]), visit: explore.visit });
      if (next === '2d') return module.makePixelScene(mount, withRing(data, ring ?? {}), index => press(index), { city, region: explore.titles.region, pixelAds: module.pixelAds });
      lostTiles('');
      const { billboards, mapMarks, tourEditor, exploreView } = module;
      const tools = { rule, billboards, mapMarks, tourEditor, exploreView };
      if (!tiled) return module.makeMappedWorld(mount, data, press, signal, time, files.ring(explore.titles.region.id, data), undefined, tools);
      return module.makeMappedWorld(mount, data, press, signal, time, undefined, {
        index, region: opened, base, city, board, battle: modes.battle, operation: modes.battle ? history.state?.argosOperation : undefined, battleReady: Boolean(chrome), battleSoon: first && together.battle, flyover: boot?.looking,
        shelf, lost: lostTiles, received: amount => boot?.phase('tiles', amount),
        recovery: first && recovery, view, at: at && map.frame().point(at[1], at[0]) }, { ...tools, mode: module.battleOnMap });
    },
    prepare(candidate, { next, first, signal, left }) {
      candidate.light(day.sun(next));
      if (boot?.looking) return prepareEntry(candidate, signal);
      if (first && next === '3d' && !modes.battle) return prepareBattle(candidate, signal, left);
      return first && Promise.all([together.operation, together.files, together.launch, together.starts, together.flat, music]);
    },
    placed(candidate, { places: { landmarks } }) {
      if (candidate.mode?.battleReady) field.guard.ready();
      if (explore.stops.selected >= 0) candidate.focus(landmarks[explore.stops.selected]);
      explore.stops.print(landmarks);
    },
    shown, returned, whole: standing.whole,
    uncover() { overlay.hide(); },
    flying: candidate => boot.ready(candidate),
    opened: first => useOnce(modes.battle, first && recovery),
    handOver({ there, start, region }) {
      field.handOver({ clock: day.now, there, start, region }, { switching: modes.switching, fighting: modes.battle });
    },
    failed(next, failure, error) {
      if (boot?.onScreen && !boot.lent) { console.error(error); boot.failed(failure); return; }
      overlay.show(failure.title, next, failure);
      console.error(error);
    },
    ended(loading) {
      if (!loading) { cover?.close(); cover = undefined; }
      modes.visits.resume();
    },
  } });
  const explore = openExplore({ city, region: first, chrome, stage, host, status, note: stageNote, heading: document.querySelector('.panel-head h2'), box: element('stops'), locate: element('locate'),
    map: { view: map.view, coords: map.coords, frame: map.frame, areas: files.areas, areasAround: around.areas, views: map.views, moveTo: map.moveTo, stand: map.stand, picked: () => modes.dismiss(), fixed: board, offstage: () => modes.battle || Boolean(boot?.onScreen), busy: () => modes.switching || Boolean(map.loading), moving: () => map.moving && !modes.switching,
      places: async id => { await settled; return files.places(id); }, streets: async () => { await settled; return files.scene(explore.titles.region.id); } },
    elsewhere(id) {
      if (id === explore.titles.region.id) return;
      const address = new URLSearchParams(regionAddress(location.search, id));
      address.set('view', map.mode ?? map.loading ?? '3d');
      openCity('?' + address);
    } });
  const modes = modeChanger({ battle: fighting, boot, map, plan, field, fade, intro, apart, day, host, cover: loadingCover,
    address: (next, center, clocked) => mapModeAddress(clocked ? withClock(location.search, day.now) : location.search, city.id, explore.titles.region.id, next, center),
    page: { controls: modeForControls, leaving: explore.leave, rested: explore.rested, say: explore.say, fold: () => chrome.open(false), prefetch: () => { prefetch.battle(); }, flatOpened: () => flatOpening, prepareEntry, aside, boarding: standing.hurry, boarded: () => standing.calm(map.renderer, map.signal), home() { if (spare) (boot ??= spare.mount()).choose = modes.accept; return boot; } } }), { visits } = modes;

  async function prepareEntry(scene, signal) {
    await Promise.all([plan.prepare(scene, { index: map.index, signal, phase: boot.phase, prepareExtra: prepareMapAmbience }), prefetch.battle(signal), prefetch.courses(map.index, signal), files.keep(explore.titles.region.id, signal)]);
  }
  /** 첫 지도를 만드는 동안 함께 받을 것을 시작한다. 첫 화면은 비행의 준비에서 모두 받는다. */
  function coming({ next, first, tiled, index, signal }) {
    if (!first || !chrome || boot?.looking) return;
    // 탐색 주소로 연 지도는 로딩에서 전투까지 준비한다. 작전 지도 자료는 작업 스레드가 만들므로 지도와 함께 시작한다.
    // 전투 주소도 같다. 전투에서 나와 다시 투입할 때 작전 자료를 새로 받거나 길을 새로 셈하지 않는다. `spare` 는 메인화면으로 나갈 때 쓸 메뉴다.
    together = { battle: tiled && !modes.battle,
      operation: tiled && seoul ? plan.ready(index, signal) : undefined,
      files: tiled ? Promise.all([prefetch.battle(signal), warmAmbience(), spare?.ready]) : undefined,
      // 작전 화면에서 고르는 출발지 13곳의 조각은 어느 주소로 열어도 첫 로딩에서 받는다.
      starts: seoul ? prefetch.starts(signal) : undefined,
      flat: next === '3d' ? Promise.resolve(settled).then(() => files.keep(explore.titles.region.id, signal)) : undefined, // 2D 단추와 걷는 길이 쓸 지금 구역의 자료
      launch: apart && next === '2d' && !modes.battle ? prefetch.launch(signal, explore.titles.region.id, seoul, warmAmbience) : undefined };
  }
  // 전투를 준비하지 못해도 탐색 지도는 연다.
  async function prepareBattle(scene, signal, left) {
    await Promise.all([
      together.operation, together.files,
      scene.mode?.prepareBattle(() => standing.chosen).catch(error => { if (!signal.aborted) { field.broke(); console.error(error); } }),
    ]);
    if (left()) await never();
    await Promise.all([together.starts, together.flat, music]);
  }
  /** 2D 지도의 주소도 투입까지 첫 로딩에서 준비한다. 3D 지도와 전투를 만들어 세워 두고 2D 지도를 연다. 터치 기기는 둘을 함께 들지 않는다. */
  async function openFlat() {
    if (chrome && !apart && !fighting) {
      flatSoon = true;
      await map.choose('3d');
      // 그 사이 3D 단추를 눌렀거나 다른 지도를 골랐으면 그 지도를 따른다.
      if (!flatSoon || map.view().ticket !== 1) return;
      flatSoon = false;
      // 그 사이 메인화면으로 나갔으면 메뉴 뒤에 세워 둔 3D 지도를 그대로 둔다.
      if (boot?.onScreen) return;
      // 3D 지도가 고른 장소를 알리던 글을 남기지 않는다.
      status.textContent = '';
    }
    flatFirst = true;
    try { await map.choose('2d'); } finally { flatFirst = false; }
  }
  /** 무장고를 보려고 만든 3D 지도를 뒤에 두고 2D 지도로 돌아왔다. */
  function aside({ mode, data: { places: { landmarks } } }) {
    explore.stops.drop(); explore.stops.print(landmarks);
    modeForControls(mode);
    explore.titles.show();
  }
  function rename() {
    const { title } = explore.titles.region;
    stage.setAttribute('aria-label', say('{NAME} 게임 지도', { NAME: placeName(title) }));
  }
  function modeForControls(view) {
    controls.hidden = false;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.mode === view));
    detail.hidden = board && view === '3d';
    day.show(view, modes.battle);
  }
  /** 새로 연 지도를 화면에 맞춘다. */
  function shown(candidate, { next, keep, first, tiled, wide, restoring, signal, data: { manifest, places: { landmarks } }, live }) {
    // 들어온 주소는 첫 화면에서 그대로 두고, 지도 종류를 바꾸면 주소에 적는다.
    const address = new URLSearchParams(location.search), view = board && next === '3d' ? 'board' : next;
    // 2D를 열기 전에 뒤에 세워 두는 3D에는 도착할 핀을 넘기지 않는다.
    if ((first && !flatSoon || flatFirst) && !board && !modes.battle && !boot?.looking && selectArrival(address, city.id, explore, candidate, landmarks, next)) history.replaceState(history.state, '', '?' + address);
    if (!(first && location.pathname === '/') && !flatSoon && !keep && !boot?.looking && !visits.pending && !visits.restoring && address.get('view') !== view) { address.set('view', view); history.replaceState(history.state, '', '?' + address); }
    if (explore.stops.selected >= 0) explore.stops.mark(landmarks[explore.stops.selected]);
    else if (!keep && !boot?.looking && !board && !modes.battle && live.mission && !restoring && !over) {
      explore.select(landmarks.indexOf(live.mission), false);
      candidate.detailView();
    }
    explore.guide.draw();
    // 구역 하나만 그리는 지도는 제목도 구역의 이름이다.
    if ((tiled || wide) && !board) explore.follow(candidate, signal);
    else explore.titles.show();
    host.classList.toggle('board', board && tiled);
    if (!keep) modeForControls(next);
    explore.stops.enable(true);
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === next)));
    host.dataset.revision = manifest.revision;
    if (!keep) host.dataset.mode = next;
    rename();
  }
  /** 2D 뒤에 남겨 둔 3D 지도로 돌아왔다. */
  function returned({ places: { landmarks } }, keep) {
    explore.stops.clear(); explore.stops.print(landmarks);
    if (keep) return;
    overlay.hide();
    host.dataset.mode = '3d';
    modeForControls('3d');
    // 2D에서 고른 장소와 걷는 길을 잇는다.
    if (landmarks[explore.stops.selected]) explore.stops.mark(landmarks[explore.stops.selected]);
    explore.guide.draw();
    if (!boot?.onScreen && !visits.pending && !visits.restoring) history.replaceState(homeMark(), '', mapModeAddress(location.search, city.id, explore.titles.region.id, false));
  }

  attachExplorerEvents({ chrome, trail, homeKey, modes, map, plan, intro, boot, day, shelf, visits, rename });
  viewButtons(map, modes, city, day, boot, explore, () => { flatSoon = false; });

  if (boot) {
    boot.choose = modes.accept;
    if (boot.looking) modes.begin();
    return;
  }
  const view = configuration.get('view') ?? (fighting || ['city', 'region', 'at', 'spot', 'run', 'light', 'clock', 'date', 'operation'].some(key => configuration.has(key)) ? '3d' : null);
  // 작전 주소는 지도를 열지 않고 첫 화면으로 보낸다. 투입은 거기서 누른다.
  if (chrome && !fighting && seoul && configuration.has('operation')) modes.leave('home');
  else if (board) map.choose('3d');
  else if (view === '2d') flatOpening = openFlat();
  else if (view === '3d') map.choose(view);
}

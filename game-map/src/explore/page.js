// 정본: [공용 지도와 두 모드](../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
import { sourceHistory } from '../../../public/source-reader/history.mjs';
import { closePackWorkers } from '../pictures/pack.js';
import { closeAudioContexts } from '../../../game-mode/src/audio/context.js';
import { pageLifetime } from '../shared/page-entry.js';
import { openEvents } from '../shared/seoul-events.js';
import { openCity } from '../shared/entry-pass.js';
import { placeName, say, written } from '../shared/copy/index.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { citiesBeside, cityFor } from '../mapped/city.js';
import { dayClock } from '../mapped/day-clock.js';
import { mountExploreChrome } from '../mapped/explore-chrome.js';
import { openingLight, withClock } from '../mapped/flight-clock.js';
import { withRing } from '../mapped/load-scene.js';
import { loadTileAreas } from '../mapped/load-tiles.js';
import { lostTilesNotice } from '../mapped/lost-tiles.js';
import { mapShelf } from '../mapped/map-shelf.js';
import { readCenter, regionAddress } from '../mapped/mode-address.js';
import { movingCover } from '../mapped/moving-cover.js';
import { nextStep } from '../mapped/next-step.js';
import { mapOpening } from '../mapped/opening/index.js';
import { selectArrival } from '../mapped/opening/pin-view.js';
import { mapOverlay } from '../mapped/overlay.js';
import { regionFor } from '../mapped/regions.js';
import { regionFiles } from '../mapped/region-files.js';
import { wholeWait } from '../mapped/whole-wait.js';
import * as rule from '../world-real/camera/explore-zoom.js';
import { skyOver } from '../sun-path.js';
import { mountSkyKeys } from './places/sky-keys.js';
import { courseLink, loadMapTools, openExplore, prepareMapAmbience } from './index.js';
import { exploreNavigation } from './navigation.js';
import { ownPlaces } from './places-on-map.js';

const element = id => document.getElementById(id);

async function mapModules(next, { billboards, loadPixelAds }) {
  if (next === '2d') {
    const [map, { pixelAds }] = await Promise.all([import('../pixel-real/map.js'), loadPixelAds()]);
    return { ...map, pixelAds };
  }
  const [map, tools] = await Promise.all([import('../world-real/map.js'), loadMapTools()]);
  return { ...map, ...tools, billboards };
}

function readAddress(configuration) {
  const board = configuration.getAll('view').includes('board');
  if (board) {
    configuration.set('city', 'seoul');
    configuration.delete('tiles');
    configuration.set('region', 'namsan');
    configuration.set('view', 'board');
    history.replaceState(null, '', '?' + configuration);
  }
  const city = cityFor(configuration), [west, south, east, north] = city.bbox;
  const recovery = history.state?.mapRecovery;
  // `at` 은 그 자리를 위에서 내려다보며 열고, `spot` 은 장소로 내려간다. 둘 다 없으면 지금 미션이 구역을 정한다.
  const over = recovery?.there ?? readCenter(configuration.get('at')), near = readCenter(configuration.get('spot')) ?? over;
  return {
    board, city, recovery, over, fixed: configuration.has('region') || Boolean(near),
    region: regionFor(configuration.get('region'), near && { latitude: near[0], longitude: near[1] }, city.regions),
    inCity: spot => spot && spot.longitude > west && spot.longitude < east && spot.latitude > south && spot.latitude < north,
  };
}

function dress({ overlay, panel, stageNote, status, chrome }) {
  written(status, at => { at.textContent = chrome ? '' : say('지도에서 장소를 누르세요.'); });
  stageNote.hidden = true;
  element('benchmark').hidden = true;
  overlay.querySelector('p').remove();
  panel.querySelector('p').remove();
  element('follow').hidden = true;
}

function citiesAround(city, files) {
  const neighbours = citiesBeside(city.id);
  let areas;
  return { neighbours, areas: () => areas ??= Promise.all([files.areas(), ...neighbours.map(({ path }) => loadTileAreas(import.meta.env.BASE_URL + path))]) };
}


export async function openExplorePage(configuration, cover, ads) {
  const { board, city, recovery, over, fixed, region: first, inCity } = readAddress(configuration);
  skyOver(city.id);
  const base = import.meta.env.BASE_URL + city.path, shelf = mapShelf(), files = regionFiles(base, shelf);
  const host = element('scene'), stage = document.querySelector('.stage'), trail = element('place-panel'), controls = document.querySelector('.tools');
  const status = element('walk-status'), stageNote = document.querySelector('.stage-note'), detail = element('close-view'), homeKey = element('go-home');
  const buttons = [...document.querySelectorAll('.modes button')], still = configuration.has('still');
  const chrome = !board && window.top === window && !still ? mountExploreChrome(stage, trail) : undefined;
  const weatherKeys = chrome && mountSkyKeys(trail);
  if (chrome) sourceHistory();
  else for (const part of document.querySelectorAll('.bar, .stage-title, #place-panel, .modes button')) part.inert = true;
  const { clock: firstClock, named } = openingLight(configuration);
  const day = dayClock({ stage, light: element('light'), clock: recovery?.clock ?? firstClock, named, still,
    flow() { map.renderer?.flow?.(day.sun(map.mode)); }, relight() { map.renderer?.light(day.sun(map.mode)); } });
  const upcoming = chrome ? nextStep(element('next'), element('next-course')) : Promise.resolve({});
  const overlay = mapOverlay(element('overlay'), () => false);
  const moving = movingCover(element('overlay'), [host, controls, document.querySelector('.modes'), homeKey, element('timeline')]);
  const lostTiles = lostTilesNotice(element('overlay'), () => map.renderer?.refetchTiles?.());
  const standing = wholeWait({ away: () => false, cover: () => moving(() => overlay.show('3D 지도 여는 중'), files.keeping), also: () => files.keeping, uncover: overlay.hide });
  const around = citiesAround(city, files);
  const preload = chrome && Promise.all([city.id === 'seoul' && openEvents(true).settle(), prepareMapAmbience().catch(console.error)]);
  dress({ overlay: element('overlay'), panel: document.querySelector('.panel-foot'), stageNote, status, chrome });
  if (chrome) courseLink(upcoming, element('course-now'), configuration.has('run'));
  const settled = fixed ? undefined : upcoming.then(step => {
    const spot = step.spot ?? step.spots?.[0];
    if (inCity(spot)) explore.titles.settle(regionFor(null, spot, city.regions));
  });
  const map = mapOpening({ host, files, places: { configuration, upcoming, aimed: over, inCity, augment: ownPlaces }, page: {
    settled, sun: view => day.sun(view), modules: next => mapModules(next, ads), region: () => explore.titles.region.id, goal: () => explore.guide.goalId,
    leaving: () => explore.changeView(), chosen: () => map.view().data?.places.landmarks[explore.stops.selected],
    wantsTiles: () => configuration.get('tiles') !== '0',
    needsTiles: next => board && next === '3d' && '남산 지도 조각 목록을 열지 못했습니다.',
    starting(next) {
      day.hide();
      controls.hidden = true;
      explore.stops.enable(false);
      buttons.forEach(button => button.setAttribute('aria-pressed', 'false'));
      if (!cover) overlay.show(next === '2d' ? '2D 지도 여는 중' : '3D 지도 여는 중');
    },
    forget() { explore.stops.drop(); explore.guide.reset(); },
    restored: place => explore.guide.keep(place),
    make(module, mount, { next, data, ring, signal, tiled, wide, index, opened, first, there, view }) {
      const { press } = explore, time = day.sun(next), at = there ?? over;
      const options = { city, region: explore.titles.region, pixelAds: module.pixelAds };
      if (wide) return module.makePixelScene(mount, data, press, { ...options, index, opened, neighbours: around.neighbours, at: at && map.frame().point(at[1], at[0]), visit: explore.visit });
      if (next === '2d') return module.makePixelScene(mount, withRing(data, ring ?? {}), press, options);
      lostTiles('');
      const { billboards, mapMarks, tourEditor, exploreView, exploreLife } = module;
      const tools = { rule, billboards, mapMarks, tourEditor, exploreView, exploreLife };
      if (!tiled) return module.makeMappedWorld(mount, data, press, signal, time, files.ring(explore.titles.region.id, data), undefined, tools);
      return module.makeMappedWorld(mount, data, press, signal, time, undefined, {
        index, region: opened, base, city, board, shelf, lost: lostTiles,
        recovery: first && recovery, view, at: at && map.frame().point(at[1], at[0]),
      }, tools);
    },
    prepare(candidate, { next, first, signal }) {
      candidate.light(day.sun(next));
      if (first) return Promise.all([preload, next === '3d' && files.keep(explore.titles.region.id, signal)]);
    },
    placed(candidate, { places: { landmarks } }) {
      if (explore.stops.selected >= 0) candidate.focus(landmarks[explore.stops.selected]);
      explore.stops.print(landmarks);
    },
    shown, whole: standing.whole, uncover: overlay.hide,
    opened(first) {
      if (first && recovery) {
        const { mapRecovery, ...state } = history.state;
        history.replaceState(state, '');
      }
    },
    handOver({ there, region }) { history.replaceState({ ...history.state, mapRecovery: { there, region, clock: day.now } }, ''); },
    failed(next, failure, error) { overlay.show(failure.title, next, failure); console.error(error); },
    ended(loading) {
      if (!loading) { cover?.close(); cover = undefined; }
      visits.resume();
    },
  } });
  const explore = openExplore({ city, region: first, chrome, stage, host, status, note: stageNote, heading: document.querySelector('.panel-head h2'), box: element('stops'), locate: element('locate'),
    map: { view: map.view, coords: map.coords, frame: map.frame, areas: files.areas, areasAround: around.areas, views: map.views, moveTo: map.moveTo, stand: map.stand, picked: () => undefined, fixed: board, offstage: () => false, busy: () => Boolean(map.loading), moving: () => map.moving,
      places: async id => { await settled; return files.places(id); }, streets: async () => { await settled; return files.scene(explore.titles.region.id); } },
    elsewhere(id) {
      if (id === explore.titles.region.id) return;
      const address = new URLSearchParams(regionAddress(location.search, id));
      address.set('view', map.mode ?? map.loading ?? '3d');
      openCity('?' + withClock(address, day.now));
    } });

  const lifetime = pageLifetime(() => explore.dispose(), () => map.leave(), () => chrome?.dispose(), overlay.hide, day.close, () => cover?.close(), () => weatherKeys?.dispose(),
    () => shelf.clear?.(), closePackWorkers, closeAudioContexts, () => mapBuffers.clear());
  window.__lqResources = () => ({
    mode: map.mode ?? null, battle: false, shelf: shelf.stats?.() ?? null, map: map.renderer?.resourceCounts?.() ?? null,
  });
  const visits = exploreNavigation({ map, explore, city, day, chrome, trail, homeKey, rename, ...lifetime });
  if (chrome) {
    const [{ mountAmbience }, { mountCities }] = await Promise.all([import('../sound/ambience.js'), import('../city-switch.js')]);
    if (lifetime.signal.aborted) return;
    mountAmbience(lifetime.signal);
    mountCities(import.meta.env.BASE_URL, lifetime.signal);
  }
  const next = board ? '3d' : configuration.get('view') ?? '3d';
  return map.choose(next);
  function rename() {
    const { title } = explore.titles.region;
    stage.setAttribute('aria-label', say('{NAME} 게임 지도', { NAME: placeName(title) }));
  }
  function modeForControls(view) {
    controls.hidden = false;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.mode === view));
    detail.hidden = board && view === '3d';
    weatherKeys?.show(view === '3d');
    day.show(view, false);
  }
  /** 새로 연 지도를 화면에 맞춘다. */
  function shown(candidate, { next, keep, first, tiled, wide, restoring, signal, data: { manifest, places: { landmarks } }, live }) {
    // 들어온 주소는 첫 화면에서 그대로 두고, 지도 종류를 바꾸면 주소에 적는다.
    const address = new URLSearchParams(location.search), view = board && next === '3d' ? 'board' : next;
    if (first && !board && selectArrival(address, city.id, explore, candidate, landmarks, next)) history.replaceState(history.state, '', '?' + address);
    if (!board && !visits.restoring && address.get('view') !== view) {
      address.set('view', view);
      history[first ? 'replaceState' : 'pushState'](history.state, '', '?' + address);
    }
    if (explore.stops.selected >= 0) explore.stops.mark(landmarks[explore.stops.selected]);
    else if (!board && live.mission && !restoring && !over) {
      explore.select(landmarks.indexOf(live.mission), false);
      candidate.detailView();
    }
    explore.guide.draw();
    // 구역 하나만 그리는 지도는 제목도 구역의 이름이다.
    if ((tiled || wide) && !board) explore.follow(candidate, signal);
    else explore.titles.show();
    host.classList.toggle('board', board && tiled);
    modeForControls(next);
    explore.stops.enable(true);
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === next)));
    host.dataset.revision = manifest.revision;
    host.dataset.mode = next;
    rename();
  }
}

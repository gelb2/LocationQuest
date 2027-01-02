// 정본: [렌더 객체와 장면의 책임](../../../design/GRAPHICS-RENDERING-CANON.md#렌더-객체와-장면의-책임) · [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) · [공용 지도와 두 모드](../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
import { closePackWorkers, readFormats } from '../pictures/pack.js';
import { graphicsChip, touch } from './picture-size.js';
import * as THREE from 'three';
import { mappedCamera } from './camera.js';
import { placeHeights } from './place-heights.js';
import { groundSampler } from '../mapped/spatial.js';
import { dayTimes } from '../mapped/day-time.js';
import { runFrames } from '../mapped/frame-loop.js';
import { say } from '../shared/copy/index.js';
import { buildScene } from './scene.js';
import { buildTileWorld } from './tile-world.js';
import { closePlanWorker, planHelper } from './plan-textures.js';
import { withRing } from '../mapped/load-scene.js';
import { tileFrame } from '../mapped/tile-index.js';
import { letLostGo, sceneLifetime, shortPasses, solidContext, useFirstVertex } from '../webgl-resources.js';
import { detailReach } from './detail-range.js';
import { drawRatio } from './draw-ratio.js';
import { onSeason } from './season.js';
import { onSky } from './sky-state.js';
import { shareFrame } from './frame-values.js';
import { readBeforeCompile } from './material-mirror.js';
import { closeStages, previewStages } from './stage-pick.js';
import { makeFlyover } from './flyover.js';
import { pictureOf, screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';
import { measuringHooks } from './map/bench.js';
import { buildingEditor } from './map/editor.js';
import { firstPicture } from './map/first-picture.js';
import { flightEntry } from './map/flight-entry.js';
import { flightTileWarmer } from './map/flight-tiles.js';
import { mapFlight } from './map/flight.js';
import { mapFrames } from './map/frames.js';
import { mapHover } from './map/hover.js';
import { pictureGate } from './map/gate.js';
import { mapLight, named } from './map/light.js';
import { mapPicture } from './map/picture.js';
import { mapPreparation } from './map/preparation.js';
import { placeShots } from './map/places.js';
import { measuredView } from './map/sample.js';
import { wholeView } from './map/whole-view.js';

/** 그림을 올릴 캔버스와 렌더러. 지도를 닫을 때 마지막에 놓는다. */
function openRenderer(stage, lifetime) {
  // The film draws the picture into its own targets; the canvas takes one pass without depth testing, so it has no depth buffer.
  let closing = false;
  const canvas = letLostGo(THREE.createCanvasElement(), () => { if (!closing) stage.dispatchEvent(new Event('lq:graphics-lost')); });
  const renderer = new THREE.WebGLRenderer({ canvas, context: solidContext(canvas, graphicsChip), antialias: false, depth: false, powerPreference: graphicsChip });
  lifetime.defer(() => {
    closing = true;
    try { renderer.dispose(); }
    finally {
      try {
        const gl = renderer.getContext();
        if (gl && !gl.isContextLost()) {
          gl.finish?.();
          renderer.forceContextLoss();
        }
      }
      finally {
        canvas.width = canvas.height = 0;
        canvas.remove();
      }
    }
  });
  return renderer;
}
function setUp(renderer) {
  renderer.setPixelRatio(drawRatio(...pictureOf(screenWidth(), screenHeight())));
  renderer.toneMapping = THREE.CustomToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.dataset.sayLabel = '3D 지형';
  renderer.domElement.setAttribute('aria-label', say('3D 지형'));
}

/** 장면과 땅을 만들고, 처음 보일 자리의 조각을 받는다. */
async function openWorld({ renderer, data, tiles, flyover, seat, reflection, lifetime, signal, time }) {
  const opening = data.manifest.focus ?? data.manifest.bounds, middle = [(opening[0] + opening[2]) / 2, (opening[1] + opening[3]) / 2];
  const settings = { reflection, lifetime, signal, time: named(time) };
  if (!tiles) {
    const ground = groundSampler(data.elevation);
    return { ground, world: await buildScene(renderer, data, { ...settings, ground }) };
  }
  const world = await buildTileWorld(renderer, { ...tiles, flyover, start: [middle[0], 0, middle[1]] }, { ...settings, guest: seat?.hooks });
  return { ground: world.ground, world, middle };
}
async function firstTiles({ world, heights, data, tiles, flyover, places, middle, start }) {
  world.places(data.places.landmarks);
  if (tiles.deferOpening) return;
  // A map opened again where it was left builds the tiles there first.
  const spot = data.places.landmarks.find(place => place.id === 'mission'), kept = tiles.view;
  const at = places.modelAt(spot) ?? spot?.point;
  const center = tiles.recovery ? tiles.at : at;
  const [x, z] = start?.at ?? (kept && [kept.target[0], kept.target[2]]) ?? center ?? tiles.at ?? middle;
  if (!flyover) await world.opening(new THREE.Vector3(x, 0, z), tiles.battle || (kept ? kept.close || Math.hypot(...kept.offset) < detailReach : Boolean(spot)), !tiles.battle && !tiles.board);
  // The places' heights come from the tiles now that the ground under them has arrived.
  heights.set(data.places.landmarks);
  performance.mark('첫 조각 준비');
}

/** `tiles` ({ index, region, base }) opens the map of the whole city around the region of `data`; without it the region alone opens.
 * `mode`는 조각 지도에 얹을 모드(battle/on-map/index.js)다. 지도는 모드를 가져오지 않고, 부르는 쪽이 넣어 준 것을 정한 자리에서만 부른다. */
export async function makeMappedWorld(stage, data, select, signal, time, ring, tiles, { mode, rule, billboards, mapMarks, tourEditor, exploreView, exploreLife } = {}) {
  // Width only shapes the framing. The device decides the drawing resolution once (draw-ratio.js), and nothing changes it while the map is open.
  const narrow = stage.clientWidth < 660, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = new URLSearchParams(location.search), measured = name => view.get('measure') === '1' ? view.get(name) : null;
  const reflection = !tiles?.board && view.get('reflection') !== 'sky', still = view.get('still') === '1';
  const lifetime = sceneLifetime(), renderer = openRenderer(stage, lifetime);
  try {
    useFirstVertex(renderer.getContext());
    if (touch) shortPasses(renderer);
    lifetime.defer(shareFrame(renderer).dispose);
    lifetime.defer(closePackWorkers);
    lifetime.defer(closePlanWorker);
    readBeforeCompile(renderer);
    readFormats(renderer);
    const seat = tiles && mode?.({ renderer, tiles, lifetime, signal, stage, reduced });
    setUp(renderer);
    const flyover = tiles?.flyover ? makeFlyover(tileFrame(tiles.index, tiles.region)) : undefined;
    flyover?.resize(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight));
    const { world, ground, middle } = await openWorld({ renderer, data, tiles, flyover, seat, reflection, lifetime, signal, time });
    signal?.throwIfAborted();
    performance.mark('지도 재질 준비');
    const minute = measured('flight-minute');
    const lit = flyover && minute !== null && /^\d+$/.test(minute) ? { ...time, minute: Number(minute) } : time;
    const deferred = tiles?.deferOpening;

    let guest;
    const riding = () => guest, gate = pictureGate(), sample = measuredView();
    if (deferred) gate.veil(true, 'opening');
    const places = placeShots({ data, tiles, world, ground, narrow, now: () => light.time });
    const start = seat?.first(world.frame), heights = tiles && placeHeights(ground, world.stands);
    if (tiles) await firstTiles({ world, heights, data, tiles, flyover, places, middle, start });

    // The camera stays over the region. Around it the map is drawn as far as the fog lets anything be seen.
    const cameras = mappedCamera(renderer.domElement, data.manifest.focus ?? data.manifest.bounds, {
      rule, narrow, reduced, ground, peak: data.elevation.heights.reduce((high, value) => Math.max(high, value), 0), free: Boolean(tiles), board: world.board, azimuth: view.has('azimuth') ? Number(view.get('azimuth')) : undefined,
      roofAt: places.space.topAt, shot: places.shot, changed() { gate.mark(); sample.reset(); },
      rising(share) { light.rise(share); places.leave(cameras.target); },
    });
    lifetime.defer(cameras.dispose);
    const { prepare, coveredQueue } = mapPreparation(gate, riding, () => flight.waiting);
    const boards = billboards({ renderer, world, tiles, signal, lifetime, prepare });
    const life = exploreLife?.({ world, tiles, lifetime });
    const seen = { get flying() { return flight.now ?? hover.now; }, get descent() { return flight.descentLight; }, get session() { return guest?.now; }, cameras, places, boards };
    const light = mapLight({ renderer, world, ground, gate, seen }, lit);
    // 계절이나 날씨를 바꾸면 빛을 다시 맞추고 붙들어 둔 그림을 버린다.
    const redress = () => light.set(light.time);
    lifetime.defer(onSeason(redress));
    lifetime.defer(onSky(redress));
    const warm = flightTileWarmer({ renderer, world, ground, prepare, signal, gate, mode: riding });
    const flight = mapFlight({ first: flyover, tiles, world, renderer, ground, gate, light, mode: riding }, warm);
    const hover = mapHover({ world, gate, light, boards, marks: { rest: () => marks?.rest() }, cameras });
    const picture = mapPicture({ renderer, world, stage, cameras, flight, hover, gate, mode: riding, boards, life, sample, places, reduced, still });
    const { resize } = picture;
    // 가려진 지도가 서기를 기다리는 동안에는 평면도 작업자 여럿이 조각을 나눠 그린다. 첫 화면으로 돌아온 메뉴에서는 기다리는 사람이 없어 하나로 잇는다.
    const help = planHelper(), veil = (on, by) => { gate.veil(on, by); help(gate.awaited); };
    lifetime.defer(() => help(false));
    const modeChanged = on => { picture.modeChanged(on); if (deferred && on) veil(false, 'opening'); };
    guest = seat?.join({ world, prepare, ground, gate, places, flight, hover, warm, cameras, boards, light, veil, modeChanged, hold: picture.hold, explored: () => picture.explored });
    if (tiles?.battle && guest) {
      await guest.open(start);
      cameras.release();
    }
    cameras.reset();
    if (!world.board && tiles?.at) cameras.moveTo(tiles.at);
    resize();
    // 먼 땅은 첫 그림이 부른다. 전투의 셰이더를 엮기 전에 장면에 있게 지도를 만들 때 받는다.
    const beyond = !deferred && !flyover && !guest?.now && world.receiveFar?.();
    // 비행하는 첫 화면도 로딩에서 광고까지 준비를 끝낸다. 빛을 먼저 맞춰야 광고 셰이더가 그릴 때와 같게 엮인다.
    if (boards.wanted) { light.relight(); await boards.open(field => guest?.advertise(field)); performance.mark('광고 준비'); }
    const opened = guest?.now;
    if (flyover) {
      cameras.release();
      light.relight();
      await world.warmFlight(flyover);
      world.approach(flight.focus());
    } else if (opened) {
      light.relight();
      // 화면을 그리는 시계(frame-loop.js)는 0초에서 시작한다. 준비할 때 페이지 시각을 넣으면 그 시각이 될 때까지 시선의 구멍과 앞길 받기가 멈춘다.
      world.update(0, opened.camera, reduced, opened.target, false, opened.view);
    }
    await beyond;
    if (!deferred) {
      const { camera: first } = flyover ?? opened ?? cameras;
      await firstPicture(renderer, world, first, undefined, work => previewStages(first, { battle: Boolean(opened), touch, alone: !tiles }, work));
    }
    if (opened) await guest.ready();
    signal?.throwIfAborted();
    stage.append(renderer.domElement);

    const marks = mapMarks?.({ stage, world, canvas: renderer.domElement, select, lifetime, heights, places, cameras, gate }, data.places.landmarks);
    lifetime.defer(gate.close);
    const frames = mapFrames({ world, tiles, cameras, flight, hover, warm, gate, light, picture, marks, mode: riding, reduced });
    // The surroundings are built in what is left of each frame, and not while the eye comes down to a place.
    ring?.then(found => {
      if (!found) closePlanWorker();
      if (!found || gate.closed) return;
      world.addRing(found, withRing(data, found));
      frames.grow();
    });
    if (tiles && view.get('editor') === '1') buildingEditor({ canvas: renderer.domElement, world, cameras, ground, topAt: places.space.topAt, gate, lifetime });
    if (tiles && view.get('editor') === 'tours') tourEditor?.({ canvas: renderer.domElement, world, cameras, ground, topAt: places.space.topAt, origin: data.manifest.originWgs84, tiles, marks, gate, lifetime });
    const listBuildings = () => world.buildings?.() ?? [];
    window.__buildings = listBuildings;
    lifetime.defer(() => {
      if (window.__buildings === listBuildings) delete window.__buildings;
    });
    const setLight = next => { light.set(next); sample.light(dayTimes[named(next)]); sample.label(); };
    if (view.get('measure') === '1') measuringHooks({ stage, renderer, world, data, tiles, ground, places, cameras, flight, light, boards, gate, sample, setLight, reflection, lifetime });
    // Any touch or key ends the flight at its goal.
    const land = () => cameras.land();
    for (const kind of ['pointerdown', 'wheel', 'keydown']) {
      addEventListener(kind, land, { capture: true, passive: true });
      lifetime.defer(() => removeEventListener(kind, land, { capture: true }));
    }
    const observer = new ResizeObserver(picture.sized);
    lifetime.defer(() => observer.disconnect());
    observer.observe(stage);
    lifetime.defer(runFrames(frames.frame, undefined, undefined, undefined, (error, retry) => {
      if (retry) stage.dispatchEvent(new CustomEvent('lq:frame-stalled', { detail: { retry, error } }));
    }));
    lifetime.defer(warm.dispose);
    const entry = flightEntry({ renderer, world, tiles, stage, ground, signal, gate, flight, warm, cameras, places, marks, boards, light, resize, mode: riding });
    return {
      /** 지도에 얹은 모드가 내준 함수. 얹지 않은 지도에는 없다. */
      mode: guest?.page,
      ...exploreView?.({ world, ground, cameras, places, marks, light, sample, gate, street: measured('street'), given: measured('eye')?.split(',').map(Number), still }),
      /** 보이는 조각이 모두 선 뒤에 끝난다. 구역 하나만 연 지도에는 없다. */
      whole: tiles && wholeView({ world, renderer, cameras, flight, warm, veil, schedule: coveredQueue, signal, mode: riding }),
      /** 끝내 받지 못한 조각만 지금 다시 받는다. 나아가는 상태는 `tiles.lost` 로 알린다. */
      refetchTiles: world.refetchTiles,
      snapshot() {
        const flying = flight.now;
        if (gate.suspended) return renderer.domElement;
        if (deferred && !guest?.now) return;
        if (flying) world.film.render(world.scene, flying.camera, performance.now() * .001, flying.target);
        else frames.redraw();
        return renderer.domElement;
      },
      /** 숨기는 지도는 보던 카메라의 가림과 단계의 이력을 놓는다. */
      suspend(on) { if (on) closeStages(world.scene, { touch }); gate.suspend(on); gate.mark(); },
      get flyingOver() { return Boolean(flight.now); },
      prepareFlightEntry: entry.prepare, leaveFlight: entry.leave, enterFlight: entry.enter, startFlight: flight.start, resumeFlight: flight.resume,
      tiled: Boolean(tiles),
      /** Where the camera looks on the ground, in the scene's metres. */
      looking() { const { x, z } = flight.now?.target ?? cameras.target; return [x, z]; },
      /** 그 자리의 물. 물이 아니거나 조각이 아직 없으면 undefined 다. */
      wet: world.wet,
      /** 그 자리에서 사람이 서는 높이. */
      height: (x, z) => world.travelAt(x, z),
      refresh: gate.mark,
      light: setLight, flow: light.move,
      resourceCounts() {
        const counts = world.count?.();
        return {
          tiles: counts?.tiles ?? 0,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          programs: renderer.info.programs?.length ?? 0,
          heldBytes: counts?.held,
          propBytes: counts?.propBytes,
        };
      },
      destroy: lifetime.close,
    };
  } catch (error) {
    try {
      lifetime.close();
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], '3D 지도를 열 수 없습니다.');
    }
    throw error;
  }
}

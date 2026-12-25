// 정본: [렌더 객체와 장면의 책임](../../../design/GRAPHICS-RENDERING-CANON.md#렌더-객체와-장면의-책임) · [거리별로 그리는 것](../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
import { readFormats } from '../pictures/pack.js';
import { graphicsChip, touch } from './picture-size.js';
import * as THREE from 'three';
import { makeBeacon } from './beacon.js';
import { placeHeights } from './place-heights.js';
import { prepareFlightDisplay } from './flight-display.js';
import { mappedCamera } from './camera.js';
import { groundSampler } from '../mapped/spatial.js';
import { dayTimes } from '../mapped/day-time.js';
import { modelPoint, shotsIn } from '../mapped/shots.js';
import { scenePoint } from '../mapped/live-places.js';
import { areaIndex } from '../mapped/area-index.js';
import { runFrames } from '../mapped/frame-loop.js';
import { makeMarkers } from './markers.js';
import { measureRendering } from '../render-measure.js';
import { balanceMapDusk, regionLight, sunLight } from '../lighting.js';
import { dayTimeOf } from '../sun-path.js';
import { arrivalSubjects, frameShot, lightShot, nearShot, sunReach } from './director.js';
import { frameBudget } from './frame-budget.js';
import { roadDeadline } from './tile-stream.js';
import { makeRouteLine } from './route-line.js';
import { buildScene } from './scene.js';
import { buildTileWorld } from './tile-world.js';
import { closePlanWorker } from './plan-textures.js';
import { withRing } from '../mapped/load-scene.js';
import { tileFrame } from '../mapped/tile-index.js';
import { letLostGo, sceneLifetime, shortPasses, useFirstVertex } from '../webgl-resources.js';
import { startEditorBridge } from './editor-bridge.js';
import { battleStart } from '../battle/entry.js';
import { drawRatio } from './draw-ratio.js';
import { shareFrame } from './frame-values.js';
import { operationStart, roadGrid } from '../battle/operation-plan.js';
import { unitLayer } from '../battle/host.js';
import { detailLayer, skywardLayer } from './detail-range.js';
import { whileLoading } from '../battle/loading.js';
import { startQueue } from '../battle/start-preparation.js';
import { landingFocus } from './landing-spots.js';
import { preparationNews } from './preparation-news.js';
import { checkedPreparation, descentMs, exploreLanding, flightDescent, makeFlyover, preparationQueue, waitForUploads } from './flyover.js';
import { flightLight, landingLight } from './flight-light.js';
import { skyAdsEnabled } from '../ads/enabled.js';
import { boxOf, pictureOf, screenHeight, screenWidth } from '../../../game-mode/src/landscape.js';

// Building the surroundings takes what the picture leaves of a 60 Hz frame (16.7 ms), short of a margin for the browser's own work.
// A late frame widens the margin; a run of frames on time narrows it, so each device finds what it can spare.
// At least 9 ms of every frame is left to the browser: its garbage collector keeps up with what building throws away.
const growMargin = { start: 9, least: 9, most: 12, late: 20, wider: 1.5, narrower: .5, run: 60 };

// A frame whose own work took longer than this many milliseconds has no room for the light of a running clock.
const roomy = 9;
const flightWork = 4;
/** 비행을 시작하기 전에는 로딩 화면뿐이라 한 장에 더 일한다. */
const loadingWork = 10;

async function firstFrame(renderer, world, camera, output) {
  return checkedPreparation(renderer, async () => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(world.film.picture);
    let compiling;
    try { compiling = world.compile(camera); }
    finally { renderer.setRenderTarget(before); }
    await compiling;
    if (camera.userData.seoulFlight) world.film.prepareExplore();
    world.beforePicture(camera);
    world.film.render(world.scene, camera, 0, camera.position, output);
  });
}

const nothing = new THREE.Object3D();
/** three.js는 그림자를 앞 그림의 조명 수로 그린다. 전투의 빛을 먼저 모아야 로딩에서 준비한 그림자 셰이더를 첫 그림부터 쓴다. */
const gatherLights = (renderer, world, camera) => { renderer.compile(nothing, camera, world.scene); };

/** 내려앉을 자리를 몇 초 앞의 비행으로 정하는지. */
const landingLead = 4;
/** `tiles` ({ index, region, base }) opens the map of the whole city around the region of `data`; without it the region alone opens. */
/** `time` is a named light (`dawn`, `day`, `dusk`, `night`) whose sun turns to the camera, or a clock `{ day, minute }` whose sun stands where it stands over Seoul. */
const named = time => typeof time === 'object' ? dayTimeOf(time) : time;

export async function makeMappedWorld(stage, data, select, signal, time, ring, tiles) {
  // Width only shapes the framing. The device decides the drawing resolution once (draw-ratio.js), and nothing changes it while the map is open.
  const narrow = stage.clientWidth < 660;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = new URLSearchParams(location.search);
  // 첫 로딩의 묶음이 오고 있으면 그 조각을 기다리는 준비를 멈춘 것으로 치지 않는다.
  const untilReady = (work, ...rest) => whileLoading(tiles?.shelf ? tiles.shelf.heard(work) : work, ...rest);
  const reflection = !tiles?.board && view.get('reflection') !== 'sky';
  let ground = tiles ? undefined : groundSampler(data.elevation), heights;
  // The film draws the picture into its own targets; the canvas takes one pass without depth testing, so it has no depth buffer.
  let closing = false;
  const canvas = letLostGo(THREE.createCanvasElement(), () => { if (!closing) stage.dispatchEvent(new Event('lq:graphics-lost')); });
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: graphicsChip });
  const lifetime = sceneLifetime();
  lifetime.defer(() => {
    closing = true;
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    renderer.domElement.remove();
  });

  try {
    useFirstVertex(renderer.getContext());
    if (touch) shortPasses(renderer);
    shareFrame(renderer);
    readFormats(renderer);
    // 전투 준비에서 일이 하나 끝날 때마다 기다리는 쪽에 알린다. 모형은 지도를 읽는 동안 먼저 만들기 시작한다.
    const news = preparationNews();
    let modelLoading;
    function prepareBattleModels() {
      if (view.has('debug') && view.get('parts') === '1') return;
      return modelLoading ??= import('../battle/unit-preparation.js').then(({ prepareUnits }) => {
        const models = prepareUnits(tiles.recovery?.start, renderer, news.tell);
        lifetime.defer(models.dispose);
        return models;
      });
    }
    if (tiles?.battle || tiles?.battleReady && (tiles.flyover || tiles.battleSoon)) prepareBattleModels()?.catch(() => {});
    // 지도를 짓는 동안 전투 코드와 효과음을 받아 푼다.
    if (tiles?.battleSoon) for (const early of [import('../battle/index.js'), import('../../../game-mode/src/audio/index.js')]) early.catch(() => {});
    renderer.setPixelRatio(drawRatio(...pictureOf(screenWidth(), screenHeight())));
    renderer.toneMapping = THREE.CustomToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.domElement.setAttribute('aria-label', '3D 지형');
    const opening = data.manifest.focus ?? data.manifest.bounds, middle = [(opening[0] + opening[2]) / 2, (opening[1] + opening[3]) / 2];
    let flyover = tiles?.flyover ? makeFlyover(tileFrame(tiles.index, tiles.region)) : undefined;
    flyover?.resize(Math.max(1, stage.clientWidth), Math.max(1, stage.clientHeight));
    const world = tiles
      ? await buildTileWorld(renderer, { ...tiles, flyover, start: [middle[0], 0, middle[1]] }, { reflection, lifetime, signal, time: named(time) })
      : await buildScene(renderer, data, { reflection, ground, lifetime, signal, time: named(time) });
    signal?.throwIfAborted();
    performance.mark('지도 재질 준비');
    const shots = shotsIn(data.manifest);
    // The registry pin and the model may lie on opposite sides of a tile edge.
    // Open and query the tile owning the named model, keeping the pin in place.
    const modelAt = place => tiles && modelPoint(world.frame, place);
    let flightTime, descent, landing, descentLight, suspended = false, primingDisplay = false;
    function flightFocus() {
      const focus = landingFocus(flyover, world.frame, tiles.index), spot = world.landingSpot ?? world.aimLanding(focus);
      if (spot) { focus.x = spot.x; focus.z = spot.z; }
      focus.y = ground(focus.x, focus.z);
      return focus;
    }
    let start = tiles?.battle && (tiles.recovery?.start ?? (tiles.operation
      ? operationStart(tiles.operation, tiles.index, tiles.region)
      : battleStart(world.frame, { ...tiles, center: tiles.at })));
    if (start && tiles.recovery?.start && tiles.recovery.region !== tiles.region) {
      const [dx, dz] = world.frame.shift(tiles.recovery.region), [x, z] = start.at;
      start = { ...start, at: [x + dx, z + dz] };
    }
    if (tiles) {
      ground = world.ground;
      world.places(data.places.landmarks);
      // A map opened again where it was left builds the tiles there first.
      const spot = data.places.landmarks.find(place => place.id === 'mission'), kept = tiles.view;
      const at = modelAt(spot) ?? spot?.point;
      const center = tiles.recovery ? tiles.at : at;
      const [x, z] = start?.at ?? (kept && [kept.target[0], kept.target[2]]) ?? center ?? tiles.at ?? middle;
      if (!flyover) await world.opening(new THREE.Vector3(x, 0, z), tiles.battle || (kept ? kept.close : Boolean(spot)));
      // The places' heights come from the tiles now that the ground under them has arrived.
      heights = placeHeights(ground, world.stands);
      heights.set(data.places.landmarks);
      performance.mark('첫 조각 준비');
    }
    const measured = name => view.get('measure') === '1' ? view.get(name) : null;
    const still = view.get('still') === '1', street = measured('street'), given = measured('eye')?.split(',').map(Number);

    let active, dirty = true, last = 0, close, measure;
    const flightMinute = measured('flight-minute');
    if (flyover && flightMinute !== null && /^\d+$/.test(flightMinute)) time = { ...time, minute: Number(flightMinute) };
    let flightStill = false;
    // While the clock runs: whether it has moved since the last picture, and the share of sun on the close view with where it is going.
    let turn = 0, resting = 0, worked = 0, flowing = false, casting = false, sunny = 1, sunnyNext = 1, lookedAt = -Infinity, easedAt = 0, movedAt = 0;
    let captionPlace = '전체', captionCamera = '전체', captionLight = '낮';
    const labelSample = () => measure?.setView([captionPlace, captionCamera, captionLight].join(' · '));
    const buildingAt = tiles ? undefined : areaIndex(data.structures.buildings);
    const space = {
      ground, surface: world.roadAt, wet: world.wet, leafAt: world.leafAt,
      // Tiles bring their posts and walls as they arrive.
      get posts() { return world.posts; }, get walls() { return world.walls; },
      topAt: tiles ? world.topAt : (x, z) => {
        const building = buildingAt(x, z);
        return building ? world.tops.get(building.id) ?? building.baseY + building.heightM : -Infinity;
      },
    };
    /** The stage seen from a tile, in its own metres. */
    const shifted = ([ox, oz]) => ({
      ground: (x, z) => ground(x + ox, z + oz), surface: (x, z) => world.roadAt(x + ox, z + oz), wet: (x, z) => world.wet(x + ox, z + oz),
      leafAt: (x, z) => world.leafAt(x + ox, z + oz), topAt: (x, z) => world.topAt(x + ox, z + oz),
      posts: world.posts.map(([x, z]) => [x - ox, z - oz]), walls: world.walls.map(path => path.map(([x, z]) => [x - ox, z - oz])),
    });
    // The camera stays over the region. Around it the map is drawn as far as the fog lets anything be seen.
    const cameras = mappedCamera(renderer.domElement, data.manifest.focus ?? data.manifest.bounds, {
      narrow, reduced, ground, peak: data.elevation.heights.reduce((high, value) => Math.max(high, value), 0), free: Boolean(tiles), board: world.board, azimuth: view.has('azimuth') ? Number(view.get('azimuth')) : undefined,
      roofAt: space.topAt,
      shot(place) {
        // On a map of tiles the subjects and their shots are worked out in the metres of the tile that holds the place.
        const focus = data.places.landmarks.find(item => item.id === active && item.point);
        const [px, pz] = modelAt(focus) ?? [place.x, place.z];
        const { subjects, offset: [ox, oz] } = tiles ? world.subjectsAt(px, pz) : { subjects: world.subjects, offset: [0, 0] };
        const stage = tiles ? shifted([ox, oz]) : space, x = px - ox, y = place.y, z = pz - oz;
        const here = shots.filter(({ point }) => Math.hypot(point[0] - place.x, point[1] - place.z) < 1);
        const near = arrivalSubjects(subjects, [x, z], here, focus);
        const found = near.map(item => nearShot(stage, item, { narrow, time })).filter(Boolean).sort((a, b) => b.score - a.score)[0];
        const shot = found && { ...found, zoom: near[0].zoom, eye: [found.eye[0] + ox, found.eye[1], found.eye[2] + oz], target: [found.target[0] + ox, found.target[1], found.target[2] + oz], subject: { kind: near[0].kind, name: near[0].name, number: near[0].number } };
        close = shot;
        return shot ?? { eye: frameShot(space, [place.x, y, place.z], { narrow }), target: [place.x, y, place.z] };
      },
      changed() { dirty = true; measure?.reset(); },
    });
    lifetime.defer(cameras.dispose);
    const renderSize = new THREE.Vector2();
    function resize() {
      const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
      cameras.resize(width, height);
      flyover?.resize(width, height);
      (battle ?? prepared)?.resize(width, height);
      renderer.getSize(renderSize);
      const [across, up] = pictureOf(width, height);
      if (across !== renderSize.x || up !== renderSize.y) {
        renderer.setPixelRatio(drawRatio(across, up));
        renderer.setSize(across, up, false);
      }
      world.film.resize(Boolean(battle));
    }
    let battle, prepared, modeSize, explored = false;
    // 출격 전 작전 화면에서 연 무장고. 그동안은 준비한 전투의 전차를 그린다.
    let armoryView;
    function applySize() {
      if (!modeSize) return;
      modeSize = undefined;
      resize();
    }
    const loadingQueue = preparationQueue(loadingWork), playingQueue = preparationQueue(flightWork, undefined, undefined, .25);
    let startingBattle = Boolean(tiles?.battle);
    const prepare = work => (startingBattle || flyover && flightTime === undefined ? loadingQueue : playingQueue)(work), step = news.telling(prepare);
    const battleSite = center => battleStart(world.frame, { ...tiles, center });
    const battleProfile = () => typeof time === 'object' ? sunLight(time) : regionLight(time);
    async function makeBattle(start) {
      const { openBattle } = await import('../battle/index.js');
      const models = await prepareBattleModels();
      return openBattle({ renderer, world, sun: world.sun, tiles, start, models, prepare: step, signal, initialLight: battleProfile(), flight: Boolean(flyover) });
    }
    if (tiles?.battle) {
      battle = prepared = await makeBattle(start);
      const session = battle;
      lifetime.defer(() => session.destroy());
      if (tiles.operation) prepared.deploy(tiles.operation);
      cameras.release();
    }
    cameras.reset();
    if (!world.board && tiles?.at) cameras.moveTo(tiles.at);
    resize();
    // 서울 지도의 하늘 광고와 지상 광고판(SKY-ADS-CANON.md): 켜졌을 때만 광고 모듈을 받아 모형·그림·자리·셰이더를 준비한다. 실패해도 지도는 연다.
    // 비행하는 첫 화면도 로딩에서 준비를 끝낸다. 빛을 먼저 맞춰야 광고 셰이더가 그릴 때와 같게 엮인다.
    let ads, lastGlow = 0;
    async function openAds() {
      try {
        const opened = await (await import('../ads/index.js')).prepareAds({ renderer, scene: world.scene, base: import.meta.env.BASE_URL, world, signal, slice: prepare });
        lifetime.defer(() => opened.dispose());
        opened.light(lastGlow);
        ads = opened;
        prepared?.advertise(ads.ground?.field);
      } catch (error) {
        if (signal?.aborted) throw error;
        console.error(error);
      }
    }
    const withAds = tiles && !world.board && skyAdsEnabled(tiles.city, view);
    if (withAds) { relight(); await openAds(); performance.mark('광고 준비'); }
    if (flyover) {
      cameras.release();
      relight();
      await world.warmFlight(flyover);
      world.approach(flightFocus());
    } else if (battle) {
      relight();
      // 화면을 그리는 시계(frame-loop.js)는 0초에서 시작한다. 준비할 때 페이지 시각을 넣으면 그 시각이 될 때까지 시선의 구멍과 앞길 받기가 멈춘다.
      world.update(0, battle.camera, reduced, battle.target, false, battle.view);
    }
    await firstFrame(renderer, world, flyover?.camera ?? battle?.camera ?? cameras.camera);
    if (battle) {
      await checkedPreparation(renderer, () => untilReady(async progress => {
        await battle.prepareGpu();
        await Promise.all([
          battle.prepareEntry(progress),
          world.prepareBattleView(battle.camera, battle.target, prepare, progress, battle.view.tank),
        ]);
        signal?.throwIfAborted();
        world.update(0, battle.camera, reduced, battle.target, false, battle.view);
        const output = world.film.warmTarget();
        try { await world.warmBattleScene(battle.camera, output, prepare, false, progress); }
        finally { output.dispose(); }
        await firstFrame(renderer, world, battle.camera);
        await waitForUploads(renderer.getContext(), signal, undefined, progress);
      }, signal));
      await world.settleMemory();
      startingBattle = false;
      battle.opened();
      gatherLights(renderer, world, battle.camera);
    }
    signal?.throwIfAborted();
    stage.append(renderer.domElement);

    const route = makeRouteLine(world.scene, world.travelAt);
    lifetime.defer(route.dispose);
    const beacon = makeBeacon(world.scene, world.roadAt);
    lifetime.defer(beacon.dispose);
    let markers = makeMarkers(stage, data.places.landmarks, select, renderer.domElement);
    lifetime.defer(() => markers.dispose());
    // The surroundings are built in what is left of each frame, and not while the eye comes down to a place.
    let closed = false, growing = true;
    lifetime.defer(() => { closed = true; });
    ring?.then(found => {
      if (!found) closePlanWorker();
      if (!found || closed) return;
      world.addRing(found, withRing(data, found));
      growing = true;
    });
    // The building editor (editor=1) picks buildings, tries draft settings and moves the camera; it lies in the page that holds this one.
    if (tiles && view.get('editor') === '1') {
      let picking = false;
      const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
      const bridge = startEditorBridge({ enabled: true, handlers: {
        pick: on => { picking = on; renderer.domElement.style.cursor = on ? 'crosshair' : ''; },
        draft: (key, settings, seq) => { if (!world.redraw(key, settings, seq)) bridge.drawn(key, seq, null); },
        look: (key, camera) => {
          const spot = world.buildingPoint?.(key);
          if (!spot || !camera) return;
          // `camera` is the photo's: bearing of the sight (north 0), distance away, eye height above the ground, height aimed at.
          const b = camera.bearing * Math.PI / 180, floor = ground(spot[0], spot[2]);
          const target = new THREE.Vector3(camera.target?.[0] ?? spot[0], floor + camera.aim, camera.target?.[2] ?? spot[2]);
          const eye = new THREE.Vector3(target.x - Math.sin(b) * camera.away, floor + camera.eye, target.z + Math.cos(b) * camera.away);
          cameras.focus({ point: [target.x, target.z], baseY: floor }, { target: target.toArray(), eye: eye.toArray(), exact: true });
          cameras.detailView?.();
          dirty = true;
        } } });
      world.onDrawn((key, seq, use) => { bridge.drawn(key, seq, use); dirty = true; });
      renderer.domElement.addEventListener('pointerdown', event => {
        if (!picking) return;
        const box = boxOf(renderer.domElement);
        pointer.set((event.clientX - box.left) / box.width * 2 - 1, -((event.clientY - box.top) / box.height * 2 - 1));
        ray.setFromCamera(pointer, cameras.camera);
        // Walk along the sight until it goes below the top of what stands there.
        for (let t = 1; t < 4000; t += 1.5) {
          const at = ray.ray.at(t, new THREE.Vector3()), top = space.topAt(at.x, at.z);
          if (at.y < top || at.y < ground(at.x, at.z)) {
            const found = world.buildingAt(at.x, at.z);
            if (found) { bridge.picked(found, [at.x, at.y, at.z], world.tileOf(found)); picking = false; event.stopPropagation(); }
            break;
          }
        }
      }, true);
      lifetime.defer(bridge.close);
    }
    const listBuildings = () => world.buildings?.() ?? [];
    window.__buildings = listBuildings;
    lifetime.defer(() => {
      if (window.__buildings === listBuildings) delete window.__buildings;
    });
    if (view.get('measure') === '1') {
      measure = measureRendering(stage, renderer, reflection ? '평면 반사' : '하늘 반사');
      // Measuring tools read the triangles of each mesh and where the camera is from here.
      window.__scene = world.scene;
      window.__timings = () => world.timings?.();
      window.__ads = () => ads;
      // Close-up inspection (tools/closeups.mjs): a place's scene point with its ground, the camera, the lens and the picture without the air and grade.
      window.__point = (latitude, longitude) => { const [x, z] = scenePoint(data.manifest, longitude, latitude); return [x, ground(x, z), z]; };
      // closeups has already checked the sight line. Use its eye even beyond the ordinary map's 34 m limit.
      window.__restore = ({ target, offset }) => {
        const [x, y, z] = target, eye = target.map((v, i) => v + offset[i]);
        cameras.focus({ point: [x, z], baseY: y - 2 }, { target, eye, exact: true });
        cameras.detailView();
        dirty = true;
      };
      window.__fov = degrees => cameras.lens(degrees);
      window.__subject = () => close?.subject ?? null;
      window.__post = on => { world.film.post(on); dirty = true; };
      // The sun at another minute of a day ({ day, minute }) without opening the map again; the shadow map follows it.
      if (tiles?.flyover) window.__flightPose = seconds => {
        if (!flyover) return;
        flightStill = seconds !== null;
        if (flightStill) flyover.at(seconds);
        dirty = true;
      };
      window.__clock = clock => { time = clock; relight(); captionLight = dayTimes[named(time)]; labelSample(); dirty = true; };
      // A camera as `view()` gives it ({ close, target, offset, zoom }), for pictures framed like another map's. `width` in metres sets the zoom from above.
      window.__look = ({ width, ...state }) => {
        if (width) state.zoom = (cameras.camera.right - cameras.camera.left) / width;
        cameras.restore(state); relight(); dirty = true;
      };
      window.__ground = (x, z) => ground(x, z);
      // The first solid thing on the line from the eye toward the target: its distance and name, or null when the line is open.
      const sight = new THREE.Raycaster(), from = new THREE.Vector3(), to = new THREE.Vector3();
      const pieceBox = new THREE.Box3(), pieceMatrix = new THREE.Matrix4(), pieceHit = new THREE.Vector3();
      window.__blocked = (eye, target) => {
        from.set(...eye); to.set(...target).sub(from);
        const far = to.length();
        sight.set(from, to.normalize()); sight.far = far;
        // Some batched and instanced parts of the map cannot be ray-tested; they are skipped rather than stopping the test.
        const hits = [];
        world.scene.traverseVisible(object => {
          if (!object.isMesh || object.material?.transparent || !object.geometry?.attributes?.position) return;
          // A shell seen from inside (a landmark's eave, a canopy) faces away from the eye; both faces count.
          const materials = [object.material].flat(), sides = materials.map(material => material?.side);
          for (const material of materials) if (material) material.side = THREE.DoubleSide;
          let tested = false;
          try { sight.intersectObject(object, false, hits); tested = true; } catch { /* tested by boxes below */ }
          // Batched parts that cannot be ray-tested are tested on each piece's box.
          if (!tested && object.isBatchedMesh) {
            for (let i = 0; i < object.instanceCount; i++) {
              let piece;
              try { piece = object.getGeometryIdAt(i); } catch { continue; }
              if (piece < 0 || !object.getBoundingBoxAt(piece, pieceBox)) continue;
              object.getMatrixAt(i, pieceMatrix);
              pieceBox.applyMatrix4(pieceMatrix.premultiply(object.matrixWorld));
              const point = sight.ray.intersectBox(pieceBox, pieceHit);
              if (point) { const distance = point.distanceTo(from); if (distance <= far) hits.push({ distance, object }); }
            }
          }
          materials.forEach((material, i) => { if (material) material.side = sides[i]; });
        });
        const hit = hits.sort((a, b) => a.distance - b.distance)[0];
        // Roofs, tree crowns and recorded walls (the city wall among them) are also tested on the map's own height plans, which every tile fills.
        let plan = Infinity;
        for (let part = .02; part < 1; part += .02) {
          const x = eye[0] + (target[0] - eye[0]) * part, y = eye[1] + (target[1] - eye[1]) * part, z = eye[2] + (target[2] - eye[2]) * part;
          if (y < space.topAt(x, z) || y < (space.leafAt?.(x, z) ?? -Infinity) || y < ground(x, z) - .3) { plan = far * part; break; }
        }
        for (const path of space.walls ?? []) for (let i = 1; i < path.length; i++) {
          const [ax, az] = path[i - 1], [bx, bz] = path[i], dx = target[0] - eye[0], dz = target[2] - eye[2], ex = bx - ax, ez = bz - az, d = dx * ez - dz * ex;
          if (Math.abs(d) < 1e-9) continue;
          const t = ((ax - eye[0]) * ez - (az - eye[2]) * ex) / d, u = ((ax - eye[0]) * dz - (az - eye[2]) * dx) / d;
          if (t > 0 && t < 1 && u >= 0 && u <= 1 && eye[1] + (target[1] - eye[1]) * t < ground(eye[0] + dx * t, eye[2] + dz * t) + 3.2) plan = Math.min(plan, far * t);
        }
        const near = Math.min(hit?.distance ?? Infinity, plan);
        return near < Infinity ? { away: near, of: far, name: near === hit?.distance ? hit.object.name || hit.object.parent?.name || '' : 'plan' } : null;
      };
      window.__view = () => ({ position: cameras.camera.position.toArray(), target: cameras.target.toArray(), zoom: cameras.camera.zoom, ...world.count?.() });
      labelSample();
      lifetime.defer(measure.destroy);
    }
    // Any touch or key ends the flight at its goal.
    const land = () => cameras.land();
    for (const kind of ['pointerdown', 'wheel', 'keydown']) {
      addEventListener(kind, land, { capture: true, passive: true });
      lifetime.defer(() => removeEventListener(kind, land, { capture: true }));
    }
    const observer = new ResizeObserver(resize);
    lifetime.defer(() => observer.disconnect());
    observer.observe(stage);

    // 탐색에서 느려지면 효과만 차례로 낮춘다. 해상도는 그대로다.
    const budget = frameBudget(['reflection', 'mirror', 'air', 'samples', 'shadow'].map(step => on => { world.lower(step, on); modeSize = dirty = true; }));
    let margin = growMargin.start, onTime = 0, previous, waited = 0, warmWait = 0;
    let operationPreview, lockedFlight, nearbyFlight, nearbyFlightTile, nextFlightPrep = 0, landingScout, battleLoading, veiledAt;
    function drawFlight(now) {
      world.fly(flyover.camera, flyover.target, now / 1000);
      world.film.render(world.scene, flyover.camera, 0, flyover.target);
      dirty = false;
    }
    lifetime.defer(runFrames(now => {
      if (suspended || primingDisplay) return;
      if (armoryView) {
        const { camera, target, view } = armoryView;
        armoryView.armory.frame(now);
        world.update(now * .001, camera, reduced, target, false, view);
        world.film.render(world.scene, camera, 0, target);
        return;
      }
      if (flyover) {
        const began = performance.now();
        if (landing) {
          const { camera, target } = flyover;
          const finished = descent?.step(now, began);
          if (descent) relight(true);
          world.fly(camera, target, now / 1000, true, descent ? descent.destination : target);
          // The shadow map is filled again at the handoff, after the descent.
          const shadows = renderer.shadowMap.needsUpdate;
          renderer.shadowMap.needsUpdate = false;
          world.film.render(world.scene, camera, 0, target);
          renderer.shadowMap.needsUpdate = shadows;
          if (finished) { descent.done(); descent = undefined; }
          return;
        }
        // 로딩 막이 덮은 동안에는 보이지 않는 비행을 그리지 않는다. 조각은 계속 만든다.
        if (veiledAt === undefined && (dirty || flightTime !== undefined)) {
          if (flightTime !== undefined) {
            if (flightTime < 0) {
              flightTime = now;
              performance.mark('서울 비행 시작');
            }
            if (!flightStill) {
              const seconds = (now - flightTime) / 1000;
              flyover.at(seconds);
              if (!lockedFlight && !operationPreview) world.streamFlight(seconds, began + 3);
            }
          }
          drawFlight(now);
        }
        if (!lockedFlight && !operationPreview && now >= nextFlightPrep) {
          if (flightTime > 0 && !flightStill) {
            // 다음 자리를 짓는 동안 비행이 나아가므로 조금 앞을 겨눈다.
            landingScout ??= makeFlyover(world.frame);
            landingScout.at((now - flightTime) / 1000 + landingLead);
            world.aimLanding(landingFocus(landingScout, world.frame, tiles.index));
          }
          nearbyFlight = flightFocus();
          const [x, z] = world.frame.middle(world.nextLandingTile() ?? world.frame.at(nearbyFlight.x, nearbyFlight.z));
          nearbyFlightTile = world.approach({ x, z });
          nextFlightPrep = now + 500;
        }
        if (!settlingFlight && !flightWarming && !primingBattle) world.prepareFlight(Math.min(began + 13, performance.now() + (flightTime === undefined ? loadingWork : flightWork)));
        if (!lockedFlight && !flightWarming && (!battleLoading || prepared)) {
          const id = operationPreview
            ? operationPreviewTiles.find(id => {
              const tile = world.flightReady(id);
              return tile && !tile.flightWarmed;
            })
            : nearbyFlightTile;
          (warmFlightTile(id) ?? (operationPreview ? undefined : warmFlightTile(world.nextFlightTile())))?.catch(console.error);
        }
        return;
      }
      battle?.trace?.frame(now);
      const began = performance.now(), gap = previous === undefined ? 0 : now - previous;
      previous = now;
      // The light of a running clock and a square of its shadow map take turns. After a frame that was late or left little to spare both wait, seven frames at most.
      const full = (gap > growMargin.late || worked > roomy) && ++resting < 8;
      if (!full) { resting = 0; turn++; }
      if (flowing && !full && turn % 2) flow();
      casting = !full && turn % 2 === 0;
      if (battle) battle.step(now);
      else cameras.update(now);
      // Water, cars and people move, so every frame is drawn unless motion is reduced.
      if (veiledAt === undefined && (dirty || !reduced || battle?.redraw)) draw(now);
      worked = performance.now() - began;
      if ((growing || tiles) && !cameras.flying && !flightWarming) {
        if (gap > growMargin.late) [margin, onTime] = [Math.min(growMargin.most, margin + growMargin.wider), 0];
        else if (++onTime >= growMargin.run) [margin, onTime] = [Math.max(growMargin.least, margin - growMargin.narrower), 0];
        // Under sustained load, keep the next road moving forward one short step at a time.
        const now = performance.now(), until = began + 16.7 - margin, spare = now < until;
        const maxWait = battle ? 3 : growMargin.run / 2;
        waited = spare ? 0 : waited + 1;
        const deadline = roadDeadline(now, until, waited, battle && world.roadPending);
        growing = world.grow(deadline, waited >= maxWait);
        if (waited >= maxWait || deadline > until) waited = 0;
        dirty = true;
      }
      // 바쁜 프레임이 이어져도 조각과 거리 세부가 숨은 상태로 남지 않게 한다.
      if (tiles?.flyover && !flightWarming && (performance.now() - began < roomy || ++warmWait >= (battle ? 4 : growMargin.run / 2))) {
        warmWait = 0;
        const camera = battle?.camera ?? cameras.camera;
        (warmFlightTile(world.nextFlightTile(), camera) ?? warmFlightPart(camera))?.catch(console.error);
      }
    }, undefined, undefined, undefined, (error, retry) => {
      if (retry) stage.dispatchEvent(new CustomEvent('lq:frame-stalled', { detail: { retry, error } }));
    }));
    /** 고른 장소의 조각이 늦게 섰다. 표지를 새 땅에 놓고, 아직 그 자리를 위에서 보고 있으면 화면 가운데로 다시 맞춘다. */
    function raised(place, rise) {
      dirty = true;
      if (place.id !== active || place.live) return;
      beacon.show(place.point);
      const { camera, target } = cameras;
      if (Math.abs(rise) > 3 && !camera.isPerspectiveCamera && target.x === place.point[0] && target.z === place.point[1]) cameras.focus(place);
    }
    function draw(now) {
      applySize();
      explored ||= !battle;
      const camera = battle?.camera ?? cameras.camera, target = battle?.target ?? cameras.target;
      const weaving = world.update(now * .001, camera, reduced, target, casting, battle?.view);
      if (!battle) route.follow(camera);
      route.draw(!battle);
      const near = !battle && close && camera.isPerspectiveCamera;
      if (!battle && !flyover) heights?.settle(raised);
      beacon.draw(battle || near || still);
      beacon.tick(reduced ? 1.9 : now * .001);
      measure?.before();
      world.beforePicture(camera);
      if (!flyover) ads?.update(now, camera, reduced, battle?.held);
      const trace = battle?.trace;
      trace?.cost('tileCompile', performance.now() - world.wove);
      const filmAt = trace && performance.now();
      trace?.beginGpu();
      battle?.drawn.begin();
      try { world.film.render(world.scene, camera, now * .001, target); }
      finally { battle?.drawn.end(); trace?.endGpu(); trace?.cost('film', filmAt); }
      const gunAt = trace && performance.now();
      battle?.picture();
      trace?.cost('gunCamera', gunAt);
      if (!flyover) ads?.measure(now, camera, world.film.picture.depthTexture);
      if (!battle) markers.draw(camera, active, near);
      measure?.after(now);
      dirty = weaving;
      if (!battle && !world.board && last && !reduced) budget.frame(now - last);
      last = now;
    }
    /** The sun that the edge of a building uncovers or hides changes the opening of the lens over a third of a second, and is looked up four times a second. */
    function easedReach(stage, eye, along, sun) {
      const now = performance.now();
      if (now - lookedAt > 250) { sunnyNext = sunReach(stage, eye, along, sun); lookedAt = now; }
      sunny += (sunnyNext - sunny) * Math.min(1, (now - easedAt) / 330);
      easedAt = now;
      return sunny;
    }
    function flow() {
      // The shadow map, the mirrored sky and the lens catch up for a moment after the clock stops.
      flowing = performance.now() - movedAt < 900;
      relight(true);
      dirty = true;
    }
    /** 가까이 보려고 숨긴 나무·차·소품을 다시 보인다. 숨긴 것이 없으면 조각을 훑지 않는다. */
    function showAll(target) {
      if (!close) return;
      close = undefined;
      world.keepClear(undefined, target);
    }
    function relight(moving = false) {
      const { camera, target } = flyover ?? battle ?? cameras;
      if (!moving && !flyover && !battle) world.keepClear(close && camera.isPerspectiveCamera ? camera.position : undefined, target);
      const profile = flyover ? descentLight ? landingLight(flightLight(time), descentLight.landed(), descentLight.part) : flightLight(time) : camera.userData.mapAerial ? sunLight(time, { above: true }) : battle ? battleProfile() : camera.isPerspectiveCamera ? lightShot(space, time, camera.position.toArray(), target.toArray(), close?.sun, moving ? easedReach : undefined) : typeof time === 'object' ? sunLight(time, { above: true }) : regionLight(time, { above: true });
      if (!flyover) balanceMapDusk(profile);
      profile.flowing = moving;
      if (!moving) { sunny = sunnyNext = profile.lit ?? 1; easedAt = performance.now(); }
      if (world.board) {
        // By day, fill the shaded slopes without the continuous map's distance haze.
        const toward = (value, day) => value + (day - value) * profile.full;
        profile.sky.intensity = toward(profile.sky.intensity, 1.35);
        profile.sky.reflect = toward(profile.sky.reflect, .42);
        profile.sun.intensity = toward(profile.sun.intensity, 5.4);
      }
      if (suspended && renderer.getContext().isContextLost()) return;
      world.light(named(time), profile, ground(target.x, target.z));
      lastGlow = profile.glow;
      ads?.light(lastGlow);
      battle?.light(profile);
    }
    const balanced = profile => { balanceMapDusk(profile); return profile; };
    /** `landed` gives the light where the camera lands; `reach` is how far this part of the way down goes towards it. */
    function descend(end, focus, duration, first, landed, reach = 1) {
      const { camera, target } = flyover;
      landing = true;
      camera.userData.mapAerial = true;
      const interpolate = flightDescent(camera, target, end, focus, duration);
      const began = descentLight?.part ?? 0;
      let start, wallStart;
      return new Promise(done => { descent = { destination: first ? undefined : focus, step(now, wall) {
        if (start === undefined) {
          start = now;
          wallStart = wall;
          if (first) performance.mark('서울 하강 시작');
        }
        const elapsed = Math.min(now - start, wall - wallStart), way = Math.min(1, elapsed / (duration ?? descentMs));
        descentLight = { landed, part: began + (reach - began) * way * way * (3 - 2 * way) };
        return interpolate(elapsed);
      }, done }; });
    }
    let flightOutput, operationPreviewTiles = [], flightWarming, settlingFlight, primingBattle;
    lifetime.defer(() => flightOutput?.dispose());
    function warmFlightTile(id, source = flyover.camera) {
      const tile = world.flightReady(id);
      if (!tile || tile.flightWarmed) return;
      flightOutput ??= world.film.warmTarget();
      const camera = source.clone();
      camera.userData.flightPreparation = true;
      const [x, z] = tile.offset, y = ground(x, z);
      camera.position.set(x, y + world.frame.size * 2 / Math.min(1, camera.aspect), z + 1);
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
      flightWarming = world.warmFlightTile(tile, camera, flightOutput, prepare).finally(() => { flightWarming = undefined; });
      return flightWarming;
    }
    function warmFlightPart(camera) {
      flightOutput ??= world.film.warmTarget();
      return flightWarming = world.nextFlightPart(camera, flightOutput, prepare)?.finally(() => { flightWarming = undefined; });
    }
    async function prepareFlightTile(focus) {
      const id = world.approach(focus);
      for (;;) {
        signal?.throwIfAborted();
        if (closed) throw new DOMException('지도 준비 중단', 'AbortError');
        if (flightWarming) await flightWarming;
        const tile = world.flightReady(id, true);
        if (tile?.flightWarmed) {
          await prepared?.prepareMiniMap(tile);
          break;
        }
        const warm = warmFlightTile(id);
        if (warm) await warm;
        else await new Promise(resolve => setTimeout(resolve, 32));
      }
    }
    async function beforeDescent(focus, enteringBattle = false) {
      if (!enteringBattle) {
        await prepareFlightTile(focus);
        return finishFlightUploads();
      }
      const ids = world.reserveLandingView(focus);
      try {
        for (const id of ids) {
          const [x, z] = world.frame.middle(id);
          await prepareFlightTile({ x, z });
        }
        world.approach(focus);
        await finishFlightUploads();
        const ready = ids.filter(id => world.flightReady(id, true)?.flightWarmed);
        if (ready.length !== ids.length) throw new Error('출발지 주변 지도를 준비하지 못했습니다.');
        performance.mark('서울 출발지 준비 완료', { detail: { tiles: ready } });
      } finally { world.reserveLandingView(); }
    }
    // Let Metal finish the submitted uploads while the map is still flying.
    async function finishFlightUploads(waiting) {
      settlingFlight = true;
      try {
        await waitForUploads(renderer.getContext(), signal, undefined, waiting);
      } finally {
        settlingFlight = false;
      }
    }
    /** 전투에서 탐색으로 돌아갈 때의 시점. 달리던 방향을 지키고 앞줄 지붕 위로 올린다. */
    function returnView() {
      const point = battle.point;
      const offset = battle.camera.position.clone().sub(battle.target);
      const yaw = Math.atan2(offset.x, offset.z);
      const target = new THREE.Vector3(point[0], ground(...point), point[1]);
      const eye = new THREE.PerspectiveCamera(53, battle.camera.aspect, .8, 9500);
      const x = Math.sin(yaw), z = Math.cos(yaw);
      let reach = 160, above = 240;
      for (let metres = 12; metres <= reach; metres += 4) {
        const dx = target.x + x * metres, dz = target.z + z * metres;
        const slope = (Math.max(ground(dx, dz), space.topAt(dx, dz)) + 6 - target.y) / metres;
        if (slope * reach > 360) reach = Math.max(12, Math.min(reach, 360 / slope));
        above = Math.max(above, Math.min(360, slope * reach));
      }
      eye.position.copy(target).add(new THREE.Vector3(reach * x, above, reach * z));
      return { eye, target };
    }
    /** 로딩 막이 덮은 동안 지도를 그리지 않고, 걷히면 비행을 멈춘 자리에서 잇는다. */
    function veil(on) {
      if (on) veiledAt ??= performance.now();
      else if (veiledAt !== undefined) {
        if (flightTime > 0) flightTime += performance.now() - veiledAt;
        veiledAt = undefined;
        dirty = true;
      }
    }
    async function warmBehindCover(start, cover) {
      if (cover) veil(true);
      try { await warmBattle(start, cover); }
      finally { veil(false); }
    }
    /** `ear`는 준비에서 일이 하나 끝날 때마다 불린다. 다른 쪽이 먼저 시작한 준비여도 지금부터 듣는다. */
    function warmBattle(start, cover, ear) {
      battleLoading ??= (async () => {
        // 첫 화면을 거치지 않고 주소로 연 지도는 로딩 막 뒤에서 전투를 만든다. 그동안 로딩의 작업 몫을 쓴다.
        const covered = Boolean(cover), loading = startingBattle;
        if (covered) startingBattle = true;
        try {
        const session = await makeBattle(start);
        performance.mark('전투 물체 준비');
        let output;
        try {
          cover?.until?.throwIfAborted();
          output = world.film.warmTarget();
          session.resize(stage.clientWidth, stage.clientHeight);
          if (flyover) {
            if (flightWarming) await flightWarming;
            news.tell();
            primingBattle = true;
            try {
              await world.warmBattleScene(session.camera, output, step, true);
              if (flightTime === undefined) {
                await firstFrame(renderer, world, session.camera, output);
                news.tell();
                await firstFrame(renderer, world, flyover.camera);
                news.tell();
              }
            }
            finally { primingBattle = false; }
          } else await firstFrame(renderer, world, session.camera, output);
          await session.prepareGpu();
          performance.mark('전투 셰이더 준비');
          news.tell();
          if (!flyover || covered) {
            await untilReady(progress => session.prepareEntry((key, count) => { progress(); news.tell(); cover?.count?.(key, count); }), cover?.until ?? signal);
            await waitForUploads(renderer.getContext(), signal, undefined, news.tell);
          }
          session.opened(false);
          lifetime.defer(() => session.destroy());
          prepared = session;
        } catch (error) {
          session.destroy();
          throw error;
        } finally { output?.dispose(); }
        } finally { if (!cover?.until?.aborted) startingBattle = loading; } // 제한에 걸려 멈춘 준비는 늦게 끝나도 로딩 몫을 되살리지 않는다.
      })().catch(error => { battleLoading = undefined; throw error; });
      return news.hear(battleLoading, ear);
    }
    /** 지금 자리의 전투를 보이지 않는 곳에 한 번 그려, 투입한 첫 그림에서 셰이더와 GPU 자료를 기다리지 않게 한다. */
    async function warmStaged(onProgress, until) {
      await checkedPreparation(renderer, () => untilReady(async progress => {
        const next = () => { progress(); onProgress?.(); };
        const tile = await world.prepareBattleView(prepared.camera, prepared.target, prepare, next, prepared.view.tank, until, Boolean(until));
        if (tile) await prepared.prepareMiniMap(tile);
        const output = world.film.warmTarget();
        try {
          // 공용 지도의 현재 화면에는 숨긴 채 전투 때 켜질 조명을 모은다.
          prepared.previewLights(true);
          let warming;
          try { warming = world.warmBattleScene(prepared.camera, output, prepare, false, next); }
          finally { prepared.previewLights(false); }
          await warming;
          world.film.prepareBattle();
          await waitForUploads(renderer.getContext(), signal, undefined, next);
          // 전투 시점의 그림 전체를 보이지 않는 곳에 한 번 그린다. 물체마다 삼각형 하나만 그려 보면 투입한 첫 그림에서 GPU를 기다린다.
          await prepare(() => {
            prepared.previewLights(true);
            try { world.film.render(world.scene, prepared.camera, 0, prepared.target, output); }
            finally { prepared.previewLights(false); }
          });
          await waitForUploads(renderer.getContext(), signal, undefined, next);
        } finally { output.dispose(); }
      }, signal));
    }
    let entryLoading, entryAssets;
    function prepareFlightEntry(onPhase, operationPromise) {
      if (!flyover || closed) throw new Error('서울 비행을 준비할 수 없습니다.');
      return entryLoading ??= checkedPreparation(renderer, () => untilReady(async progress => {
        const phase = (name, counts) => { progress(); onPhase?.(name, counts); };
        const together = tiles.battleReady;
        phase(together ? 'battle' : 'map');
        const focus = lockedFlight = flightFocus(), start = together && battleSite();
        const four = (world.landingSpot?.ids ?? []).map(id => { const [x, z] = world.frame.middle(id); return { x, z }; });
        const points = [focus, ...four, start && { x: start.at[0], z: start.at[1] }].filter(Boolean);
        try {
          world.reserveFlightView(points);
          const [operation] = await Promise.all([operationPromise ?? import('../battle/operation.js'), prepared || together && warmBattle(start, undefined, progress)]);
          signal?.throwIfAborted();
          entryAssets ??= prepared?.prepareEntry(phase);
          // 조각은 다른 곳을 살펴보는 동안 닫힐 수 있어 비행을 다시 시작할 때도 확인한다.
          const ids = world.reserveFlightView(points, together && operation?.origin && previewPoint(operation.origin), operation?.defaults);
          const geometry = async () => {
            for (const id of ids) {
              const [x, z] = world.frame.middle(id);
              await prepareFlightTile({ x, z });
              progress();
            }
          };
          await Promise.all([entryAssets, geometry(), world.launchReady(), world.receiveFlight({ progress })]);
          phase('scene');
          world.approach(focus);
          world.fly(flyover.camera, flyover.target, 0);
          if (prepared) {
            await world.prepareBattleDetails(prepared.view.tank, prepare, progress);
            if (operation?.origin) await world.prepareBattleDetails(previewPoint(operation.origin), prepare, progress);
            await world.prepareBattlePlans(prepared.camera, prepared.target, prepare, progress, operation?.origin && previewPoint(operation.origin));
            prepared.previewLights(true);
            try { await world.warmBattleScene(prepared.camera, flightOutput, prepare, false, progress); }
            finally { prepared.previewLights(false); }
          }
          // 지상에서만 쓰는 수면 반사와 그림자도 실제 착지 구도로 한 번 그린다.
          const preview = flyover.camera.clone();
          focus.y = ground(focus.x, focus.z);
          const end = exploreLanding(preview, flyover.target, focus);
          delete preview.userData.seoulFlight;
          preview.userData.mapAerial = true;
          preview.position.copy(end.position);
          preview.fov = end.fov;
          preview.lookAt(focus);
          preview.updateProjectionMatrix();
          settlingFlight = true;
          try {
            world.fly(preview, focus, 0, true);
            await firstFrame(renderer, world, preview, flightOutput);
          } finally {
            world.fly(flyover.camera, flyover.target, 0);
            settlingFlight = false;
          }
          phase('gpu');
          if (prepared) world.film.prepareBattle();
          await firstFrame(renderer, world, flyover.camera);
          primingDisplay = true;
          try {
            const frames = await prepareFlightDisplay(drawFlight, () => finishFlightUploads(progress), signal);
            performance.mark('서울 비행 화면 제출', { detail: { frames } });
          } finally {
            primingDisplay = false;
          }
          await world.settleMemory();
          performance.mark('서울 진입 준비 완료', { detail: { tiles: ids } });
        } finally {
          world.reserveFlightView();
          lockedFlight = undefined;
        }
      }, signal));
    }
    function previewPoint(at) {
      const [dx, dz] = roadGrid(tiles.index, tiles.region);
      return new THREE.Vector3(at[0] + dx, 0, at[1] + dz);
    }
    const starts = startQueue(prepareStart);
    signal?.addEventListener('abort', starts.stop, { once: true });
    /** 고른 출발지를 짓기 시작하고, 투입할 때 할 준비까지 마치면 끝난다. 다른 곳을 고르거나 작전 화면을 닫으면 그만둔다. */
    function startPreview(at, progress = () => {}) {
      if (!tiles?.battleReady || landing || closed) return;
      operationPreview = previewPoint(at);
      const { x, z } = operationPreview;
      world.approach(operationPreview);
      if (flyover) operationPreviewTiles = world.reserveLandingView(operationPreview);
      const start = { at: [x, z], yaw: Math.PI };
      if (!prepared) warmBattle(start).catch(() => {});
      return starts.begin(start, operationPreview, progress);
    }
    async function prepareStart(until, start, spot, progress) {
      if (!prepared) await warmBattle(start);
      if (!flyover) {
        await world.prepareBattle(start.at, progress, until);
        until.throwIfAborted();
        prepared.position(start, cameras.state);
        await warmStaged();
        return;
      }
      for (;;) {
        until.throwIfAborted();
        const built = operationPreviewTiles.map(id => world.flightReady(id, true)).filter(tile => tile?.flightWarmed);
        progress(built.length / operationPreviewTiles.length);
        if (built.length === operationPreviewTiles.length) {
          for (const tile of built) await prepared.prepareMiniMap(tile);
          break;
        }
        // 비행 순환은 다가가는 조각 하나만 다시 받는다. 아직 못 지은 조각에 차례로 다가간다.
        const [x, z] = world.frame.middle(operationPreviewTiles.find(id => !built.some(tile => tile.id === id)));
        world.approach({ x, z });
        await new Promise(resolve => setTimeout(resolve, 32));
      }
      world.approach(spot);
      until.throwIfAborted();
      await world.prepareBattleDetails(spot, prepare);
      until.throwIfAborted();
      await world.prepareBattlePlans(prepared.camera, prepared.target, prepare, undefined, spot);
    }
    return {
      snapshot() {
        if (suspended) return renderer.domElement;
        if (flyover) world.film.render(world.scene, flyover.camera, landing ? performance.now() * .001 : 0, flyover.target);
        else draw(last || 0);
        return renderer.domElement;
      },
      get battleReady() { return Boolean(prepared); },
      suspend(on) { suspended = on; dirty = true; },
      get flyingOver() { return Boolean(flyover); },
      prepareFlightEntry,
      /** 작전 화면의 무장고. 전투를 아직 만들지 않았으면 출격 때 만드는 것을 먼저 만들어 같은 것을 쓴다. 닫을 때 끝난다. `signal` 이 끝나면 준비하던 무장고는 열지 않고 연 무장고는 닫는다. */
      async openArmory(at, cover, signal) {
        if (!tiles || closed || battle) return;
        const spot = previewPoint(at), start = { at: [spot.x, spot.z], yaw: Math.PI };
        try {
          if (flyover && !prepared) world.reserveLandingView(spot);
          if (!prepared) await warmBehindCover(start, cover);
          if (flyover) await beforeDescent(spot, true);
          else await world.prepareBattle(start.at, () => {});
          prepared.position(start);
          await world.prepareBattleDetails(prepared.view.tank, prepare);
        } finally { cover?.close(); }
        if (signal?.aborted) return;
        const session = prepared, shut = () => session.armory.shut();
        session.previewLights(true);
        armoryView = session;
        signal?.addEventListener('abort', shut, { once: true });
        try { await session.armory.open({ tabs: true }); }
        finally {
          signal?.removeEventListener('abort', shut);
          armoryView = undefined;
          session.previewLights(false);
          world.approach(operationPreview ?? spot);
          dirty = true;
        }
      },
      startFlight() { if (flyover) flightTime = -1; },
      previewOperation: startPreview,
      clearOperationPreview() {
        starts.stop();
        if (!flyover && !battle) world.releaseBattleView?.();
        operationPreview = undefined;
        if (operationPreviewTiles.length) world.reserveLandingView();
        operationPreviewTiles = [];
        nextFlightPrep = 0;
        world.approach?.();
      },
      async leaveFlight() {
        if (!flyover) return;
        const { camera, target } = flyover;
        const focus = lockedFlight = flightFocus();
        await battleLoading?.catch(() => {});
        await beforeDescent(focus);
        focus.y = ground(focus.x, focus.z);
        const end = exploreLanding(camera, target, focus);
        await descend(end, focus, undefined, true, () => balanced(sunLight(time, { above: true })));
        performance.mark('서울 하강 완료');
        world.approach();
        world.releaseLaunch();
        flyover = descentLight = undefined;
        landing = false;
        lockedFlight = undefined;
        cameras.adopt(camera, target, true);
        relight();
      },
      resumeFlight() {
        if (!flyover) return;
        descent = descentLight = undefined;
        lockedFlight = operationPreview = undefined;
        world.approach();
        landing = false;
        flyover.camera.userData.seoulFlight = true;
        delete flyover.camera.userData.mapAerial;
        relight();
        dirty = true;
      },
      async enterFlight() {
        if (!tiles?.flyover || flyover || battle) return;
        const next = makeFlyover(world.frame);
        next.resize(stage.clientWidth, stage.clientHeight);
        suspended = true;
        try {
          await world.warmFlight(next);
          flyover = next;
          entryLoading = undefined;
          world.approach(flightFocus());
          flightTime = undefined;
          showAll(next.target);
          beacon.draw(true);
          route.draw(false);
          cameras.release();
          resize();
          relight();
          await firstFrame(renderer, world, next.camera);
          dirty = true;
        } finally { suspended = false; }
      },
      /** 주소로 바로 연 탐색 지도도 로딩에서 전투까지 준비한다. 뒤에 투입할 때 셰이더와 모형을 새로 만들지 않는다. */
      async prepareBattle() {
        if (prepared || flyover || !tiles?.battleReady) return;
        const start = battleSite();
        // 로딩 막 뒤에서는 지도를 그리지 않는다. 준비하느라 늦은 프레임을 느린 기기로 세어 화질을 내리지 않게 한다.
        veil(true);
        startingBattle = true;
        // 기다림이 끝나면 하던 준비도 멈춘다. 늦게 온 응답이 탐색 도중에 전투를 만들지 않게 한다.
        const halt = new AbortController(), until = halt.signal, leave = () => halt.abort(signal.reason);
        signal?.addEventListener('abort', leave, { once: true });
        try {
          await untilReady(async progress => {
            let reached;
            await world.prepareBattle(start.at, at => { if (at !== reached) { reached = at; progress(); } }, until, true);
            performance.mark('전투 출발지 조각 준비');
            // 전투를 만드는 일은 대부분 소리와 모형을 기다린다. 그동안 첫 시야의 조각을 짓는다.
            const early = new AbortController(), stop = () => early.abort();
            until.addEventListener('abort', stop, { once: true });
            world.growBattle(start.at, early.signal).catch(console.error);
            try { await warmBattle(start, { count: progress, until }, progress); } finally { stop(); }
            until.throwIfAborted();
            performance.mark('전투 장면 준비');
            await warmStaged(progress, until);
            performance.mark('전투 첫 그림 준비');
          }, signal, document, 90000);
        } finally {
          halt.abort();
          signal?.removeEventListener('abort', leave);
          world.releaseBattleView();
          startingBattle = false;
          veil(false);
        }
      },
      /** 준비하느라 늦은 프레임은 느린 기기로 세지 않는다. */
      stageBattle(center, progress, operation, cover) {
        return budget.hold(async () => {
          const start = operation ? operationStart(operation, tiles.index, tiles.region) : battleSite(center);
          const pose = flyover ? undefined : cameras.state;
          let focus, end;
          if (flyover) {
            const [x, z] = start.at;
            focus = lockedFlight = new THREE.Vector3(x, 0, z);
            if (!prepared) {
              // 출발지 조각을 전투와 함께 만든다. 막이 걷힌 뒤 하강 앞에서 기다리는 시간이 준다.
              if (cover) world.reserveLandingView(focus);
              await warmBehindCover(start, cover);
            }
            cover?.close();
            await beforeDescent(focus, true);
            focus.y = ground(x, z);
            end = { position: focus.clone().add(new THREE.Vector3(-160 * Math.sin(start.yaw), 150, -160 * Math.cos(start.yaw))), fov: 48 };
          } else {
            if (!prepared) prepareBattleModels()?.catch(() => {});
            await world.prepareBattle(start.at, progress);
          }
          progress(.66);
          if (!prepared) await warmBehindCover(start, cover);
          prepared.position(start, pose);
          if (operation) prepared.deploy(operation);
          if (focus) {
            await world.prepareBattleDetails(prepared.view.tank, prepare);
            await world.prepareBattlePlans(prepared.camera, prepared.target, prepare);
            prepared.previewLights(true);
            settlingFlight = true;
            try { await world.warmBattleScene(prepared.camera, flightOutput, prepare); }
            finally { prepared.previewLights(false); settlingFlight = false; }
            world.film.prepareBattle();
            await finishFlightUploads();
            const landed = () => balanced(battleProfile());
            await descend(end, focus, undefined, true, landed, .8);
            await descend(prepared.camera, prepared.target, 550, false, landed);
            performance.mark('서울 하강 완료');
          } else {
            await warmStaged();
          }
          progress(1);
        });
      },
      get recoveryStart() { return battle?.recoveryStart; },
      get tankPoint() { return battle?.point; },
      abortSortie() { return battle?.abortSortie(); },
      notice(text) { battle?.notice(text); },
      /** 결산 판의 재출격. 전투를 내려놓고 고른 자리의 조각을 만든 뒤 같은 전투를 그 작전으로 다시 켠다. */
      async resortie(operation) {
        if (!battle) return;
        battle.dispose();
        battle = undefined;
        // 로딩 막이 덮은 동안 보이지 않는 탐색 지도를 그리지 않는다.
        veil(true);
        try { await this.stageBattle(undefined, () => {}, operation); }
        finally { veil(false); this.setBattle(true); this.beginBattle(); }
      },
      /** 달리는 동안 탐색으로 돌아간 첫 그림을 보이지 않는 곳에 준비한다. */
      async stageExplore(progress) {
        const { eye, target } = returnView(), output = world.film.warmTarget();
        for (const layer of [detailLayer, skywardLayer, unitLayer]) eye.layers.enable(layer);
        eye.lookAt(target);
        eye.updateMatrixWorld();
        const withoutBattle = work => {
          battle.previewLights(false);
          try { return work(); }
          finally { battle.previewLights(true); }
        };
        try {
          const made = await world.prepareExploreDetails(eye.position, prepare);
          await withoutBattle(() => world.warmExplore(eye, output, prepare, explored ? made : undefined));
          progress(.66);
          await prepare(() => withoutBattle(() => world.film.render(world.scene, eye, 0, target, output)));
          await waitForUploads(renderer.getContext(), signal);
        } finally { output.dispose(); }
        progress(1);
      },
      setBattle(on) {
        modeSize = true;
        ads?.changeMode();
        budget.lift(on);
        if (on) {
          flyover = descentLight = undefined;
          landing = false;
          lockedFlight = undefined;
          world.approach();
          cameras.release();
          battle = prepared;
          showAll(battle.target);
          battle.advertise(ads?.ground?.field);
          battle.enter();
          gatherLights(renderer, world, battle.camera);
        } else {
          const { eye, target } = returnView();
          battle.dispose();
          battle = undefined;
          world.releaseLaunch();
          cameras.adopt(eye, target);
          cameras.camera.layers.enable(unitLayer);
          gatherLights(renderer, world, cameras.camera);
        }
        dirty = true;
        relight();
      },
      /** 전투의 첫 그림이 나온 다음 장에 조작 화면을 펴고 전투를 시작한다. */
      beginBattle() { battle?.activate(); },
      mix(on, seconds) { prepared?.mix(on, seconds); },
      focus(place) {
        active = place.id;
        close = undefined;
        if (place.live) beacon.hide();
        else beacon.show(place.point);
        captionPlace = place.title;
        captionCamera = '전체';
        const requested = Object.hasOwn(world.streetViews, street) && world.streetViews[street];
        const preset = requested || world.streetViews.corner;
        const above = ([x, y, z]) => [x, ground(x, z) + y, z];
        cameras.focus(place, given ? { eye: above(given.slice(0, 3)), target: above(given.slice(3)) } : place.id === 'terminal' ? preset : undefined);
        relight();
        labelSample();
      },
      reset() {
        captionPlace = '전체';
        captionCamera = '전체';
        cameras.reset();
        relight();
        labelSample();
      },
      zoom: cameras.zoom,
      /** On a map of tiles: shows another neighbourhood and its places without opening the map again. */
      moveTo(places, [x, z], region) {
        markers.dispose();
        world.places(places);
        heights?.set(places);
        markers = makeMarkers(stage, places, select, renderer.domElement);
        active = undefined;
        close = undefined;
        route.show();
        beacon.hide();
        cameras.moveTo([x, z], region);
        relight();
      },
      tiled: Boolean(tiles),
      /** The camera as it is now, and back to such a camera. */
      view: () => cameras.state,
      restore(state) {
        cameras.restore(state);
        relight();
      },
      /** Where the camera looks on the ground, in the scene's metres. */
      looking() { const { x, z } = flyover?.target ?? cameras.target; return [x, z]; },
      refresh() { dirty = true; },
      route(points) {
        route.show(points);
        dirty = true;
      },
      detailView() {
        captionCamera = '근접';
        cameras.detailView();
        relight();
        if (!still) cameras.arrive();
        labelSample();
      },
      light(next) {
        time = next;
        relight();
        dirty = true;
        captionLight = dayTimes[named(time)];
        labelSample();
      },
      /** The clock moved a little: the next picture takes the new light, without opening the shot again. */
      flow(next) {
        time = next;
        flowing = true;
        movedAt = performance.now();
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

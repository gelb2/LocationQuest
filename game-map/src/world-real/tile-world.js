import { withSolid } from './cover-split.js';
import { cameraOcclusion } from './occlusion.js';
import { unitLayer } from '../battle/host.js';
import { namsanExhibit } from './namsan-exhibits.js';
// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import * as THREE from 'three';
import { indoors, regionLight } from '../lighting.js';
import { areaIndex } from '../mapped/area-index.js';
import { shoreDetails } from '../mapped/shore-details.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { stopSiteSteps, inStop } from '../mapped/stop-sites.js';
import { tileFrame } from '../mapped/tile-index.js';
import { recordedWorks } from '../mapped/record-cover.js';
import { shotsIn } from '../mapped/shots.js';
import { loadTile, tileLayers, tileNames, tileScene } from '../mapped/load-tiles.js';
import { beforeMapRetry, readJson } from '../mapped/load-scene.js';
import { bankJoinSteps } from './bank-join.js';
import { supportSteps } from './bridge-supports.js';
import { bridgeSteps } from './bridges.js';
import { drivingLines } from '../mapped/bridge-details.js';
import { viaductSteps } from './viaducts.js';
import { undersides, withViaducts } from '../mapped/viaducts.js';
import { withTunnels } from '../mapped/tunnel-mouths.js';
import { lanePavingOf, withLanePaving } from '../mapped/lane-paving.js';
import { withBridges } from '../mapped/bridge-grade.js';
import { withRoadPaving } from '../mapped/road-paving.js';
import { gwangjuRoofCapacity, makeRoofProps, roofLists } from './roof-props.js';
import { buildingDetailSteps, roofSkylineSteps, skylineNear } from './building-details.js';
import { groundFloorSteps } from './ground-floor.js';
import { letterShaders, roadWordSheet, signPool } from './letters.js';
import { facadeCapacity, facadePropSteps, gwangjuFacadeCapacity, makeFacadeProps, streetIndex } from './facade-props.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { buildingSteps, foundationSteps } from './buildings.js';
import { groundIn, meshFromShell } from './shell-geometry.js';
import { pilotisCars, pilotisItems, pilotisSteps } from './factory/pilotis.js';
import { namsanTowerFrom, prepareNamsanBuildings } from './buildings.js';
import { buildingSettingsSteps, emptySettings, loadBuildingSettings, markRidges, partsHash, publishedBuildingTiles, publishedSettings, withEdits } from '../mapped/building-settings.js';
import { signOf } from './factory/baked.js';
import { openTileModels } from './tile-models.js';
import { smallParts } from './small-attributes.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { facadeLibrary, partsModel, useFinishes } from './factory/index.js';
import { makeBuildingUse } from './building-use.js';
import { tileGrounds } from './tile-grounds.js';
import { assembleRoadPaint, roadEdges } from './roads.js';
import { roadTexts } from './road-text.js';
import { parkingSteps } from './parked-cars.js';
import { terrainSteps } from './terrain-mesh.js';
import { plantBeds } from './namsan-gardens.js';
import { fieldMesh, namsanFields } from './namsan-fields.js';
import { namsanBoard, boardSides } from './namsan-board.js';
import { tileSkirt } from './tile-shapes.js';
import { makeFilm } from './film.js';
import { standbyTiles } from './standby-tiles.js';
import { flightLead, flightPeriod, flightTiles, landingArea, landingTiles, openingTiles } from './flyover.js';
import { battleAhead, canRetireFlight, coversFar, dropEarly, farShown, farTasks, fetchTileInputs, flightSpare, landTile, leaveTiles, manualAhead, travelSpeed, openingRoads, orderUploads, planRetry, revealSurface, roadQueue, stageSurface, streamOrder, streamRequests, surfaceUploader, trimLaunch, outOfReach, tileReach } from './tile-stream.js';
import { landingKeeper, landingSpots } from './landing-spots.js';
import { mapPacks, mapShelf } from '../mapped/map-shelf.js';
import { receiveTiles } from '../mapped/launch-files.js';
import { mappedLighting } from './lighting.js';
import { groundOf, tileMaterials } from './materials.js';
import { closePlanWorker, drawTilePlan, inflateInWorker, keepNamsanPlanWorker, modelsInWorker, releasePlanBuffers, retainTilePlanWorker, slotTextures, unpackInWorker } from './plan-textures.js';
import { makeObjectReflections } from './object-reflections.js';
import { packGroupSteps, spanSender } from './part-spans.js';
import { boundSteps, keepOnGpuOnly, letGo, sceneResources } from '../webgl-resources.js';
import { gpuArrays, onPage } from '../gpu-arrays.js';
import { collectionWatch } from '../collection-watch.js';
import { tileResources } from './tile-resources.js';
import { beginPart, dropPart, failPart, joinPart, leaveParts, settleTile } from './tile-parts.js';
import { detailReach, makeDetailRange, skywardLayer } from './detail-range.js';
import { samePaint } from './same-paint.js';
import { limitReach } from './draw-reach.js';
import { loadFarHan } from './far-han.js';
import { farLoading } from './far-loading.js';
import { builtAt, insideGroup, loadFarGround, namsanViewRadius, towerWindow } from './far-ground.js';
import { bandOf, busStopModels, busStopSteps, stopShapes, stopSubjects } from './bus-stops.js';
import { lastProgram, programsReady, standIns } from './program-ready.js';
import { standingTiles, warmTurns } from './warm-turns.js';
import { rehearseStreet, streetMaterials } from './street-rehearsal.js';
import { assembleCivicFronts, civicPlanSteps, civicPrints, civicSubjects, facedBy, inForecourt } from './civic.js';
import { assembleCrossings, crossingPrints, besideBridge, crossingSubjects, ownRail } from './crossings.js';
import { assembleFootbridges } from './footbridges.js';
import { assembleGrounds, groundsPlans, groundsPrints, groundsSubjects, onGrounds } from './grounds.js';
import { assemblePocketParks, inPocket, pocketFloors, pocketPlans, pocketPrints, pocketSubjects, shadeTrees } from './pocket-parks.js';
import { partsMaterial } from './parts.js';
import { preparePlanters } from './scenery.js';
import { PrintSheet, rehearsePrints } from './print-sheet.js';
import { touch } from './picture-size.js';
import { packsColours } from '../pictures/pack.js';
import { sheetUploader } from './sheet-upload.js';
import { stopPrints, tactilePrints } from './stop-prints.js';
import { fixtureSteps } from './street-fixtures.js';
import { streetObjectSteps } from './street-objects.js';
import { railBedSteps, railSteps } from './street-rails.js';
import { recordSteps } from './street-records.js';
import { earthMaterial, siteSteps } from './street-sites.js';
import { wallSteps } from './street-walls.js';
import { woodland } from '../mapped/woodland.js';
import { assembleGreenhouses } from './greenhouses.js';
import { roadHeight } from './road-height.js';
import { shownParts } from './tile-shown.js';
import { weaveQueue } from './tile-weave.js';
import { trafficSteps } from './traffic.js';
import { makeWalkers } from './walkers.js';
import { groundCoverSteps } from './ground-cover.js';
import { assembleShoreDetails } from './shore-detail.js';
import { makeShoreHighlights } from './shore.js';
import { riverSky } from './sky.js';
import { crownIndex, makeTrees, treeKit, treeRows } from './vegetation.js';
import { dropRelief, reliefLamps, reliefFromArrays, reliefOf, reliefSun, shadeRows, useRelief } from './relief.js';
import { markMoving } from './static-cache.js';
import { mappedWaterSteps, sharedMirror } from './water.js';
import { waterCells } from './water-cells.js';
import { riverSight } from './river-sight.js';
import { ownership } from './geometry.js';
import { lowestWater, hanRiver, hanWaterY } from '../mapped/water-level.js';
import { hospitalPlan } from './street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan } from './street-buildings/ga-tower.js';
import { ownModels } from './street-buildings/own-models.js';
import { namsanTowerSteps, namsanTowerPlan, namsanTowerSubject, towerSite } from './street-buildings/namsan-tower.js';
import { jongnoInTile } from './jongno/here.js';
import { modelledIds, tileModules } from './tile-modules.js';

// Slots for tiles kept at once. Their plan textures are made when the map opens and every tile is drawn into them,
// so the memory of the ground stays the same however far the map is moved.
export const tileSlots = touch ? 11 : 16;

// Tiles whose square comes this near where the camera looks are built; those this near where it is heading are fetched first.
const needed = tileReach(touch, { battle: true }).open, heading = 1.6, fetching = 3;
const maskTexels = 512, planTexels = 1024;
// The four tiles nearest a close camera get a plan twice as fine, as fine as a region's near its photo points.
const fineSlots = 4, fineMask = 1024, finePlan = 2048, fineReach = 200, cameraBack = 70, fineRest = 500, fineQuiet = 1500;
const longest = 1600, shortest = 800;
// Milliseconds the camera stays still before the near work of what it sees goes on.
const stillFor = 400;

/** Copies of the camera whose position is in the metres of one tile. Directions and projections stay the camera's own. */
function localCameras([x, z]) {
  const made = new Map();
  return camera => {
    let local = made.get(camera);
    if (!local) made.set(camera, local = Object.create(camera, { position: { value: new THREE.Vector3() } }));
    local.position.set(camera.position.x - x, camera.position.y, camera.position.z - z);
    return local;
  };
}

/** The map of the whole city, laid out around the frame of `region`. Tiles around where the camera looks are fetched and built
 * a few milliseconds of each frame at a time; tiles left far behind give their slot to new ones. */
export async function buildTileWorld(renderer, { index, region, base, start, city, board: showBoard, battle: roams, battleReady, flyover: openingFlight, received, shelf = mapShelf() }, { reflection, lifetime, signal, time }) {
  // 전투를 나중에 만드는 지도도 조각을 처음부터 전투가 쓸 수 있게 짓는다. 같은 조각을 이어 쓴다.
  const hooks = roams || battleReady ? import('../battle/hooks.js').then(module => module.hooks) : undefined;
  hooks?.catch(() => {});
  const frame = tileFrame(index, region), half = frame.half;
  const localTarget = new THREE.Vector3(), localTank = new THREE.Vector3();
  let farSeen = -Infinity;
  const seoulCity = city?.id === 'seoul';
  // Where the summit tower stands against the frame of this view: a view that opens on the tower gets its opening and landing care.
  const [frameEast, frameNorth] = index.regions[region];
  const opensOnTower = seoulCity && Math.hypot(towerSite[0] - frameEast, towerSite[1] - frameNorth) < 500;
  const board = showBoard && opensOnTower ? namsanBoard(index, frame) : null;
  const editor = new URLSearchParams(globalThis.location?.search).get('editor') === '1';
  const requiredTiles = publishedBuildingTiles(city, index, editor);
  // 첫 화면 비행과 출발지의 조각은 묶음으로 받아 브라우저 저장소에 둔다. 조각을 여는 쪽은 이름으로 부르고, 있으면 저장소에서 꺼낸다.
  const flightPacks = openingFlight && index.flight?.packs, { packs, known } = mapPacks(index, true);
  const flightFiles = flightPacks && shelf.receive(base, packs, { known, signal });
  flightFiles?.catch(() => {});
  lifetime.defer(shelf.watch(received));
  const settingLoad = seoulCity ? loadBuildingSettings({ base, signal, fetcher: shelf.fetch, requiredTiles, unpack: inflateInWorker, unpackModels: modelsInWorker, published: publishedSettings }) : Promise.resolve(emptySettings());
  const firstLoads = new Map();
  const named = tileNames(base, index, { signal });
  const loadNamed = (id, entry, options) => loadTile(base, { tiles: { [id]: entry } }, id, { ...options, fetcher: shelf.fetch, unpack: unpackInWorker });
  const requestLayers = request => named(request.id, entry => requestNamed(request, entry));
  // loadTile rejects on the first failed layer. Stop the other transfers before retrying.
  async function requestNamed({ id, controller, packedLayers }, entry) {
    signal?.throwIfAborted();
    controller.signal.throwIfAborted();
    const attempt = new AbortController(), cancel = () => attempt.abort();
    controller.signal.addEventListener('abort', cancel);
    signal?.addEventListener('abort', cancel);
    try {
      return await loadNamed(id, entry, { signal: attempt.signal, packedLayers });
    } catch (error) {
      cancel();
      // 옛 이름으로 받은 층이 새 이름의 층과 함께 남지 않게 한다.
      packedLayers?.clear();
      throw error;
    } finally {
      controller.signal.removeEventListener('abort', cancel);
      signal?.removeEventListener('abort', cancel);
    }
  }
  // launchTiles 는 첫 로딩에서 준비한 출발지와 처음 달릴 길이다. 첫 화면의 비행이 새 조각을 받아도 밀어내지 않는다.
  // launchLoads 는 칸이 모자라 짓지 못한 앞길 조각의 파일이다. 전투가 그 길로 가면 다시 받지 않고 이어 짓는다.
  const entryTiles = new Set(), launchTiles = new Set(), launchLoads = new Set(), fromFlight = new Set(), standby = standbyTiles(frame, index, needed);
  let flightPlan = openingFlight && flightTiles(openingFlight, frame);
  for (const [id] of flightPlan?.ordered.slice(0, flightPlan.first) ?? []) loadEarly(id);
  function loadEarly(id) {
    const packedLayers = new Map(), controller = new AbortController();
    const request = requestLayers({ id, controller, packedLayers });
    request.catch(() => {});
    firstLoads.set(id, { request, controller, packedLayers });
    // Only warm the cache. open() awaits the required settings and handles failures.
    const settingsRead = settingLoad.then(settings => settings.tileSettings(id));
    settingsRead.catch(() => {});
    return Promise.allSettled([request, settingsRead]);
  }
  let profile = regionLight(time, { above: true }), cameraTarget = new THREE.Vector3(...(start ?? [0, 0, 0])), sight = [];
  const scene = new THREE.Scene();
  const resources = sceneResources(scene);
  lifetime.defer(() => resources.release());
  // The finishes of the building factory load only where building settings exist; a city without them is drawn as before.
  const [mats, bridgeFiles] = await Promise.all([
    tileMaterials(renderer, { finishes: settingLoad.then(settings => settings.has) }),
    seoulCity ? import('./viaduct-files.js') : undefined,
  ]);
  const settings = await settingLoad, battle = await hooks;
  const cover = battle && cameraOcclusion(mats.bridge, new Set([...mats.facades, ...mats.roofs, ...mats.roofTiles]));
  if (cover) lifetime.defer(cover.dispose);
  // The landmark models read the same finish sheets as the walls: one copy on the GPU, sharp from the first picture.
  if (mats.finishes) useFinishes(mats.finishes);
  // 벽 모형이 있는 건물은 드물어 첫 화면에 없을 때가 많다. 전투는 이 재질을 로딩 때 그려 둔다(battle/index.js rehearse).
  const partsWall = battle && mats.finishes ? facadeLibrary().material : undefined;
  if (partsWall) cover.prepare([partsWall]);
  resources.useMaterials(Object.values(mats).filter(value => value?.isMaterial || Array.isArray(value)));
  // Bare earth of building sites, empty lots and the ground over a tunnel, shared by every tile.
  const earth = earthMaterial(mats.groundOptions);
  resources.useMaterials([earth]);
  signal?.throwIfAborted();
  const kit = treeKit(renderer);
  lifetime.defer(kit.dispose);
  const world = new THREE.Group(), standing = standingTiles(world);
  scene.add(world);
  const sky = riverSky();
  scene.add(sky.mesh);
  sky.mesh.visible = !board;
  const reach = limitReach(scene);
  // 간판과 도로 글씨의 셰이더는 전투 로딩 때 만든다. 조각의 재질과 같은 처리를 같은 차례로 붙인다.
  const letters = letterShaders();
  reach.add(letters);
  cover?.add(letters);
  lifetime.defer(letters.userData.dispose);
  // Condensers, hoods, guards and window surrounds of every built part, drawn around a close camera in one mesh a kind.
  const roofs = makeRoofProps(city?.id === 'seoul' ? undefined : gwangjuRoofCapacity);
  cover?.prepare([roofs.material]);
  scene.add(roofs.group);
  lifetime.defer(roofs.dispose);
  const props = makeFacadeProps(city?.id === 'seoul' ? facadeCapacity : gwangjuFacadeCapacity);
  scene.add(props.group);
  lifetime.defer(props.dispose);
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tiles = new Map(), slots = [];
  // 종료 때 남은 조각의 계절 알림과 원경 나무·물결 그림도 조각 소유자가 정리한다.
  lifetime.defer(() => {
    for (const tile of tiles.values()) for (const dispose of tile.lifetime) dispose();
  });
  const stopRequests = () => {
    for (const tile of tiles.values()) {
      tile.controller.abort();
      settings.release(tile.id);
    }
  };
  signal?.addEventListener('abort', stopRequests, { once: true });
  lifetime.defer(() => { signal?.removeEventListener('abort', stopRequests); stopRequests(); });
  function addSlot() {
    const textures = slotTextures(maskTexels, planTexels, anisotropy), waterY = { value: 0 }, shift = { value: new THREE.Vector2() };
    const uniforms = () => ({ texture: { value: textures.texture }, area: { value: new THREE.Vector4(-half, -half, half * 2, half * 2) }, paved: { value: textures.paved }, plan: { value: textures.plan }, planTexel: { value: half * 2 / planTexels } });
    const near = uniforms(), far = uniforms();
    const ground = groundOf(mats, near, far, waterY, shift);
    ground.terrain.userData.extraTextures.push(textures.texture, textures.paved, textures.plan);
    resources.useMaterials([ground.terrain, ground.wetBank]);
    reach.add(new THREE.Mesh(undefined, ground.terrain));
    reach.add(new THREE.Mesh(undefined, ground.wetBank));
    slots.push({ textures, ground, waterY, shift, near, tile: null });
  }
  for (let index = 0; index < (board?.ids.length ?? tileSlots); index++) addSlot();
  const fines = Array.from({ length: fineSlots }, () => ({ textures: slotTextures(fineMask, finePlan, anisotropy), tile: null }));
  lifetime.defer(() => {
    for (const slot of [...slots, ...fines]) releasePlanBuffers(slot.textures);
  });
  lifetime.defer(seoulCity && (openingFlight || battleReady || roams) ? retainTilePlanWorker() : closePlanWorker);
  // What every tile uses stays when a tile goes.
  const { own, shareTwin, sharedTextures, release, retire } = tileResources(resources, kit, mats.finishes && facadeLibrary());
  const share = samePaint(own);
  lifetime.defer(retire.finish);
  // 지도를 닫을 때 아직 붙지 않은 묶음은 장면을 순회해도 나오지 않는다.
  lifetime.defer(() => { for (const tile of tiles.values()) release(leaveParts(tile)); });
  // 휴대폰은 조각을 만들며 버린 자료 300MB가 15초를 기다리는 동안 최고치를 만든다.
  // 재질이 같은 건물 모형을 조각마다 한 번에 그린다.
  const spans = spanSender(renderer, reach.intersects, cover?.region);
  cover?.split(scene, spans);
  lifetime.defer(spans.close);
  const collection = collectionWatch(touch ? { wait: 4000 } : undefined);
  lifetime.defer(() => collection.dispose());
  for (const value of Object.values(mats)) for (const material of [value].flat()) if (material?.isMaterial) own(material);
  own(earth);
  // 간판과 도로 글자의 재질·그림 자리는 조각이 돌려 쓴다. 떠난 조각의 자리는 나눠 비우는 동안 늦게 돌아오므로 네 벌을 더 둔다.
  const signs = signPool(own), words = roadWordSheet(renderer);
  own(words.material);
  signs.fill((board?.ids.length ?? tileSlots) + 4);
  function shareSlot({ ground: { terrain, wetBank }, textures }) {
    own(terrain); own(wetBank);
    for (const texture of [textures.texture, textures.paved, textures.plan]) sharedTextures.add(texture);
  }
  slots.forEach(shareSlot);
  for (const { textures } of fines) for (const texture of [textures.texture, textures.paved, textures.plan]) {
    sharedTextures.add(texture);
    slots[0].ground.terrain.userData.extraTextures.push(texture);
  }

  // The ground under a point of the scene: the tile that holds it, else the nearest tile that has arrived.
  // A tile's samplers come a step after its data, and a frame may be drawn in between.
  const loaded = () => [...tiles.values()].filter(tile => tile.ground);
  function owner(x, z) {
    const tile = tiles.get(frame.at(x, z));
    if (tile?.ground) return tile;
    let best, distance = Infinity;
    for (const each of loaded()) {
      const away = Math.hypot(each.offset[0] - x, each.offset[1] - z);
      if (away < distance) [best, distance] = [each, away];
    }
    return best;
  }
  const sample = key => (x, z) => {
    const tile = owner(x, z);
    return tile ? tile[key](x - tile.offset[0], z - tile.offset[1]) : 0;
  };
  const ground = sample('ground'), roadAt = sample('roadAt'), travelAt = sample('travelAt'), roadAcross = roadAt;
  travelAt.levels = (x, z) => {
    const tile = owner(x, z);
    return tile ? tile.travelAt.levels(x - tile.offset[0], z - tile.offset[1]) : [0];
  };
  const lighting = mappedLighting(scene, renderer, { around: () => cameraTarget }, ground);
  lifetime.defer(() => lighting.dispose());
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  // Its water, cars and people are marked as moving, so from above the still part is kept.
  const film = makeFilm(renderer, { board, sun: lighting.sun, detail: mats.detail, river: blank, riverArea: new THREE.Vector4(0, 0, 1, 1), keep: true });
  lifetime.defer(film.dispose);
  lifetime.defer(() => blank.dispose());
  // The river mirrors what stands around it, as in a region. One mirror serves every tile.
  const mirror = reflection ? sharedMirror(640) : undefined, mirrorSight = new THREE.Frustum(), mirrorMatrix = new THREE.Matrix4();
  if (mirror) lifetime.defer(() => mirror.dispose());
  // 답을 읽는 자리는 지도마다 한 벌이다.
  const riverSeen = mirror && riverSight(renderer.getContext());
  if (riverSeen) lifetime.defer(() => riverSeen.dispose());
  // The ground past the built tiles, in place of the tiles still to come, and the ridges past the end on the ground; fetched with the first picture.
  let far, han, landmarksFar, lettered = false, closed = false;
  const dropLoad = id => dropEarly(firstLoads, id, { settings, recycle: packed => mapBuffers.recycle(packed) });
  function dropPrefetch(kept) {
    for (const id of firstLoads.keys()) {
      if (!kept?.has(id)) dropLoad(id);
    }
  }
  lifetime.defer(() => {
    closed = true;
    // 원경의 소유자가 직접 해제한다. 이후 장면을 순회할 때는 다시 만나지 않는다.
    far?.mesh.removeFromParent();
    han?.group.removeFromParent();
    landmarksFar?.group.removeFromParent();
    far?.dispose();
    dropPrefetch();
    han?.dispose();
    landmarksFar?.dispose();
  });
  let startsClose = false, farOpening;
  const flightReach = 2500, flightView = { inner: flightReach - 40, outer: 1e9, cells: 0, corner: [0, 0], size: frame.size, shown: true };
  let flightFocus, flightNext, flightLap = 0, flightCellsDirty, flightLanding, arrivedFromFlight = false;

  const farLoads = farLoading({
    parts: seoulCity ? {
      han: () => loadFarHan(base, index.regions[region], index.grid, mats, builtAt, signal).then(water => {
        if (closed) return water.dispose();
        han = water;
        han.group.visible = false;
        han.light(profile);
        scene.add(han.group);
        return han;
      }),
      landmarks: () => import('./far-landmarks.js').then(({ farLandmarks }) => {
        if (closed) return;
        landmarksFar = farLandmarks(frame, index.regions[region], mats.detail);
        landmarksFar.group.visible = false;
        landmarksFar.light(profile);
        scene.add(landmarksFar.group);
        return landmarksFar;
      }),
    } : {},
    async ground(parts, aim, overhead = false, overviewRadius, towerCamera, flight = false) {
      const [ground] = await Promise.all([loadFarGround(base, index.regions[region], { aim, overhead, overviewRadius, towerCamera, signal, anisotropy, detail: mats.detail,
        windows: seoulCity ? mats.facades[0].emissiveMap : undefined, han: parts.han, models: parts.landmarks, flight, compress: packsColours() }), mats.packed, kit.packed]);
      return ground;
    },
    accept(ground) {
      if (closed) return ground.dispose();
      if (far) {
        scene.remove(far.mesh);
        far.dispose();
      }
      far = ground;
      far.light(profile);
      scene.add(ground.mesh);
    },
    wait: () => beforeMapRetry(signal), stopped: () => closed || Boolean(signal?.aborted),
  });
  function fetchFar(...args) {
    if (!far) far = null;
    // A city whose far ground is not built yet shows its tiles and the air past them.
    if (city && !city.far?.spanM) return farOpening = Promise.resolve();
    return farOpening = farLoads.open(...args);
  }
  const skyward = new Set([...mats.roofs, ...mats.roofTiles, mats.laneWhite, mats.laneYellow, mats.lanes, mats.deck]);
  const faceSky = root => root.traverse(mesh => { if (mesh.isMesh && skyward.has(mesh.material)) mesh.layers.set(skywardLayer); });

  const landmarks = [];
  // 이 도시의 조각이 쓰는 모형 묶음. 지도가 열리면 미리 받아, 뒤에 새 배포가 나가 옛 파일이 없어져도 쓴다.
  const models = tileModules(), cityModels = ['hanok', seoulCity ? 'seoul' : 'gonjiam'];

  /** A building mesh from the worker's arrays, with the material its key names. */
  function shellMesh(shell) {
    const { key } = shell;
    const [kind, number] = key.split(' '), material = kind === 'facade' ? mats.facades[number] : { roof: mats.roof, tile: mats.roofTile, foundation: mats.bridge }[kind] ?? mats[kind];
    const mesh = meshFromShell(shell, material);
    mesh.userData.part = kind;
    return mesh;
  }

  let openedScene = false;
  function modelFailed(tile, cause) {
    if (closed || tile.state === 'gone' || signal?.aborted) return;
    // Every city draws the plain buildings and records why the models were left out (building-use.js).
    console.error(cause);
  }

  /** Whether a tile lies within reach of the summit tower, where the broadleaved crowns catch the warm sky of the south-east slopes. */
  // Settings an editor is trying out, by tile: they stand in for the published ones until it sends null.
  const drafts = new Map(), redrawn = new Map(), ghosts = new Map();
  const dropGhost = id => {
    const ghost = ghosts.get(id);
    if (!ghost) return;
    ghosts.delete(id);
    ghost.removeFromParent();
    ghost.traverse(object => { if (object.geometry && !object.geometry.userData.pooled) object.geometry.dispose(); });
    renderer.shadowMap.needsUpdate = true;
  };
  let drawnTo;
  const nearSummit = tile => Boolean(tile.data?.manifest.namsanTower);

  /** Starts a tile in a free slot: its layers are fetched, then read and built a step at a time. */
  function open(id) {
    if (closed || signal?.aborted) return false;
    const slot = slots.find(each => !each.tile);
    if (!slot) return false;
    if (openedScene) models.prefetch(cityModels);
    retire.finish(id);
    const first = firstLoads.get(id);
    const controller = first?.controller ?? new AbortController(), offset = frame.middle(id);
    const tile = { id, slot, offset, controller, state: 'fetching', tasks: [], resumed: [], loose: new Map(), light: [], tick: [], clear: [], lifetime: [], subjects: [], posts: [], walls: [] };
    slot.tile = tile;
    tiles.set(id, tile);
    tile.group = new THREE.Group();
    // Choose once for the whole tile. Returning to the sky must not change
    // how a partially assembled road tracks the groups still in the queue.
    tile.streamSurface = !board && flightFocus === undefined && (!openingFlight || arrivedFromFlight);
    if (!board) tile.group.visible = false;
    tile.group.position.set(offset[0], 0, offset[1]);
    tile.camera = localCameras(offset);
    // A board has no fine pass. Other views can reuse this tile's gzip layers until it leaves.
    if (!board && seoulCity) tile.packedLayers = first?.packedLayers ?? new Map();
    firstLoads.delete(id);
    requestTile(tile, first?.request);
    return true;
  }

  function requestTile(tile, first) {
    const { id, controller, slot } = tile;
    fetchTileInputs(tile, { layers: requestLayers, settings, first, wait: async signal => { await shelf.forget(id); await beforeMapRetry(signal); } }).then(inputs => {
      if (!inputs || slot.tile !== tile || controller.signal.aborted) return;
      const { bytes, entries } = inputs;
      tile.bytes = bytes;
      if (seoulCity) tile.entries = entries;
      tile.state = 'reading';
      // Reading a layer is one step; the largest takes a few milliseconds on a slow phone.
      const layers = {};
      tile.tasks.push(...tileLayers.map(name => ({ klass: 0, label: 'read ' + name, run() { layers[name] = readJson(bytes[name]); } })), { klass: 0, label: 'prepare', *run() { tile.data = tileScene(index, id, layers); yield; yield* prepare(tile); } });
      growing = true;
    }, error => { if (slot.tile === tile && !controller.signal.aborted) console.error(error); });
  }

  /** 붙들어 둔 출발지와 앞길을 놓는다. `route` 에 있는 조각의 파일은 남긴다. */
  function releaseLaunch(route = []) {
    launchTiles.clear();
    trimLaunch(launchLoads, firstLoads, route, dropLoad);
  }

  // 비행이 지나는 조각만으로 내려앉을 수 있는 자리들. 비행하는 동안 그 가운데 하나의 네 조각을 늘 지어 둔다.
  const flightIds = flightPacks?.flatMap(pack => pack.tiles) ?? flightPlan?.ordered.map(([id]) => id).filter(id => index.tiles[id]) ?? [];
  const landingReady = id => { const tile = tiles.get(id); return Boolean(tile?.planned && tile.state === 'built' && !tile.arriving && tile.flightWarmed); };
  const keeper = landingKeeper(landingSpots(frame, flightIds, tileReach(touch, { above: true }).open), landingReady);
  /** 비행과 출발지 12곳이 쓸 파일을 모두 받는다. 묶음이 없는 개발 서버에서는 하나씩 받는다. 운영자가 고친 건물의 파일은 묶음에 없어 따로 받는다. */
  async function receiveFlight({ progress } = {}) {
    const stop = shelf.watch(progress), ids = [...new Set([...flightIds, ...index.starts?.packs.flatMap(pack => pack.tiles) ?? []])];
    // 묶음을 끝내 못 받으면 빠진 파일을 하나씩 받는다.
    const packed = await flightFiles?.then(() => true, error => { signal?.throwIfAborted(); console.error(error); });
    if (!packed) await receiveTiles(base, index, ids, { signal, fetcher: shelf.fetch, progress });
    await settings.receive(ids, { whole: !packed, progress });
    stop();
  }
  /** 끝내 받거나 짓지 못한 조각은 자리를 다시 고르면 처음부터 받는다. */
  function renew(id) {
    const tile = tiles.get(id);
    if (tile && (outOfReach(tile) || tile.broken)) close(tile);
  }
  function openFlight(id) {
    if (!index.tiles[id]) return true;
    if (tiles.has(id)) {
      if (tiles.get(id).state === 'failed') streamRequests(tiles, [id], fetching, open, requestTile);
      return true;
    }
    if (!slots.some(slot => !slot.tile)) {
      const kept = new Set(keeper.ids), spareBut = pinned => flightSpare(tiles.values(), cameraTarget, landingTile, preparing,
        tile => entryTiles.has(tile.id) || launchTiles.has(tile.id) || battle?.keepTile?.(tile) || tile.warming || pinned.has(tile.id));
      // 작전 화면에서 고른 출발지는 내려앉을 자리보다 먼저다.
      const spare = spareBut(kept) ?? (entryTiles.has(id) ? spareBut(new Set()) : undefined);
      if (!spare) return false;
      close(spare);
    }
    return open(id);
  }

  function close(tile, gradual = false) {
    fromFlight.delete(tile);
    battle?.closed(tile);
    cover?.release(tile);
    tile.state = 'gone';
    props.remove(tile);
    roofs.remove(tile);
    tile.controller.abort();
    for (const packed of tile.packedLayers?.values() ?? []) mapBuffers.recycle(packed);
    tile.packedLayers?.clear();
    settings.release(tile.id);
    flightCellsDirty = true;
    if (building?.tile === tile) building = undefined;
    tile.group.removeFromParent();
    for (const dispose of tile.lifetime) {
      try { dispose(); } catch (error) { console.error(error); }
    }
    coarse(tile);
    emptySlot(tile.slot);
    tiles.delete(tile.id);
    renderer.shadowMap.needsUpdate = true;
    for (let i = warming.length; i--;) if (warming[i].tile === tile) warming.splice(i, 1);
    standing.close(tile.group);
    const groups = [tile.group, ...leaveParts(tile)];
    if (gradual) retire.start(tile.id, groups);
    else release(groups);
    collection.left();
  }

  function rebuild(id) {
    const tile = tiles.get(id);
    if (!tile) return;
    close(tile);
    open(id);
  }
  const plans = planRetry(rebuild);

  // The entrance and the camera can be across the tile boundary. A neighbour
  // that streams in after arrival must clear the same line of sight.
  function watchSight(tile, clear) {
    const [ox, oz] = tile.offset;
    const local = point => point && new THREE.Vector3(point.x - ox, point.y, point.z - oz);
    const apply = () => clear(local(sight[0]), local(sight[1]));
    tile.clear.push(apply);
    if (sight[0]) apply();
  }

  /** Everything a tile is built from, in the order a far camera sees it: ground, buildings, bridges, water, trees, then what shows only near. */
  function* prepare(tile) {
    const { data, slot } = tile;
    tile.use = makeBuildingUse(tile.id);
    if (seoulCity) {
      // What the viaducts carry is taken off the ground before anything reads the streets (tools/geography/viaducts.py).
      const viaducts = bridgeFiles.loadViaducts(tile.id);
      if (viaducts) withViaducts(data, viaducts);
      data.tunnels = true;
      data.tunnelPaving = bridgeFiles.loadTunnelPaving(tile.id);
      data.tunnelRecords = bridgeFiles.loadTunnelRecords(tile.id);
      withTunnels(data, data.tunnelPaving, data.tunnelRecords);
      data.lanePaving = lanePavingOf(tile.id);
      withLanePaving(data, data.lanePaving);
      data.settledBridges = bridgeFiles.loadBridges(tile.id);
      withBridges(data, data.settledBridges);
      data.roadPaving = bridgeFiles.loadRoadPaving(tile.id);
      withRoadPaving(data, data.roadPaving);
      // The tiles around the summit tower keep the corrections of the Namsan survey (namsan-heights, namsan-outlines) until the settings replace them.
      // The first screen opens on Yongsan and moves here without opening the map again, so the tile decides and not the region the map opened on.
      if (seoulCity) {
        data.manifest.namsanTower = namsanTowerFrom(data.manifest, index.grid, towerSite);
        if (data.manifest.namsanTower) { yield; prepareNamsanBuildings(data); }
      }
      tile.entries = withEdits(tile.entries, drafts.get(tile.id));
      yield* buildingSettingsSteps(data, tile.entries);
      if (Object.keys(tile.entries).length) markRidges(data);
    }
    if (battle && seoulCity) { const away = new Set(battle.overRoad(data)); tile.unbuilt = [...away]; data.structures.buildings = data.structures.buildings.filter(({ id }) => !away.has(id)); }
    const { plain, terminal, frontage, roadAt, terrainAt, uncut, approach } = tileGrounds(data);
    // The ground inside the water mask gives way above this. A brook, or a lake or river of the stream records, follows its own banks, which may lie below the tile's river level.
    const level = tile.riverLevel = (x, z) => frame.level(x + tile.offset[0], z + tile.offset[1]) ?? data.elevation.waterY;
    tile.water = x => hanWaterY(frame.easting(tile.offset[0] + x));
    slot.waterY.value = lowestWater(data, level, tile.water);
    slot.shift.value.set(...data.manifest.anchor);
    let relief;
    const hospital = hospitalPlan(data.structures.buildings);
    const gaTower = gaTowerPlan(data.structures.buildings), namsanTower = namsanTowerPlan(data, index.grid);
    if (namsanTower) tile.subjects.push(namsanTowerSubject(namsanTower, terrainAt));
    const replaced = new Set([terminal, hospital, gaTower, namsanTower?.item && namsanTower].filter(Boolean).map(plan => plan.item.id));
    if (namsanTower?.relay) replaced.add(namsanTower.relay.id);
    // A building whose settings name a parts model (parts:<hash>) is drawn from it; its ordinary walls, roof and ground floor are left out.
    // A model that cannot be read or fails its checks leaves the ordinary building and records fallback `parts`.
    tile.partModels = [];
    const partIds = new Set();
    if (battle) tile.partIds = partIds;
    const wanted = data.structures.buildings.filter(item => partsHash(item.settings) && !battle?.fallen.get(tile.id)?.has(item.id));
    if (wanted.length) {
      // The files come together; the models are built one after another, giving the page a turn every few milliseconds.
      // The build has made most of them already (tools/bake-landmarks.mjs): those are read as they are. One whose values differ here (an editor's draft, the summit survey) is made on the spot.
      const contextOf = item => ({ outlines: [item.ring], holes: item.holes, year: item.year, use: item.use, heightM: item.heightM, floors: item.floors });
      yield (async () => {
        const ready = openTileModels(tile, await settings.meshes(tile.id));
        if (tile.controller.signal.aborted) return;
        const files = wanted.map(item => {
          const hash = partsHash(item.settings), open = ready?.(item.id, signOf(hash, contextOf(item)));
          return open ? { open } : settings.model(hash).then(json => ({ json }), error => ({ error }));
        });
        let since = performance.now();
        for (const [index, item] of wanted.entries()) {
          const key = item.sourceId ?? item.id, { open, json, error } = await files[index];
          if (tile.state === 'gone') return;
          try {
            if (error) throw error;
            const made = open ? open() : partsModel(json, contextOf(item));
            if (!open) smallParts(made.parts);
            tile.partModels.push({ item, made });
            replaced.add(item.id);
            partIds.add(item.id);
            tile.use.model(key, 'parts:' + partsHash(item.settings), { triangles: made.triangles });
          } catch (failure) {
            console.error(failure);
            tile.use.fallback(key, 'parts');
          }
          if (performance.now() - since > 8) { await new Promise(resolve => setTimeout(resolve, 0)); since = performance.now(); }
        }
        ready?.close();
      })();
      if (tile.state === 'gone') return;
    }
    // 전투에서 무너진 건물은 조각을 다시 지을 때 짓지 않는다.
    for (const id of [...battle?.fallen.get(tile.id) ?? [], ...tile.unbuilt ?? []]) replaced.add(id);
    // Platforms and covered roads that a register also holds as one-storey buildings.
    for (const id of recordedWorks(data)) replaced.add(id);
    Object.assign(tile, { ground: plain, roadAt, terrainAt, travelAt: roadHeight(data, roadAt) });
    yield;
    const inside = (x, z) => x >= -half && x < half && z >= -half && z < half;
    let rocks = [], halls = [], oldTown, gonjiam, seoul, landmarksHere = [], woods;
    // Only the old town and the station square with the rock have their own models. They load before the tile's steps are queued:
    // a step that waits lets the next step of the same tile run, and those use the models. The rock stands on a tile of its own, away from the station.
    const hanokRoofs = data.structures.buildings.some(({ roof }) => roof === 'hanok');
    const station = shotsIn(data.manifest).some(({ kind }) => kind === '역' || kind === '바위');
    // Seoul's landmarks with models of their own (seoul-landmarks.js) load the same way.
    const seoulHere = (data.manifest.namsanTower && (shotsIn(data.manifest).some(namsanExhibit) ||
      data.structures.buildings.some(b => b.sourceId === 'gis_buildings/11170000099490' || b.sourceId === 'gis_buildings/11140000212740'))) || shotsIn(data.manifest).some(({ kind }) => ['팔각정', '봉수대', '케이블카', '동상', '성당', '조형물', '구역사', '비석', '시장문', '거리입구', '서울공공건물', '묘소', '디디피', '홍대정문', '홍대시설', '봉은사', '삼성거리시설', '잠실롯데', '잠실랜드마크'].includes(kind)) || jongnoInTile(data.manifest);
    if (hanokRoofs || station || seoulHere) {
      yield models.take([hanokRoofs && 'hanok', station && 'gonjiam', seoulHere && 'seoul'].filter(Boolean), (name, error) => {
        modelFailed(tile, error);
        // 못 받은 모형이 맡던 건물은 일반 건물로 그린다.
        if (name === 'hanok') tile.use.fallbackAll(data.structures.buildings.filter(({ roof }) => roof === 'hanok'), 'module');
        if (name === 'seoul') tile.use.fallbackAll(data.structures.buildings, 'module');
      }, tile.controller.signal).then(found => ({ hanok: oldTown, gonjiam, seoul } = found));
      if (tile.state === 'gone') return;
    }
    for (const id of modelledIds(data.structures.buildings, oldTown)) replaced.add(id);
    // 전투 중에 조각이 들어오므로 명소 자리, 한옥 자리, 평면도 요청을 한 프레임에 하나씩 한다.
    yield;
    // A landmark's model takes the place of the building recorded on its spot, before the worker draws the walls.
    if (seoul) {
      landmarksHere = seoul.seoulPlans(data, terrainAt);
      const owned = new Set(seoul.standsIn(landmarksHere, data.structures.buildings));
      for (const id of owned) { replaced.add(id); partIds.delete(id); }
      // Its own model wins over a class model the settings name for the same building.
      tile.partModels = tile.partModels.filter(({ item }) => !owned.has(item.id));
    }
    yield;
    if (oldTown) halls = oldTown.hanokPlans(data, terrainAt);
    for (const { id } of halls) if (id) replaced.add(id);
    const village = oldTown?.villagePlan(data);
    const town = oldTown?.townRequest(data, terrainAt, halls, village, tile.unbuilt);
    yield;
    // The worker draws the plan and makes the ground and the building walls from the tile's bytes.
    let shapes;
    const applyRelief = arrays => {
      if (tile.state === 'gone') return;
      relief = arrays ? reliefFromArrays(data.elevation, arrays)
        : reliefOf(data.elevation, { buildings: data.structures.buildings, lamps: data.street.lamps });
      useRelief(slot.near, relief);
      tile.lifetime.push(() => dropRelief(slot.near, relief));
    };
    const plan = drawTilePlan(slot.textures, data, tile.bytes, landmarks.filter(place => place.point).map(place => ({ point: [place.point[0] - tile.offset[0], place.point[1] - tile.offset[1]], live: place.live })), replaced, Boolean(data.manifest.namsanTower), tile.entries, Boolean(battle), () => slot.tile === tile, town)
      .then(found => {
        if (!found || slot.tile !== tile) return;
        plans.drawn(tile);
        woods = found.woods;
        shapes = found.shapes;
        applyRelief(shapes?.relief);
        if (shapes) shapes.relief = undefined;
        // The plan's three pictures go up before the ground that reads them joins the picture.
        sendPlan(tile, slot.textures, () => { tile.planUploaded = true; });
      }, error => { console.error(error); if (plans.failed(tile)) return; woods = []; applyRelief(); });
    tile.bytes = undefined;
    if (village) tile.subjects.push(village.subject);
    const pavilion = landmarksHere.find(plan => plan.kind === '팔각정');
    yield;
    const fronts = yield* civicPlanSteps(data, roadAt, seoulCity, landmarksHere, halls, village), faced = facedBy(fronts);
    yield;
    const stops = yield* stopSiteSteps(data, seoulCity), atStop = inStop(stops), atDoor = inForecourt(fronts), atBridge = besideBridge(data);
    yield;
    const grounds = groundsPlans(data, terrainAt, seoulCity, fronts), overGrown = onGrounds(grounds), pockets = pocketPlans(data), inParks = inPocket(pockets);
    yield;
    const taken = point => atStop(point) || atDoor(point) || atBridge(point) || inParks({ x: point[0], z: point[1] }) || (gonjiam ? gonjiam.aroundRock(rocks)({ x: point[0], z: point[1] }) : false);
    const shops = [];
    tile.light.push(() => shops.forEach(light => light(profile.glow)));
    // A car stands under a viaduct, not in a deck that crosses at the height of the bank.
    const deckOver = undersides(data.viaducts), underLowDeck = ([x, z]) => deckOver(x, z) < terrainAt(x, z) + 2.2;
    const civicLandmarks = seoul?.civicLandmarks(landmarksHere) ?? [];
    const fields = seoulCity ? namsanFields(data.surface.green) : [];
    const far = [
      function* (group) {
        if (!woods) yield plan;
        const terrain = shapes ? groundIn(slot, shapes.ground, shapes.groundSpans) : yield* terrainSteps(data.elevation, slot.ground.terrain, approach, undefined, inside, { shift: data.manifest.anchor, waterY: data.elevation.waterY, skirt: tileSkirt });
        group.add(terrain);
        if (fields.length) group.add(fieldMesh(terrain.geometry, fields));
        // The slot's own buffers now hold the ground. The worker's arrays go, or every closure of this tile keeps them as long as it stands.
        if (shapes) shapes.ground = undefined;
      },
      // Road paint comes with the building walls from the worker.
      function* (group) {
        if (!woods) yield plan;
        if (!shapes) assembleRoadPaint(group, data, roadAt, mats);
      },
      function* (group) {
        if (!woods) yield plan;
        if (shapes) {
          for (const shell of shapes.shells) { group.add(shellMesh(shell)); yield; }
          if (shapes.cars?.length) { const fill = pilotisCars(group, shapes.cars); tile.tick.push((_, camera, tank) => fill(camera, tank)); yield; }
          // The meshes drop their arrays once the GPU has them; the worker's list would keep them all.
          shapes.shells = undefined;
        } else {
          // A building on pilotis has its walls raised a floor; the columns, the inner walls and the cars of the open floor come after (factory/pilotis.js, as tile-shapes.js does).
          const raised = pilotisItems(data.structures.buildings);
          yield* buildingSteps(group, raised, mats, replaced);
          const fill = yield* pilotisSteps(group, raised, mats.roofTile, { ground: terrainAt });
          if (fill) tile.tick.push((_, camera, tank) => fill(camera, tank));
          yield* foundationSteps(group, data.structures.buildings, terrainAt, mats.bridge, replaced);
        }
        let noted = 0;
        for (const item of data.structures.buildings) {
          if (++noted % 256 === 0) yield;
          if (partIds.has(item.id)) continue;
          if (replaced.has(item.id)) tile.use.model(item.sourceId ?? item.id, 'code:' + (item.name ?? item.sourceId));
          else tile.use.drawn(item);
        }
        const partsPaint = tile.partModels.length && partsMaterial('Building parts', mats.detail, [0, -1000, 0]);
        for (const { item, made } of tile.partModels) {
          const put = (geometry, material, name) => { const mesh = new THREE.Mesh(geometry, material); mesh.name = name; mesh.position.y = item.baseY; mesh.castShadow = mesh.receiveShadow = true; if (battle) {
            // 파괴할 때 같은 모형을 다시 풀지 않고 이 조각의 원본을 잘라 쓴다.
            mesh.userData.house = item.id;
            geometry.userData.whole = true;
          }
          group.add(mesh); };
          if (made.parts) put(made.parts, partsPaint, 'Parts model ' + item.sourceId);
          if (made.wall) put(made.wall, facadeLibrary().material, 'Parts wall ' + item.sourceId);
          yield;
        }
        tile.data.use = tile.use.list();
        const wanted = redrawn.get(tile.id);
        if (wanted) { redrawn.delete(tile.id); queueMicrotask(() => dropGhost(tile.id)); drawnTo?.(wanted.key, wanted.seq, tile.use.list().find(row => row.key === wanted.key) ?? null); }
        assembleGreenhouses(group, data.structures.buildings);
        if (civicLandmarks.length) {
          const material = partsMaterial('Seoul civic buildings', mats.detail, [0, -1000, 0]);
          const before = new Set(group.children);
          yield* seoul.seoulBuildingSteps(group, civicLandmarks, data.manifest, terrainAt, material);
          if (battle) for (const each of group.children) if (!before.has(each)) battle.landmark(each);
          tile.light.push(() => { material.userData.dusk.value = indoors(profile); });
        }
      },
      // These wait for nothing, so the near parts that read `tile.rails` always come after them.
      function* (group) { tile.rails = yield* railBedSteps(group, data, { ground: terrainAt, detail: mats.detail, half }); },
      function* (group) { tile.sites = yield* siteSteps(group, data, { ground: terrainAt, land: earth, detail: mats.detail }); },
      function* (group) {
        if (oldTown) {
          if (village) {
            const material = oldTown.drawVillage(group, village, mats.detail);
            tile.light.push(() => { material.userData.dusk.value = indoors(profile); });
            yield;
          }
          if (!woods) yield plan;
          if (shapes?.town) {
            for (const shell of shapes.town) {
              const material = shell.key === 'hallTimber' ? oldTown.timberMaterial() : mats[shell.key];
              group.add(meshFromShell(shell, material));
              yield;
            }
            shapes.town = undefined;
          } else {
            // Without a worker keep yielding between roofs, as on a single-threaded device.
            yield* oldTown.townSteps(group, data, terrainAt, mats, town);
          }
        }
        if (gonjiam) rocks = gonjiam.rockPlans(data, terrainAt);
        yield;
        for (const { draw } of ownModels(data, { terminal, hospital, gaTower })) {
          const made = draw(group, mats);
          if (made) tile.light.push(() => made.light(profile.glow));
          yield;
        }
        if (namsanTower) {
          const { material } = yield* namsanTowerSteps(group, namsanTower, terrainAt, mats.detail);
          // The drum's windows and the mast's lamp show from dusk; the tower is floodlit at night.
          tile.light.push(() => { material.userData.dusk.value = indoors(profile, .45); });
        }
        yield;
        // 사진으로 만든 모형은 무너질 때 그 모양 그대로 갈라지도록 배열을 모두 들고 있는다.
        if (battle) battle.landmark(group);
        tile.tops = new Map([terminal && [terminal.item.id, terminal.floor + terminal.eave + 2], hospital && [hospital.item.id, hospital.upperRoof], gaTower && [gaTower.item.id, gaTower.roof]].filter(Boolean));
        for (const { shells } of civicLandmarks) {
          for (const { id, baseY, heightM } of shells) tile.tops.set(id, baseY + heightM);
        }
        tile.streetViews = { ...terminal?.views, hospital: hospital?.view, ...gaTower?.views };
      },
      function* (group) {
        yield* bridgeSteps(group, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, ownRail(data), drivingLines(data.mobility.roads));
        yield* supportSteps(group, data, terrainAt, [...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath)], mats);
      },
      group => viaductSteps(group, data, terrainAt, mats),
      function* (group) {
        if (!data.surface.water.length) return;
        // Wide water lies at the city's level, which runs down with the river from tile to tile.
        const water = yield* mappedWaterSteps(data, { reflection: false, mirror, resolution: 640, bedColor: mats.riverbed, materialLayers: mats.detail, riverLevel: level, hanLevel: tile.water, tiled: true, seoul: seoulCity });
        if (data.surface.water.some(item => item.role !== 'stream' || item.sourceId === hanRiver)) tile.river = true;
        // The squares of the river that reads the mirror, to draw the mirror only while one of them is in view.
        if (mirror) {
          const [ox, oz] = tile.offset, y = data.elevation.waterY;
          tile.waterBoxes = waterCells(data.surface.water.filter(item => item.role !== 'stream' || item.sourceId === hanRiver)).map(([x0, z0, x1, z1]) => new THREE.Box3(new THREE.Vector3(ox + x0, y - 12, oz + z0), new THREE.Vector3(ox + x1, y + 12, oz + z1)));
        }
        if (riverSeen) for (const mesh of water.meshes) if (mesh.userData.readsMirror) riverSeen.watch(mesh);
        group.add(...water.meshes.map(markMoving));
        water.light(profile);
        tile.light.push(() => water.light(profile));
        tile.waterTick = water.tick;
        tile.tick.push((seconds, camera) => tile.waterTick(seconds, camera.zoom));
        // 모든 조각이 함께 쓰는 물결 그림은 지도를 닫을 때 놓는다.
        for (const mesh of water.meshes) {
          const ripples = mesh.material.uniforms.detailNormals.value;
          if (!sharedTextures.has(ripples)) { sharedTextures.add(ripples); resources.useTextures([ripples]); }
        }
        tile.lifetime.push(() => water.dispose());
        yield;
        // The wet bank reads the slot's plan like the ground, so this group too joins after the plan's pictures have gone up.
        if (!woods) yield plan;
        yield* bankJoinSteps(group, data, terrainAt, slot.ground.wetBank, mats.gardenWall, tile.water, level);
        yield;
        assembleShoreDetails(group, shoreDetails(data).filter(({ x, z }) => inside(x, z) && terrainAt(x, z) - plain(x, z) < .3 && !atBridge([x, z])), terrainAt);
        const shore = makeShoreHighlights(data, tile.water, level);
        group.add(markMoving(shore.mesh));
        tile.light.push(() => shore.light(profile.glow));
        tile.tick.push(seconds => shore.tick(seconds));
      },
      function* (group) {
        if (!woods) yield plan;
        const atRock = gonjiam ? gonjiam.aroundRock(rocks) : () => false;
        // The tower plaza replaces its recorded building; no tree of the woods grows through it.
        const plazas = [namsanTower?.item, village?.yard, ...(data.street.records ?? []).filter(row => row.role === 'site' && row.ring)].filter(Boolean);
        const inPlaza = plazas.length ? (within => row => within(row.x, row.z))(areaIndex(plazas)) : () => false;
        const trees = pavilion ? woods.filter(({ x, z }) => !seoul.onSummitPlaza(x - pavilion.point[0], z - pavilion.point[1])) : woods;
        const rows = treeRows(data.vegetation.trees, trees, terrainAt, nearSummit(tile) ? plain : undefined).filter(row => !overGrown(row) && !inParks(row) && !atRock(row) && !inPlaza(row));
        for (const row of treeRows([], shadeTrees(data, pockets), terrainAt)) rows.push({ ...row, height: row.height * .62, spread: row.spread * .72 });
        // The roof gardens and plaza trees of a parts model (partsModel's `trees`, in model coordinates: the building's base is added).
        for (const { item, made } of tile.partModels) for (const tree of made.trees ?? []) rows.push({ ...tree, y: tree.y + item.baseY });
        // The trees of the hill do not stand in the cutting under the earth of a tunnel mouth.
        if (approach.cut) for (let at = rows.length; at--;) if (approach.cut(rows[at].x, rows[at].z)) rows.splice(at, 1);
        // No crown grows through a viaduct.
        for (let at = rows.length; at--;) { const row = rows[at], under = deckOver(row.x, row.z); if (under !== undefined && under < row.y + row.height + .4) rows.splice(at, 1); }
        shadeRows(rows, relief);
        yield;
        // The worker's list of woods is planted now; only the rows stay.
        woods = [];
        if (data.manifest.namsanTower) plantBeds(group, data, terrainAt, tile.lifetime);
        const planting = makeTrees(group, renderer, rows, kit);
        tile.lifetime.push(planting.dispose);
        tile.leafAt = crownIndex(rows);
        tile.planting = planting;
        battle?.planted(tile);
        tile.tick.push((seconds, camera, tank, time) => planting.update(camera, seconds, tank, time));
        watchSight(tile, (eye, target) => planting.keepClear(eye && eye.distanceTo(target), seoulCity));
      },
    ], near = [
      function* (group) {
        let parks;
        if (grounds.some(p => p.localPark)) yield import('./namsan-parks.js').then(module => { parks = module; }, error => modelFailed(tile, error));
        const sheet = new PrintSheet(), shared = { parks, tactile: tactilePrints(sheet), pictures: stopPrints(sheet, stops, bandOf, city?.fullName), signs: civicPrints(sheet, fronts), boards: oldTown && oldTown.hanokPrints(sheet, halls), places: groundsPrints(sheet, grounds, parks), bridges: crossingPrints(sheet, data), pockets: pocketPrints(sheet, pockets), gonjiam: gonjiam && gonjiam.gonjiamPrints(sheet) };
        const seoulBoards = seoul?.seoulPrints(sheet, landmarksHere);
        yield;
        const prints = yield* sheet.materialSteps(true);
        // 메시에 붙기 전에 떠나도 큰 캔버스를 비운다.
        tile.lifetime.push(() => letGo(prints.map));
        const near = { ...shared, seoulBoards, sheet, ...streetMaterials(prints, mats.detail) };
        yield;
        // 전투 중에 조각이 들어오므로 제작기 하나마다 프레임을 넘긴다.
        yield* busStopSteps(group, stops, roadAt, near);
        yield;
        assembleCivicFronts(group, fronts, roadAt, { ...near, time });
        yield;
        if (oldTown) oldTown.assembleHanok(group, halls, terrainAt, near);
        yield;
        assembleGrounds(group, grounds, terrainAt, near);
        yield;
        if (gonjiam) gonjiam.assembleGonjiam(group, rocks, fronts.filter(({ kind }) => kind === '역'), terrainAt, near);
        assemblePocketParks(group, pockets, terrainAt, near);
        yield;
        const before = new Set(group.children);
        if (seoul) seoul.assembleSeoul(group, landmarksHere, terrainAt, near);
        if (battle) for (const each of group.children) if (!before.has(each)) battle.landmark(each);
        yield;
        assembleCrossings(group, data, near);
        yield;
        assembleFootbridges(group, data.street.footbridges, terrainAt, mats.detail);
        // 다리 칸이 끊기면 사진으로 만든 난간도 그 칸만큼 지운다.
        if (battle) group.traverse(object => { if (object.geometry) object.geometry.userData.kept = true; });
        tile.light.push(() => {
          const lit = indoors(profile);
          near.prints.emissiveIntensity = lit * .75;
          near.solid.userData.dusk.value = lit;
        });
        tile.subjects.push(...stopSubjects(stops, seoulCity, roadAt), ...civicSubjects(fronts), ...(oldTown ? oldTown.hanokSubjects(halls) : []), ...groundsSubjects(grounds), ...pocketSubjects(pockets), ...crossingSubjects(data), ...(gonjiam ? gonjiam.gonjiamSubjects(rocks, fronts.filter(({ kind }) => kind === '역')) : []), ...(seoul ? seoul.seoulSubjects(landmarksHere) : []));
        tile.posts = [...data.street.lamps, ...data.street.signals.filter(row => !row.role || row.role === 'utility_pole' || !taken(row.point))].map(item => item.point).concat(stops.map(stop => stop.point));
        tile.walls = data.street.fences.filter(row => row.role === 'city_wall').map(row => row.path);
      },
      group => fixtureSteps(group, data, roadAt, taken),
      // Every wall of the tile in one mesh, and the stairs, slopes and tunnels of its records in another.
      // A long line belongs to the tile that holds its middle and may run on over the next one, whose ground it then stands on.
      group => wallSteps(group, data.street.fences, (x, z) => inside(x, z) ? roadAt(x, z) : roadAcross(x + tile.offset[0], z + tile.offset[1]), data.street.roadSurfaces, { garden: mats.gardenWall, concrete: mats.bridge, sloped: city?.id === 'seoul' }, taken),
      group => railSteps(group, tile.rails),
      function* (group) { tile.records = yield* recordSteps(group, data, { ground: terrainAt, bare: uncut, travel: tile.travelAt, taken, concrete: mats.bridge, land: earth, detail: mats.detail, half }); },
      group => roadTexts(group, data, roadAt, words),
      function* (group) {
        const traffic = yield* trafficSteps(markMoving(group), data, tile.travelAt, battle && { meet: made => { tile.traffic = made; }, drive: seconds => battle.drive?.(tile, seconds), lost: index => battle.lostCars.get(tile.id)?.has(index) });
        traffic.light(profile.glow);
        tile.light.push(() => traffic.light(profile.glow));
        // Cars move only on the tiles within 700 m of where the camera looks, as a region drove only its own streets.
        tile.tick.push(seconds => {
          // 셰이더를 준비하는 동안 켜면 화면에 그리며 엮느라 한 장에 165ms까지 멈춘다.
          const far = Math.hypot(Math.max(0, Math.abs(tile.offset[0] - cameraTarget.x) - half), Math.max(0, Math.abs(tile.offset[1] - cameraTarget.z) - half)) >= 700;
          if (hiding.put(group, 'far', far)) traffic.update(seconds);
        });
        watchSight(tile, (eye, target) => traffic.keepClear(eye, target));
      },
      function* (group) {
        markMoving(group);
        const shines = makeObjectReflections(data, renderer.getPixelRatio(), replaced);
        group.add(shines.mesh);
        tile.light.push(() => shines.light(profile));
        tile.tick.push((seconds, camera) => shines.tick(seconds, camera));
        yield;
        const walkers = makeWalkers(group, data, roadAt, pavilion, terrainAt, battle && ((x, z) => battle.cutOff?.(tile, x, z) ? [1e6, 0, 0] : battle.avoid?.(tile, x, z)));
        tile.tick.push((seconds, camera) => walkers(seconds, camera));
        yield;
        const cover = yield* groundCoverSteps(data, terrainAt, [...fields, ...(village ? [village.yard] : []), ...pocketFloors(pockets), ...(seoul?.pavedFloors?.(landmarksHere) ?? [])], battle ? .8 : 0);
        group.add(cover.mesh);
        // Grass grows only around a close camera, so only the tiles it stands near look for lawns.
        tile.tick.push((seconds, camera) => {
          const near = Math.max(Math.abs(camera.position.x), Math.abs(camera.position.z)) < half + 120;
          if (near) cover.update(camera);
          else cover.mesh.visible = false;
        });
      },
    ];
    if (seoulCity) far.push(function* (group) {
      const skyline = yield* roofSkylineSteps(data.structures.buildings, replaced);
      if (!skyline) return;
      group.add(skyline);
      tile.skyline = skyline;
      // 원근 카메라에서는 그림자를 옥상 물건이 드리우므로 상자는 그림자를 던지지 않는다.
      tile.tick.push((_, camera) => { skyline.visible = camera.isPerspectiveCamera || camera.zoom <= 2; skyline.castShadow = !camera.isPerspectiveCamera; });
    });
    // The first near pass contains the summit pavilion and the plaza. They
    // must be present on arrival even when the eye is above the street range.
    if (tile.summitArrival) far.push(near.shift());
    tile.tasks.push(...farTasks(far, tile.streamSurface), ...near.map((run, index) => ({ klass: 2, label: 'near ' + index, run })));
    // Building trims, shop fronts and the objects of the street come by squares, each when the eye comes within reach of it.
    const pieces = [], edges = roadEdges(data, roadAt);
    for (let z = -half; z < half; z += pieceSize) for (let x = -half; x < half; x += pieceSize) pieces.push([x, z, x + pieceSize, z + pieceSize]);
    // A square at the tile's edge also takes the kerbs that run just past it.
    const edgeBox = ([x0, z0, x1, z1]) => [x0 <= -half ? -Infinity : x0, z0 <= -half ? -Infinity : z0, x1 >= half ? Infinity : x1, z1 >= half ? Infinity : z1];
    tile.pieces = pieces.map(box => ({ box, queued: false, run: () => pieceTasks(box) }));
    let parked = false;
    const kerbside = () => !parked && (parked = true) && data;
    function pieceTasks([x0, z0, x1, z1]) {
      const inside = ({ point: [x, z] }) => x >= x0 && x < x1 && z >= z0 && z < z1, pick = list => list.filter(inside);
      const fronts = { ...data, structures: { ...data.structures, buildings: pick(data.structures.buildings) } };
      const raisedFronts = { ...fronts, structures: { ...fronts.structures, buildings: pilotisItems(fronts.structures.buildings) } };
      const street = { ...data, street: { ...data.street, lamps: pick(data.street.lamps), signals: pick(data.street.signals), fences: pick(data.street.fences), wallsApart: true, crosswalks: pick(data.street.crosswalks), humps: pick(data.street.humps), parkingLots: pick(data.street.parkingLots) } };
      return [
        function* (group) {
          const lists = roofLists();
          yield* buildingDetailSteps(group, raisedFronts, replaced, faced, lists, cover && (id => cover.owner(tile, id)));
          if (tile.state !== 'gone') {
            for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
            roofs.add(tile, tile.offset, lists);
          }
        },
        function* (group) { shops.push(yield* groundFloorSteps(group, fronts, terrainAt, replaced, faced, signs)); },
        function* () {
          tile.streets ??= streetIndex(data);
          const lists = yield* facadePropSteps(raisedFronts.structures.buildings, replaced, faced, { ground: terrainAt, built: tile.buildingAt, street: tile.streets });
          if (tile.state !== 'gone') props.add(tile, tile.offset, lists);
        },
        function* (group) {
          const fixtures = yield* streetObjectSteps(group, street, roadAt, mats, stops, taken);
          fixtures.light(profile.glow);
          tile.light.push(() => fixtures.light(profile.glow));
        },
        group => parkingSteps(group, street, terrainAt, mats.laneWhite, point => underLowDeck(point) || atDoor(point) || seoulCity && overGrown({ x: point[0], z: point[1] }), kerbside()),
        // Kerbs and the railings between lanes are smaller than a pixel past the reach of small parts.
        group => edges(group, mats, edgeBox([x0, z0, x1, z1])),
      ].map((run, index) => ({ klass: 2, label: 'piece ' + index, run }));
    }
    yield;
    tile.wet = areaIndex(data.surface.water);
    tile.buildingAt = areaIndex(data.structures.buildings);
    // The original GIS polygon reaches into the open plaza. Use the modelled roof for clearance.
    if (pavilion) {
      const [x, z] = pavilion.point, original = tile.buildingAt(x, z);
      if (original && replaced.has(original.id)) tile.pavilion = { x, z, id: original.id, top: pavilion.floor + 9.6 };
    }
    yield;
    tile.details = makeDetailRange(tile.group, { carRadius: city?.id === 'seoul' ? 2.6 : 0, kept: battle && (mesh => battle.keep(mesh)), packed: true });
    watchSight(tile, tile.details.keepClear);
    tile.replaced = replaced;
    battle?.opened(tile);
    tile.state = 'building';
    world.add(tile.group);
    plan.then(() => { tile.planned = true; if (tile.group.visible) renderer.shadowMap.needsUpdate = true; });
  }

  const planPictures = textures => [textures.texture, textures.paved, textures.plan];
  /** A slot a tile leaves gives back its plan pictures and its ground's buffers. The next tile draws and sends its own anyway,
   * and the pooled ground, still a child of the old tile's group, kept that whole group alive. */
  function emptySlot(slot) {
    slot.tile = null;
    planPictures(slot.textures).forEach(letGo);
    slot.groundMesh?.removeFromParent();
    slot.groundMesh?.geometry.dispose();
    slot.groundMesh = undefined;
    releasePlanBuffers(slot.textures);
  }

  /** Gives a tile back its own plan and frees its fine one, whose pictures leave the GPU until another tile is drawn into them. */
  function coarse(tile) {
    const fine = fines.find(each => each.tile === tile);
    if (!fine) return;
    fine.tile = null;
    planPictures(fine.textures).forEach(letGo);
    releasePlanBuffers(fine.textures);
    const { near, textures } = tile.slot;
    Object.assign(near.texture, { value: textures.texture });
    near.paved.value = textures.paved;
    near.plan.value = textures.plan;
    near.planTexel.value = half * 2 / planTexels;
  }

  let refining, battlePlans = false, lastStep = 0;
  /** The tiles nearest a close camera, or nearest where an enlarged view from above looks, get the fine plan, one at a time. */
  function refine(camera, target) {
    // The fine plans wait until what stands near the eye is made, so the two do not take memory at the same time.
    if (battlePlans || refining || [...tiles.values()].some(tile => tile.state !== 'failed' &&
      (tile.state !== 'built' || tile.tasks.some(task => task.klass === 2) && closeEnough(tile) && inView(tile)))) return;
    // They also wait until nothing has been built for a while, so the memory the last steps threw away is taken back first.
    if (performance.now() - lastStep < fineQuiet) return;
    refineNext(camera, target, false);
  }

  /** 전투 시작 때 시야 안팎 200m에 필요한 근거리 텍스처를 기존 슬롯에 먼저 올린다. 이미 올린 조각은 다시 받지 않는다.
   * 첫 화면의 로딩에서는 카메라가 아직 출발지에 없으므로 출발지 `from` 둘레를 카메라가 물러서는 만큼 넓혀 고른다. */
  async function prepareBattlePlans(camera, target, schedule, progress = () => {}, from) {
    battlePlans = true;
    try {
      if (refining) await refining;
      for (let i = 0; i < fineSlots; i++) {
        signal?.throwIfAborted();
        if (closed) throw new DOMException('지도 준비 중단', 'AbortError');
        const tile = refineNext(camera, target, true, from);
        if (!tile) break;
        await refining;
        while (tile.arriving && tile.state !== 'gone' && !closed) {
          signal?.throwIfAborted();
          await schedule(() => arrive());
        }
        if (tile.state === 'gone' || closed) throw new DOMException('전투 출발지 변경', 'AbortError');
        progress();
      }
      performance.mark('전투 평면도 준비 완료', { detail: { tiles: fines.filter(fine => fine.tile).map(fine => fine.tile.id) } });
    } finally { battlePlans = false; }
  }

  function refineNext(camera, target, required, from) {
    const close = camera.isPerspectiveCamera || camera.zoom > 2;
    const at = from ?? (camera.isPerspectiveCamera ? camera.position : target);
    // The finer plan shows within about 150 m of a close camera; tiles within 200 m of it get one.
    const want = close ? frame.around(at.x, at.z, fineReach + (from ? cameraBack : 0)).slice(0, fineSlots).map(({ id }) => tiles.get(id)).filter(tile => tile?.planned) : [];
    for (const fine of fines) if (fine.tile && !want.includes(fine.tile)) coarse(fine.tile);
    // A tile out of sight keeps the plan it has and gets a fine one when the camera turns to it.
    const tile = want.find(each => (required || inView(each)) && !fines.some(fine => fine.tile === each));
    const fine = fines.find(each => !each.tile);
    if (!tile || !fine) return;
    fine.tile = tile;
    const landmarksHere = landmarks.filter(place => place.point).map(place => ({ point: [place.point[0] - tile.offset[0], place.point[1] - tile.offset[1]], live: place.live }));
    // Re-inflate the original layers and check their digests again for the fine plan.
    const job = named(tile.id, entry => loadNamed(tile.id, entry, { signal: tile.controller.signal, packedLayers: tile.packedLayers }), tile.names)
      .then(({ bytes }) => fine.tile === tile && drawTilePlan(fine.textures, tile.data, bytes, landmarksHere, undefined, nearSummit(tile),
        undefined, false, () => fine.tile === tile && tile.state !== 'gone'))
      .then(drawn => {
        if (!drawn || fine.tile !== tile || tile.state === 'gone') {
          if (required) throw new Error('전투 출발지의 근거리 지면을 준비하지 못했습니다. ' + tile.id);
          return;
        }
        sendPlan(tile, fine.textures);
        // The ground reads the fine plan once its pictures are on the GPU.
        enqueue(tile, { bytes: 1, run() {
          if (fine.tile !== tile) return;
          const { near } = tile.slot;
          near.texture.value = fine.textures.texture;
          near.paved.value = fine.textures.paved;
          near.plan.value = fine.textures.plan;
          near.planTexel.value = half * 2 / finePlan;
        } });
      }).catch(error => {
        if (fine.tile === tile) fine.tile = null;
        if (required) throw error;
        if (!tile.controller.signal.aborted) console.error(error);
      });
    refining = job;
    const done = () => { if (refining === job) refining = undefined; };
    if (required) job.then(done, done);
    else job.then(() => setTimeout(done, fineRest), done);
    return tile;
  }

  let building, growing = true, opened = true, preparingView = false;
  const timings = {};
  // Reading a tile comes first, then what a far camera sees, then what shows only near. Nearer tiles go first within each.
  // What shows only within 320 m of a close camera (building trims, shop fronts, fixtures, stops, cars and people) is made
  // only for tiles that come this near the eye: a close camera, or where an enlarged view from above looks.
  const nearDetail = 330;
  let eye = new THREE.Vector3(Infinity, 0, Infinity);
  const pieceSize = 240;
  const pieceNear = (tile, [x0, z0, x1, z1]) => Math.hypot(Math.max(0, x0 - (eye.x - tile.offset[0]), (eye.x - tile.offset[0]) - x1), Math.max(0, z0 - (eye.z - tile.offset[1]), (eye.z - tile.offset[1]) - z1)) < nearDetail;
  // Once the first picture is up, the near work of a tile waits until the camera has stopped and the tile is in its view,
  // so the tiles behind a camera on the ground take no memory until it turns to them.
  let sightFrustum, movedAt = 0, inBattle = Boolean(roams);
  const sightMatrix = new THREE.Matrix4(), sightBox = new THREE.Box3(), lastEye = new THREE.Vector3(Infinity), lastTurn = new THREE.Quaternion();
  function watch(camera) {
    camera.updateMatrixWorld();
    if (camera.position.distanceToSquared(lastEye) > .0025 || camera.quaternion.angleTo(lastTurn) > .002) movedAt = performance.now();
    lastEye.copy(camera.position);
    lastTurn.copy(camera.quaternion);
    sightFrustum ??= new THREE.Frustum();
    sightFrustum.setFromProjectionMatrix(sightMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }
  function inView(tile, [x0, z0, x1, z1] = [-half, -half, half, half], immediate = false) {
    if (!sightFrustum) return true;
    // 전투에서는 탱크를 따라 카메라가 늘 움직이므로 멈추기를 기다리지 않는다.
    if (!immediate && !inBattle && performance.now() - movedAt < stillFor) return false;
    const [ox, oz] = tile.offset;
    sightBox.min.set(ox + x0 - 30, -100, oz + z0 - 30);
    sightBox.max.set(ox + x1 + 30, 900, oz + z1 + 30);
    return sightFrustum.intersectsBox(sightBox);
  }
  /** Queues the squares of near tiles that the eye has come within reach of. */
  function queuePieces() {
    if (eye.x === Infinity) return;
    for (const tile of tiles.values()) for (const piece of tile.pieces ?? []) {
      if (piece.queued || !pieceNear(tile, piece.box) || !inView(tile, piece.box)) continue;
      piece.queued = true;
      tile.tasks.push(...piece.run());
    }
  }
  const closeEnough = tile => Math.hypot(Math.max(0, Math.abs(tile.offset[0] - eye.x) - half), Math.max(0, Math.abs(tile.offset[1] - eye.z) - half)) < nearDetail;
  /** The step to take next: the nearest tile's earliest kind of work. */
  let here, route = [];
  const priorityOf = (tile, klass, label) => streamOrder(tile, klass, cameraTarget, landingTile ?? preparing, here, route, label);
  function nextTask() {
    let best, score = Infinity;
    for (const tile of tiles.values()) {
      const task = tile.resumed[0] ?? tile.tasks[0];
      if (!task || (task.klass === 2 && !tile.resumed.length && !(closeEnough(tile) && inView(tile)))) continue;
      const value = priorityOf(tile, task.klass, task.label);
      if (value < score) [best, score] = [tile, value];
    }
    if (!best) return undefined;
    lastStep = performance.now();
    const resumed = best.resumed.shift();
    if (resumed) return resumed;
    const task = best.tasks.shift(), group = new THREE.Group(), tile = best;
    return { tile, group, klass: task.klass, label: task.label, steps: beginPart(tile, group, (function* () {
      const steps = task.run(group);
      if (typeof steps?.next === 'function') yield* steps;
      if (tile.details) yield* tile.details.addSteps(group);
      yield* packGroupSteps(group);
      yield* boundSteps(group);
    })()) };
  }

  const busy = (tile, nearby = true) => tile.tasks.some(task => task.klass < 2 || nearby && closeEnough(tile)) ||
    tile.resumed.some(task => task.klass < 2 || nearby) || tile.parked || building?.tile === tile && (building.klass < 2 || nearby);

  // A finished part joins the picture when the bytes it sends to the GPU fit in what is left of this frame's share.
  // A part larger than the share goes up alone in a frame of its own.
  const uploadShare = 3e6;
  let uploaded = 0;
  const arriving = [], warming = [], hiding = shownParts();
  /** 숨길 까닭을 푼다. 그림자 지도는 늘 다시 그리지 않으므로, 나온 묶음의 그림자를 이때 그린다. */
  function reveal(group, why) {
    hiding.free(group, why);
    if (group.visible && group.parent?.visible) renderer.shadowMap.needsUpdate = true;
  }
  let weaveCamera, wove = 0;
  /** 지도는 화면이 아니라 필름의 그림에 그리므로 그 그림을 걸어 두고 엮어야 같은 셰이더가 나온다. */
  const weaving = weaveQueue(batch => {
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(film.picture);
    try { return renderer.compileAsync(batch, weaveCamera, scene); } finally { renderer.setRenderTarget(target); }
  }, { hold: hiding.hold, free: reveal });
  function weaveParts(camera) {
    const began = performance.now();
    weaveCamera = camera;
    weaving.advance(2);
    wove = performance.now() - began;
  }
  function enqueue(tile, part) {
    tile.arriving = (tile.arriving ?? 0) + 1;
    arriving.push({ tile, ...part });
  }
  /** 작은 가림 그림은 한 장씩, 고운 가림 그림과 평면도는 띠로 나눠 올린다. 평면도가 마지막이다. */
  function sendPlan(tile, { texture, paved, plan }, sent) {
    for (const mask of [texture, paved]) {
      if (textureBytes(mask) > uploadShare) sheets.picture(mask, part => enqueue(tile, part));
      else enqueue(tile, { texture: mask, bytes: textureBytes(mask) });
    }
    sheets.picture(plan, part => enqueue(tile, part), sent);
  }
  const surfaceBuffers = !board && surfaceUploader(renderer, () => film.warmTarget());
  if (surfaceBuffers) lifetime.defer(surfaceBuffers.dispose);
  const arrays = touch && battle ? gpuArrays(renderer.getContext()) : undefined;
  let settled = 0;
  const sheets = sheetUploader(renderer);
  lifetime.defer(sheets.dispose);
  function bytesOf(group, includeGround) {
    let bytes = 0;
    const seen = new Set();
    group.traverse(object => {
      const { geometry } = object;
      if (!geometry || seen.has(geometry) || geometry.userData.pooled && !includeGround) return;
      seen.add(geometry);
      for (const attribute of [...Object.values(geometry.attributes), geometry.index]) bytes += onPage(attribute)?.byteLength ?? 0;
    });
    return bytes;
  }
  function attach(tile, group, label) {
    if (tile.streamSurface) stageSurface(tile, group, label);
    if (!group.children.length) { joinPart(tile, group); return; }
    // The first view and flight warm their own meshes. During travel a turn can
    // leave the next road outside the camera until the driver is already close.
    const send = tile.streamSurface && flightFocus === undefined && !preparingView && lastTime > 0 && (label === 'far 0' || label === 'far 1' || label === 'far 2');
    sheets.each(group, part => enqueue(tile, part));
    enqueue(tile, { group, send, bytes: bytesOf(group, send) });
    tally(tile, group, label);
  }
  /** The arrays an object keeps on the page: its geometry's, unless pooled, and its instances'. */
  const arraysOf = object => [...Object.values(object.geometry && !object.geometry.userData.pooled ? { ...object.geometry.attributes, index: object.geometry.index } : {}), object.instanceMatrix, object.instanceColor]
    .filter(onPage);
  /** Adds up the bytes of the arrays under `root` by the kind `kindOf` gives each object, for measuring. */
  function bytesByKind(root, kindOf, into = {}) {
    const seen = new Set();
    root.traverse(object => {
      for (const attribute of arraysOf(object)) {
        if (seen.has(attribute)) continue;
        seen.add(attribute);
        into[kindOf(object)] = (into[kindOf(object)] ?? 0) + attribute.array.byteLength;
      }
    });
    return into;
  }
  /** What a tile's parts still keep on the page now, by mesh name. */
  function heldBytes(tile) {
    const pooled = tile.slot.groundMesh?.geometry;
    return bytesByKind(tile.group, object => object.name || object.type, pooled ? { 'Pooled ground': [...Object.values(pooled.attributes), pooled.index].reduce((sum, attribute) => sum + (onPage(attribute)?.byteLength ?? 0), 0) } : {});
  }
  /** What each kind of part holds as it joins: the arrays that go to the GPU and the instances the page keeps. */
  function tally(tile, group, label) {
    tile.made = bytesByKind(group, object => object.userData.part ? label + ' ' + object.userData.part : label, tile.made);
  }
  // A picture with its smaller copies: a third more than its own size.
  const textureBytes = texture => texture.image ? Math.round((texture.image.width ?? 0) * (texture.image.height ?? 0) * 4 * (texture.generateMipmaps && !texture.isDataTexture ? 4 / 3 : 1)) : 0;
  /** Lets the parts and pictures that fit this frame's share into the picture. */
  function arrive(until = Infinity) {
    uploaded = 0;
    const streaming = !board && flightFocus === undefined && (!openingFlight || arrivedFromFlight);
    if (streaming && arriving.length > 1) {
      orderUploads(arriving, cameraTarget, landingTile ?? preparing, frame.at(cameraTarget.x, cameraTarget.z), route);
    }
    while (arriving.length && performance.now() < until && (uploaded === 0 || uploaded + arriving[0].bytes <= uploadShare)) {
      const { tile, group, texture, run, bytes, send, drop } = arriving.shift();
      if (tile.state === 'gone' || tile.slot.tile !== tile || tile.controller.signal.aborted) { drop?.(); continue; }
      if (--tile.arriving === 0 && tile.state === 'built') flightCellsDirty = true;
      const apart = send && bytes > uploadShare;
      uploaded += apart ? 1 : bytes || 1;
      if (texture) renderer.initTexture(texture);
      else if (run) run();
      else join(tile, group, send, apart);
    }
    if (streaming) {
      for (const tile of tiles.values()) if (revealSurface(tile)) renderer.shadowMap.needsUpdate = true;
    }
  }
  function join(tile, group, send, apart) {
    joinPart(tile, group);
    share(group);
    faceSky(group);
    spans.attach(group);
    tile.group.add(group);
    reach.add(group);
    cover?.add(group, false, tile);
    keepOnGpuOnly(group, arrays);
    tile.group.updateMatrixWorld(true);
    battle?.joined(tile, group);
    // 움직이는 동안 새로 선 묶음은 셰이더를 따로 엮은 뒤에 보인다. 그동안은 먼 땅이 대신한다. 막 뒤에서 준비하는 조각은 화면을 열기 전에 엮는다.
    if (lastTime > 0 && !preparingView && tile.streamSurface && !tile.flightWarmed && flightFocus === undefined && !tile.redrawn) weaving.hold(tile, group);
    tile.light.forEach(light => light());
    if (apart) {
      // 조각 하나의 버퍼가 40MB 까지 간다. 숨긴 채 몇 프레임에 나눠 올리고 다 올라가면 보인다.
      const parts = [];
      hiding.hold(group, 'sending');
      surfaceBuffers.each(group, uploadShare, part => parts.push({ tile, ...part }), () => {
        reveal(group, 'sending');
      });
      tile.arriving = (tile.arriving ?? 0) + parts.length;
      arriving.unshift(...parts);
      return;
    }
    if (send) surfaceBuffers.upload(group);
    if (tile.flightWarmed && group.visible) {
      hiding.hold(group, 'warming');
      warming.push({ tile, group });
    }
    if (tile.group.visible) renderer.shadowMap.needsUpdate = true;
  }

  /** Builds tiles a step at a time until `until` (a time of performance.now()); at least one step if `surely`. Returns whether more are waiting.
   * A step that waits for the worker or a module yields its promise and is set aside until it settles. */
  function grow(until = Infinity, surely = false, opening = false) {
    if (!surely && performance.now() >= until) return true;
    do {
      building ??= nextTask();
      if (!building) break;
      const current = building;
      let done, value;
      try {
        const began = performance.now();
        ownership.id = undefined;
        ({ done, value } = current.steps.next());
        // How long each kind of step takes, for measuring.
        const spent = performance.now() - began;
        timings[current.label] = timings[current.label] ?? [0, 0];
        timings[current.label][0] += spent;
        timings[current.label][1] = Math.max(timings[current.label][1], spent);
      } catch (error) {
        building = undefined;
        modelFailed(current.tile, error);
        failPart(current, release);
        // 못 만든 부분은 빈 묶음으로 넘긴다. 나머지로 조각을 마친다.
        if (current.tile.state !== 'gone') {
          attach(current.tile, current.group, current.label);
          if (settleTile(current.tile)) flightCellsDirty = true;
        }
        continue;
      }
      if (current.tile.state === 'gone') { building = undefined; dropPart(current, release); continue; }
      if (done) {
        building = undefined;
        attach(current.tile, current.group, current.label);
        // What shows only near comes in many parts; after one is made the rest of the frame is left to the garbage collector.
        if (current.klass === 2 && nearSummit(current.tile)) keepNamsanPlanWorker();
        if (current.klass === 2 && !opening) until = 0;
        if (settleTile(current.tile)) flightCellsDirty = true;
      } else if (value?.then) {
        building = undefined;
        current.tile.parked = (current.tile.parked ?? 0) + 1;
        value.finally(() => { current.tile.parked--; current.tile.resumed.push(current); });
      }
    } while (performance.now() < until);
    return true;
  }

  /** Fetches and lets go of tiles for where the camera looks and where it is heading. */
  let last = new THREE.Vector3(Infinity, 0, 0), velocity = new THREE.Vector2(), lastTime = 0;
  let preparing, landingTile, battleTiles = [], launchReady, reachNow = needed;
  function stream(target, seconds, above) {
    const { open: near, keep } = tileReach(touch, { above, battle: inBattle, staging: Boolean(preparing || battleTiles.length) });
    reachNow = near;
    if (lastTime && seconds > lastTime) {
      if (last.x !== Infinity) travelSpeed(velocity, target.x - last.x, target.z - last.z, seconds - lastTime, reachNow / heading);
    }
    lastTime = seconds;
    last.copy(target);
    here = frame.at(target.x, target.z);
    const nearby = frame.around(target.x, target.z, reachNow);
    const battlePath = battle?.ahead?.(frame) ?? [];
    // 전투가 길을 찾기 전에 놓으면 준비한 앞길을 닫았다가 다시 받는다.
    if ((launchTiles.size || launchLoads.size) && battlePath.length) releaseLaunch(battlePath);
    // 재출격은 전투를 내려놓고 준비한다. 그동안에는 붙들어 둔 것을 바꾸지 않는다.
    if (inBattle) standby.hold(battle?.standby?.());
    const path = manualAhead(frame, target, velocity, reachNow, battlePath);
    route = inBattle ? roadQueue(here, path, nearby, detailReach) : path;
    const ahead = frame.around(target.x + velocity.x * heading, target.z + velocity.y * heading, reachNow);
    const priority = landingTile ?? preparing;
    const want = [...new Set([...(priority ? [priority] : []), here, ...route, ...nearby.map(({ id }) => id), ...ahead.map(({ id }) => id), ...battleTiles, ...launchTiles, ...standby.ids])];
    leaveTiles(tiles, tile => {
      const away = Math.hypot(Math.max(0, Math.abs(tile.offset[0] - target.x) - half), Math.max(0, Math.abs(tile.offset[1] - target.z) - half));
      if (away <= keep || want.includes(tile.id) || battle?.keepTile?.(tile)) {
        fromFlight.delete(tile);
        return true;
      }
      return false;
    // 전투를 준비할 때(`opened` 가 거짓)는 자리를 바로 비운다.
    }, tile => opened || inBattle || fromFlight.has(tile) && !inView(tile, undefined, true), retire, close);
    streamRequests(tiles, opened ? want : want.slice(0, 1), fetching, id => {
      if (!index.tiles[id]) return false;
      if (!slots.some(slot => !slot.tile)) {
        // The farthest tile no one needs gives up its slot.
        const spare = [...tiles.values()].filter(tile => !want.includes(tile.id) && !battle?.keepTile?.(tile))
          .sort((a, b) => Math.hypot(b.offset[0] - target.x, b.offset[1] - target.z) - Math.hypot(a.offset[0] - target.x, a.offset[1] - target.z))[0];
        if (!spare) return false;
        close(spare, opened && !retire.busy);
      }
      return open(id);
      // 전투는 장마다 다시 부르므로 한 장에 하나씩 요청한다. 넷을 한꺼번에 요청하면 투입한 첫 장에서 7~9ms를 쓴다.
    }, requestTile, performance.now(), inBattle ? 1 : undefined);
  }

  /** As far as built tiles reach on every side of the aim, at least 800 m and at most 1,600 m.
   * Once the far ground has come it stands in for the tiles near the aim that are still being built, so they do not shorten it. */
  function reachAt(target, covered) {
    let end = longest;
    for (const { id, away } of frame.around(target.x, target.z, longest + 1)) if (tiles.get(id)?.state !== 'built' && !(covered && away < reachNow)) end = Math.min(end, away);
    return Math.max(shortest, end);
  }

  /** A cell replaces both the far ground and its boxes on the frame its own surface is visible.
   * `filled` also counts squares outside the city. Flights keep their separate warm-up. */
  const cellView = { cells: 0, filled: 0, corner: [0, 0], missing: false };
  function builtCells(target, flight = false) {
    const [mx, mz] = frame.middle(frame.at(target.x, target.z)), { corner } = cellView;
    corner[0] = mx - half - 2 * frame.size; corner[1] = mz - half - 2 * frame.size;
    let cells = 0, filled = 0, missing = false;
    for (let row = 0; row < 5; row++) for (let column = 0; column < 5; column++) {
      const id = frame.at(corner[0] + (column + .5) * frame.size, corner[1] + (row + .5) * frame.size), bit = 1 << (row * 5 + column);
      const tile = tiles.get(id);
      const visible = coversFar(tile, flight);
      if (visible) { cells |= bit; filled |= bit; }
      else if (!index.tiles[id]) filled |= bit;
      else if (Math.hypot(Math.max(0, Math.abs(corner[0] + (column + .5) * frame.size - target.x) - half), Math.max(0, Math.abs(corner[1] + (row + .5) * frame.size - target.z) - half)) < reachNow) missing = true;
    }
    cellView.cells = cells; cellView.filled = filled; cellView.missing = missing;
    return cellView;
  }

  function each(fn) { for (const tile of tiles.values()) if (tile.data) fn(tile); }
  // Its building and water lookups come at the end of the tile's preparation.
  function tileAt(x, z) { const tile = tiles.get(frame.at(x, z)); return tile?.buildingAt ? tile : undefined; }

  // Once the base layer is visible, a lamp, facade or fine texture joining must not bring back the far geometry.
  const readyToFly = tile => tile.flightWarmed === true;
  const inFlightReach = (tile, { x, z }) => Math.abs(tile.offset[0] - x) < flightReach + half && Math.abs(tile.offset[1] - z) < flightReach + half;

  const flightLamp = new THREE.DirectionalLight();
  flightLamp.castShadow = true;
  flightLamp.shadow.mapSize.setScalar(1);
  flightLamp.shadow.camera.layers.mask = lighting.sun.shadow.camera.layers.mask;
  lifetime.defer(() => flightLamp.shadow.dispose());

  // 첫 화면에서 전투 시점으로 한 번 그린 물체는 투입할 때 다시 그리지 않는다. 형상이나 재질이 바뀐 것만 다시 그린다.
  const battleDrawn = new WeakMap();
  let shapes;
  lifetime.defer(() => shapes?.dispose());
  function rehearse() {
    shapes = standIns(stopShapes);
    const street = rehearseStreet(mats.detail, stopShapes, { kept: Boolean(battle), packed: true });
    lifetime.defer(street.dispose);
    // 조각이 붙을 때와 같은 차례로 재질을 고친다. 차례가 다르면 셰이더의 열쇠가 달라 쓰지 못한다.
    reach.add(street.group);
    cover?.add(street.group, false);
    scene.add(street.group);
  }
  async function prepareDetails(kind, at, schedule, progress) {
    const made = [];
    if (kind === 'prepareBattle') for (const model of busStopModels) await schedule(() => { model.prepare(); return true; });
    if (kind === 'prepareBattle' && !shapes) rehearse();
    for (const tile of [...tiles.values()]) {
      if (!tile.details || tile.state !== 'built' || openingFlight && !readyToFly(tile)) continue;
      const [x, z] = tile.offset;
      const work = tile.details[kind](at.x - x, at.z - z);
      const advance = () => {
        if (closed || tile.state === 'gone') return true;
        const { value, done } = work.next();
        if (value) made.push(value);
        return done;
      };
      while (!await schedule(advance)) signal?.throwIfAborted();
      progress?.();
    }
    return made;
  }
  function shaderKind(mesh) {
    const { attributes } = mesh.geometry, materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    return [materials.map(material => material.id).join('+'), mesh.type, Boolean(mesh.isInstancedMesh), Boolean(mesh.instanceColor),
      mesh.castShadow, mesh.receiveShadow, Object.keys(attributes).sort().join('+'), attributes.color?.itemSize].join('/');
  }
  async function warmMeshes(roots, source, output, schedule, stopped, onlyVisible = false, layer, drawn, once, onBatch) {
    const camera = source.clone();
    camera.userData.flightPreparation = true;
    const view = new THREE.Scene(), lights = view.children;
    const noChildren = [];
    view.matrixWorldAutoUpdate = false;
    view.fog = scene.fog;
    view.environment = scene.environment;
    view.environmentIntensity = scene.environmentIntensity;
    view.environmentRotation.copy(scene.environmentRotation);
    scene.updateMatrixWorld();
    scene.traverseVisible(object => { if (object.isLight) lights.push(object); });
    const meshes = flightDrawables(roots, camera, onlyVisible, layer).filter(mesh => {
      const last = drawn?.get(mesh);
      return !(last && last[0] === mesh.geometry && last[1] === mesh.material);
    });
    const gone = standing.watch(meshes);
    // 셰이더는 재질과 물체의 종류마다 하나다. 같은 것을 물체마다 다시 준비하지 않는다.
    const byKind = new Map();
    for (const mesh of meshes) {
      const kind = once && !gone(mesh) ? shaderKind(mesh) : mesh;
      if (byKind.has(kind)) byKind.get(kind).push(mesh); else byKind.set(kind, [mesh]);
    }
    const kinds = [...byKind.values()];
    // 완료를 알려 주지 않는 GPU(갤럭시의 Xclipse)에서 compileAsync는 준비된 재질도 10ms씩 기다린다. 이어지는 draw가 어차피 끝을 기다린다.
    const tells = renderer.extensions?.has('KHR_parallel_shader_compile') !== false;
    function compile(mesh) {
      if (stopped()) return;
      const before = renderer.getRenderTarget(), { children, geometry } = mesh;
      try {
        mesh.geometry = shapes?.of(mesh) ?? geometry;
        // 아래 메쉬도 목록에 있다. 부모를 준비할 때 자식 전체를 다시 엮지 않는다.
        mesh.children = noChildren;
        renderer.setRenderTarget(output);
        const run = () => tells ? renderer.compileAsync(mesh, camera, view) : void renderer.compile(mesh, camera, view);
        return Promise.all([run(), withSolid(mesh, run)]);
      } finally {
        renderer.setRenderTarget(before);
        mesh.children = children;
        mesh.geometry = geometry;
      }
    }
    function draw(mesh) {
      if (stopped()) return;
      const target = renderer.getRenderTarget(), shadow = renderer.shadowMap, sort = renderer.sortObjects;
      const { render: drawShadow, needsUpdate: shadows } = shadow;
      const { visible, frustumCulled, geometry: own, children } = mesh, shape = shapes?.of(mesh), geometry = shape ?? own, { start, count } = geometry.drawRange;
      const instances = mesh.isInstancedMesh ? mesh.count : geometry.instanceCount;
      try {
        lights.push(mesh);
        mesh.children = noChildren;
        mesh.geometry = geometry;
        mesh.visible = true;
        mesh.frustumCulled = false;
        geometry.setDrawRange(start, Math.min(count, 3));
        if (mesh.isInstancedMesh) {
          // 차량과 전투 직전에 만든 묶음은 첫 화면을 갱신할 때까지 표시 수가 0이다. 그래도 하나는 그려야 GPU의 그리기 준비까지 끝난다.
          const reserved = geometry.attributes.position && mesh.instanceMatrix.count;
          mesh.count = shape || reserved || mesh.userData.reserved ? 1 : Math.min(1, instances);
        }
        else if (geometry.isInstancedBufferGeometry) geometry.instanceCount = Math.min(1, instances);
        if (mesh.castShadow && flightLamp.shadow.camera.layers.test(mesh.layers)) {
          shadow.render = () => {
            shadow.needsUpdate = true;
            drawShadow.call(shadow, [flightLamp], mesh, camera);
          };
        }
        shadow.needsUpdate = false;
        renderer.sortObjects = false;
        renderer.setRenderTarget(output);
        renderer.render(view, camera);
        shadow.render = () => {};
        withSolid(mesh, () => renderer.render(view, camera));
      } finally {
        renderer.setRenderTarget(target);
        renderer.sortObjects = sort;
        shadow.needsUpdate = shadows;
        shadow.render = drawShadow;
        geometry.setDrawRange(start, count);
        if (mesh.isInstancedMesh) mesh.count = instances;
        else if (geometry.isInstancedBufferGeometry) geometry.instanceCount = instances;
        mesh.frustumCulled = frustumCulled;
        mesh.visible = visible;
        mesh.children = children;
        mesh.geometry = own;
        lights.pop();
      }
    }
    await warmTurns(kinds, {
      compile, gone, stopped, schedule, onBatch,
      ready() { const made = lastProgram(renderer); return async () => { if (tells) await programsReady(renderer, made, stopped); }; },
      draw(mesh) { draw(mesh); if (!stopped()) drawn?.set(mesh, [mesh.geometry, mesh.material]); },
    });
  }

  function light(next, nextProfile, floor) {
    profile = nextProfile;
    han?.light(profile);
    far?.light(profile);
    landmarksFar?.light(profile);
    lighting.apply(next, profile, mats, { light() {} }, sky);
    film.light(profile, floor, tileAt(cameraTarget.x, cameraTarget.z)?.data.elevation.waterY ?? 0);
    reliefSun.value.set(profile.sun.position[0], profile.sun.position[2]).normalize();
    reliefLamps.value = profile.pools;
    each(tile => tile.light.forEach(set => set()));
  }

  return {
    board, scene, film, sun: lighting.sun, roadAt, travelAt, ground,
    /** 그 자리의 조각이 땅의 높이를 답할 수 있는지. 아니면 `ground` 는 가까운 조각의 높이를 준다. */
    stands: (x, z) => Boolean(tiles.get(frame.at(x, z))?.ground),
    tiled: true,
    frame,
    mats, partsWall, props, roofs, lighting, shareTwin, inDrawReach: reach.intersects,
    /** 조각을 다시 짓는다(전투의 복구: 빼고 지은 건물을 되돌린다). */
    again: rebuild,
    leafAt: (x, z) => { const tile = tileAt(x, z); return tile?.leafAt ? tile.leafAt(x - tile.offset[0], z - tile.offset[1]) : -Infinity; },
    get posts() { const found = []; each(tile => { for (const [x, z] of tile.posts) found.push([x + tile.offset[0], z + tile.offset[1]]); }); return found; },
    get walls() { const found = []; each(tile => { for (const path of tile.walls) found.push(path.map(([x, z]) => [x + tile.offset[0], z + tile.offset[1]])); }); return found; },
    wet: (x, z) => { const tile = tileAt(x, z); return tile ? tile.wet(x - tile.offset[0], z - tile.offset[1]) : undefined; },
    topAt(x, z) {
      const tile = tileAt(x, z), building = tile?.buildingAt(x - tile.offset[0], z - tile.offset[1]);
      const roof = tile?.pavilion;
      if (battle?.fallen.get(tile?.id)?.has(building?.id)) return -Infinity;
      if (roof && building?.id === roof.id) {
        return Math.hypot(x - tile.offset[0] - roof.x, z - tile.offset[1] - roof.z) <= 7.1 ? roof.top : -Infinity;
      }
      return building ? tile.tops?.get(building.id) ?? building.baseY + building.heightM : -Infinity;
    },
    get streetViews() {
      const tile = [...tiles.values()].find(each => each.streetViews && Object.keys(each.streetViews).length);
      if (!tile) return {};
      const moved = view => view && { eye: [view.eye[0] + tile.offset[0], view.eye[1], view.eye[2] + tile.offset[1]], target: [view.target[0] + tile.offset[0], view.target[1], view.target[2] + tile.offset[1]] };
      return Object.fromEntries(Object.entries(tile.streetViews).filter(([, view]) => view).map(([key, view]) => [key, moved(view)]));
    },
    /** The subjects near a scene point, in the metres of the tile that holds it, and that tile's place in the scene. */
    subjectsAt(x, z) { const tile = tileAt(x, z); return tile ? { subjects: tile.subjects, offset: tile.offset } : { subjects: [], offset: [0, 0] }; },
    /** 카메라와 전차 사이에서 옅어질 때 그 건물과 함께 옅어질 번호. 건물이 없거나 조각이 없으면 0. */
    coverOwner(tileId, building) { const tile = building && cover && tiles.get(tileId); return tile ? cover.owner(tile, building) : 0; },
    get subjects() { return []; },
    tops: new Map(),
    /** The tiles that hold where the camera first looks, built before the first picture. */
    async opening(target, close) {
      startsClose = close;
      cameraTarget.copy(board?.center ?? target);
      // A board needs all its edges for the first picture. The continuous map starts at the aim.
      if (board) {
        for (const id of board.ids) open(id);
      } else {
        if (close) eye.copy(target);
        opened = false;
        stream(target, 0);
        opened = true;
      }
      // The south edge of the summit tile lies only 112 m from the tower.
      // Build the adjoining canopy before descent, leaving street details until landing.
      const [east, north] = index.regions[region];
      const summit = opensOnTower && close && !board &&
        Math.hypot(east + target.x - towerSite[0], north - target.z - towerSite[1]) < 10;
      // The wide approach has no street-level eye. The first live camera
      // update queues close details for the actual eye, not the tower shaft.
      if (summit) eye.set(Infinity, 0, Infinity);
      const first = board ? [...tiles.values()] : frame.around(target.x, target.z, summit ? 300 : 1).map(({ id }) => {
        if (summit && !tiles.has(id)) open(id);
        const tile = tiles.get(id);
        if (summit && tile && id === frame.at(target.x, target.z)) tile.summitArrival = true;
        return tile;
      }).filter(Boolean);
      const queueing = board ? undefined : setInterval(queuePieces, 16);
      try {
        // Build in short turns while the remaining tiles arrive.
        while (first.some(tile => tile.state === 'fetching' || busy(tile))) {
          // No animation is running yet. The four summit tiles get a longer turn before the first frame.
          const batch = seoulCity && close && !board;
          grow(performance.now() + (summit ? 24 : 12), true, batch);
          await new Promise(resolve => setTimeout(resolve, batch ? 1 : 8));
          signal?.throwIfAborted();
        }
        openedScene = true;
        if (!board) models.prefetch(cityModels);
      } finally {
        clearInterval(queueing);
      }
      if (board) {
        if (first.some(tile => !tile.terrainAt)) throw new Error('남산 지도 조각을 열지 못했습니다.');
        scene.add(boardSides(board, sample('terrainAt')));
        reach.aim(board.center, longest);
        renderer.clippingPlanes = board.planes;
      }
      // Before the first picture everything made so far joins at once.
      while (arriving.length) arrive();
    },
    /** The places of the open region, so no tree is planted on them. */
    places(list) { landmarks.splice(0, landmarks.length, ...list); },
    keepClear(eye, target) {
      sight = [eye?.clone(), target?.clone()];
      each(tile => tile.clear.forEach(clear => clear()));
    },
    async compile(camera) {
      if (surfaceBuffers) surfaceBuffers.warm();
      if (!lettered) { lettered = true; rehearsePrints(); preparePlanters(); }
      sky.follow(camera);
      lighting.follow(camera);
      if (!camera.userData.seoulFlight) return compileTileScene(renderer, scene, camera);
      const children = world.children;
      let compiling;
      try {
        world.children = [];
        compiling = compileTileScene(renderer, scene, camera);
      } finally { world.children = children; }
      await compiling;
      this.fly(camera, cameraTarget);
    },
    // 비행 경로 전체가 아니라 첫 시야와 출발 지점만 기존 슬롯에 붙인다.
    reserveFlightView(points, origin, plans) {
      entryTiles.clear();
      if (!points) return;
      releaseLaunch();
      const destinations = points.map(point => frame.at(point.x, point.z));
      // 전투의 첫 장은 출발지에서 `needed` 안의 조각도 요청한다.
      if (origin) for (const id of [...landingArea(frame, origin), ...frame.around(origin.x, origin.z, needed).map(tile => tile.id)]) if (index.tiles[id]) launchTiles.add(id);
      if (origin && plans) {
        // 전투가 첫 장에 요청하는 앞길과 같은 거리다. 작전 화면이 처음 골라 두는 길을 먼저 담는다.
        const [x, z] = plans.snapped, held = new Set([...flightPlan.ordered.slice(0, flightPlan.first).map(([id]) => id), ...destinations, ...launchTiles]);
        const routes = [plans.routes[1], plans.routes[0], ...plans.routes.slice(2)];
        for (const id of openingRoads(frame, plans.snapped, routes, [origin.x - x, origin.z - z], frame.size * battleAhead)) {
          if (!index.tiles[id]) continue;
          if (held.size >= slots.length && !held.has(id)) { if (!tiles.has(id)) launchLoads.add(id); continue; }
          held.add(id);
          launchTiles.add(id);
        }
      }
      // 출발지와 처음 달릴 길을 먼저 확보하고, 남는 칸에 비행이 곧 지날 조각을 받는다.
      for (const id of openingTiles(flightPlan, [...destinations, ...launchTiles], slots.length)) entryTiles.add(id);
      for (const id of entryTiles) openFlight(id);
      launchReady = Promise.all([...launchLoads].filter(id => !firstLoads.has(id)).map(loadEarly));
      return [...entryTiles];
    },
    /** 칸이 모자라 짓지 못한 앞길 조각의 파일을 다 받을 때까지 기다린다. */
    launchReady: () => launchReady,
    /** 탐색으로 내려왔거나 전투를 떠나면 붙들어 둔 조각을 놓는다. */
    releaseLaunch() { releaseLaunch(); standby.clear(); keeper.clear(); },
    reserveLandingView(origin) {
      entryTiles.clear();
      if (!origin) return;
      const ids = landingArea(frame, origin);
      if (ids.some(id => !launchTiles.has(id))) releaseLaunch();
      for (const id of ids) entryTiles.add(id);
      for (const id of ids) { renew(id); openFlight(id); }
      return ids;
    },
    approach(target) {
      const id = target && frame.at(target.x, target.z);
      landingTile = id;
      if (id) openFlight(id);
      return id;
    },
    flightReady(id, required = false) {
      const tile = tiles.get(id);
      if (!index.tiles[id] || outOfReach(tile) || tile?.broken) {
        if (required) throw new Error('서울 하강 지점을 열 수 없습니다.');
        return;
      }
      if (tile?.planned && tile.state === 'built' && !tile.arriving) return tile;
    },
    nextFlightTile() {
      let best, score = Infinity;
      for (const tile of tiles.values()) {
        if (tile.streamSurface && flightFocus === undefined) continue;
        if (tile.flightWarmed || !inFlightReach(tile, cameraTarget) || !this.flightReady(tile.id)) continue;
        const value = priorityOf(tile, 0);
        if (value < score) { best = tile.id; score = value; }
      }
      return best;
    },
    nextFlightPart(camera, output, schedule) {
      while (warming.length) {
        const { tile, group } = warming.shift();
        if (tile.state === 'gone') continue;
        return warmMeshes([group], camera, output, schedule, () => closed || tile.state === 'gone').then(() => {
          if (closed || tile.state === 'gone') return;
          reveal(group, 'warming');
        });
      }
    },
    receiveFlight,
    /** 비행이 `point` 를 볼 때 내려앉을 자리. 그 자리와 다음 자리의 네 조각을 연다. */
    aimLanding(point) {
      const spot = keeper.aim(point);
      for (const id of keeper.ids) openFlight(id);
      return spot;
    },
    /** 내려앉을 자리의 조각 가운데 아직 준비하지 못한 것. */
    nextLandingTile: () => keeper.ids.find(id => !landingReady(id)),
    get landingSpot() { return keeper.spot; },
    prepareFlight(until) {
      if (landingTile) openFlight(landingTile);
      arrive(until);
      grow(until);
    },
    async warmFlightTile(tile, camera, output, schedule) {
      tile.warming = true;
      try { await warmMeshes([tile.group], camera, output, schedule, () => closed || tile.state === 'gone'); }
      finally { tile.warming = false; }
      if (closed || tile.state === 'gone') return;
      tile.flightWarmed = true;
      if (arrivedFromFlight && flightFocus === undefined) tile.group.visible = true;
      flightCellsDirty = true;
      renderer.shadowMap.needsUpdate = true;
    },
    prepareBattleDetails: (tank, schedule, progress) => prepareDetails('prepareBattle', tank, schedule, progress),
    prepareExploreDetails: (eye, schedule) => prepareDetails('prepareExplore', eye, schedule),
    /** 탐색으로 돌아간 첫 그림의 재질을 준비한다. `made`를 주면 그 소품만 준비한다. */
    warmExplore(camera, output, schedule, made) {
      const roots = made ?? scene.children.filter(object => object !== world);
      if (!made) for (const tile of tiles.values()) if (tile.state === 'built') roots.push(tile.group);
      const warm = warmMeshes(roots, camera, output, schedule, () => closed, false, undefined, undefined, !made);
      return made ? warm : warm.then(weaving.release);
    },
    warmBattleScene(camera, output, schedule, unitsOnly, onBatch) {
      if (unitsOnly) return warmMeshes([scene], camera, output, schedule, () => closed, true, unitLayer);
      const roots = scene.children.filter(object => object !== world);
      roots.push(letters);
      for (const tile of tiles.values()) if (readyToFly(tile) || !openingFlight && tile.state === 'built') roots.push(tile.group);
      return warmMeshes(roots, camera, output, schedule, () => closed, false, undefined, battleDrawn, undefined, onBatch).then(weaving.release);
    },
    /** 로딩 막 뒤에서 전투 코드와 소리를 준비하는 동안 첫 시야의 조각을 받아 짓는다. 카메라가 정해지면 `prepareBattleView` 가 나머지를 마친다. */
    async growBattle([x, z], until) {
      const around = point => frame.around(point.x, point.z, needed).map(({ id }) => id);
      const ids = battleTiles = landingTiles(index, around(cameraTarget), around({ x, z }), slots.length);
      const settled = tile => tile?.broken || outOfReach(tile) || tile?.planned && tile.state === 'built' && !tile.arriving && !busy(tile, false);
      while (!until.aborted && !closed && !ids.every(id => settled(tiles.get(id)))) {
        streamRequests(tiles, ids, fetching, open, requestTile);
        grow(performance.now() + 8, true, true);
        arrive();
        await new Promise(resolve => setTimeout(resolve, 4));
      }
      if (!until.aborted) performance.mark('전투 첫 시야 조각 미리 준비');
    },
    /** 직접 진입과 복구 때 첫 카메라의 통상 범위만 같은 순서·슬롯으로 마저 올린다. */
    async prepareBattleView(camera, target, schedule, progress, tank = target, until = signal, covered = false) {
      if (board) return;
      await farOpening;
      if (far?.local && !farLoads.expanding && (far.cropped || !insideGroup(far.local, index.regions[region], target, 300) ||
          far.tower && !towerWindow(camera, target, index.regions[region], far.tower.center))) {
        await fetchFar();
        progress();
      }
      const around = point => frame.around(point.x, point.z, needed).map(({ id }) => id);
      const ids = battleTiles = landingTiles(index, around(cameraTarget), around(target), slots.length);
      camera.updateMatrixWorld();
      const frustum = new THREE.Frustum().setFromProjectionMatrix(sightMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      preparingView = Boolean(roams);
      try {
        let completed = 0;
        while (completed < ids.length) {
          until?.throwIfAborted();
          if (closed) throw new DOMException('지도 준비 중단', 'AbortError');
          const count = await schedule(() => {
            const before = eye, sight = sightFrustum, playing = inBattle;
            eye = camera.position;
            sightFrustum = frustum;
            inBattle = true;
            try {
              streamRequests(tiles, ids, fetching, open, requestTile);
              queuePieces();
              grow(performance.now() + (covered ? 12 : roams ? 5 : 2), true, true);
              arrive();
              queuePieces();
              let ready = 0;
              for (const id of ids) {
                const tile = tiles.get(id);
                if (outOfReach(tile) || tile?.broken && id === frame.at(target.x, target.z)) throw new Error('전투 지도를 열 수 없습니다. ' + id);
                // 자료를 읽지 못한 둘레의 조각은 먼 땅이 대신한다. 더 기다려도 오지 않는다.
                if (tile?.broken) ready++;
                else if (tile?.planned && tile.state === 'built' && !tile.arriving && !busy(tile, inView(tile))) ready++;
              }
              return ready;
            } finally {
              eye = before;
              sightFrustum = sight;
              inBattle = playing;
            }
          });
          if (count > completed) progress();
          completed = count;
          if (completed < ids.length && !covered) await new Promise(requestAnimationFrame);
        }
        performance.mark('전투 둘레 조각 준비');
        await this.prepareBattleDetails(tank, schedule, progress);
        performance.mark('전투 소품 준비');
        await prepareBattlePlans(camera, target, schedule, progress);
        performance.mark('전투 평면도 준비');
        return tiles.get(frame.at(target.x, target.z));
      } catch (error) {
        battleTiles = [];
        throw error;
      } finally { preparingView = false; }
    },
    prepareBattlePlans,
    /** 준비만 하고 탐색에 머무르면 출발지 조각을 더 붙들지 않는다. */
    releaseBattleView() { battleTiles = []; },
    /** `covered` 는 로딩 막이 덮여 있다는 뜻이다. 그릴 지도가 없으므로 쉬지 않고 짓는다. */
    async prepareBattle([x, z], progress, until = signal, covered = false) {
      const id = preparing = frame.at(x, z);
      renew(id);
      try {
        while (!tiles.get(id)?.buildingAt || busy(tiles.get(id))) {
          until?.throwIfAborted();
          if (!tiles.has(id) && !open(id)) {
            let farthest, distance = frame.size * 2;
            for (const tile of tiles.values()) {
              const away = Math.hypot(tile.offset[0] - cameraTarget.x, tile.offset[1] - cameraTarget.z);
              if (away > distance) { farthest = tile; distance = away; }
            }
            if (farthest) { close(farthest); open(id); }
          }
          const tile = tiles.get(id);
          if (outOfReach(tile) || tile?.broken || !index.tiles[id]) throw new Error('전투 시작 자리를 열 수 없습니다.');
          if (tile?.state === 'failed') streamRequests(tiles, [id], fetching, open, requestTile);
          progress(tile?.terrainAt ? .55 : .3);
          grow(performance.now() + (covered ? 12 : 5), true, covered);
          await new Promise(resolve => setTimeout(resolve, covered ? 1 : 45));
        }
      } finally { preparing = undefined; }
    },
    async warmFlight(flight) {
      const { camera, target } = flight;
      if (flight !== openingFlight) flightPlan = flightTiles(flight, frame);
      flightNext = 1;
      flightLap = 0;
      cameraTarget.copy(target);
      eye.set(Infinity, 0, Infinity);
      let panorama = Boolean(far?.flight);
      const ground = panorama ? Promise.resolve() : fetchFar(undefined, false, undefined, undefined, true)
        .finally(() => { panorama = true; });
      const id = flightPlan.ordered[0][0];
      openFlight(id);
      const first = tiles.get(id);
      // The distant ground covers any tile that is still joining the first view.
      while (!panorama && (first.state === 'fetching' || busy(first)) && performance.now() < 1850) {
        grow(performance.now() + 4, true, true);
        arrive();
        await new Promise(resolve => setTimeout(resolve, 0));
        signal?.throwIfAborted();
      }
      await ground;
      if (!far || !han || !landmarksFar) throw new Error('서울 상공 자료를 열 수 없습니다.');
      flightFocus = undefined;
      openedScene = true;
      models.prefetch(cityModels);
      this.fly(camera, target);
    },
    streamFlight(seconds, until) {
      if (preparing) return;
      const { ordered } = flightPlan;
      if (flightNext === ordered.length) { flightNext = 0; flightLap++; }
      if (ordered[flightNext][1] + flightLap * flightPeriod <= seconds + flightLead && performance.now() < until) {
        let pending = 0;
        for (const tile of tiles.values()) if (tile.state === 'fetching' || busy(tile)) pending++;
        if (pending < fetching && openFlight(ordered[flightNext][0])) flightNext++;
      }
    },
    fly(camera, target, seconds = 0, landing = false, destination) {
      retire.advance();
      weaveParts(camera);
      collection.advance();
      cameraTarget.copy(target);
      reach.aim(target, flightReach);
      const focus = frame.at(target.x, target.z);
      if (focus !== flightFocus || flightCellsDirty || landing !== flightLanding) {
        flightFocus = focus;
        flightLanding = landing;
        flightCellsDirty = false;
        const { cells, corner } = builtCells(target, true);
        flightView.cells = cells;
        flightView.corner = corner;
      }
      far.update(camera, target, flightView);
      han.update(target, flightView.inner, 40000, true, true, seconds);
      landmarksFar.group.visible = true;
      landmarksFar.update(target, flightView.inner, 6500, flightView.cells, flightView.corner, frame.size, true);
      for (const tile of tiles.values()) {
        tile.group.visible = tile.state === 'built' && readyToFly(tile) && inFlightReach(tile, target);
        if (tile.group.visible && !landing) tile.waterTick?.(seconds, 1, true);
      }
      if (landing && destination && !retire.busy) {
        const spare = flightSpare(tiles.values(), destination, landingTile, preparing,
          tile => !canRetireFlight(tile, target, destination, flightReach + half) || entryTiles.has(tile.id) || launchTiles.has(tile.id) || keeper.ids.includes(tile.id) || battle?.keepTile?.(tile));
        if (spare) close(spare, true);
      }
      sky.follow(camera);
      if (!landing) lighting.follow(camera, true, true);
    },
    cover,
    /** 이 장에서 새 조각의 셰이더를 엮은 시간(ms). */
    get wove() { return wove; },
    collection: collection.counts,
    arrays: arrays?.counts,
    /** 로딩이 남긴 쓰레기를 장면을 열기 전에 비운다. */
    settleMemory: () => touch ? collection.whole() : undefined,
    /** 셰이더를 엮느라 숨긴 묶음이 남아 있으면 참이다. 지도는 그동안 그림을 이어 그린다. */
    update(seconds, camera, reduced, target, casting, battleView) {
      retire.advance();
      weaveParts(camera);
      collection.advance(battleView ? performance.now() : undefined);
      if (arrays && performance.now() - settled > 1000) { settled = performance.now(); arrays.settle(); }
      // 첫 화면, 탐색, 전투가 같은 지도를 쓴다. 시작 주소의 모드는 전환 뒤에도 바뀌지 않는다.
      inBattle = Boolean(battleView);
      if (inBattle && battleTiles.length) battleTiles = [];
      if (flightFocus !== undefined) {
        flightFocus = undefined;
        arrivedFromFlight = true;
        dropPrefetch(launchLoads);
        for (const tile of tiles.values()) {
          fromFlight.add(tile);
          landTile(tile);
        }
      }
      cover?.frame(battleView?.steady, target, seconds, battleView?.tank, battleView?.coverCell);
      cameraTarget.copy(target);
      // 달리는 동안에는 다 만든 부분이 여럿 기다려도 한 프레임에 이만큼만 붙인다.
      arrive(arrivedFromFlight ? performance.now() + 4 : inBattle ? performance.now() + 2 : Infinity);
      if (camera.isPerspectiveCamera) eye.copy(camera.position);
      else if (camera.zoom > 2) eye.copy(target);
      else eye.set(Infinity, 0, Infinity);
      watch(camera);
      const above = !camera.isPerspectiveCamera || camera.userData.mapAerial === true;
      if (!board) stream(target, seconds, above);
      queuePieces();
      refine(camera, target);
      if (!board) {
        const end = reachAt(target, Boolean(far)), { cells, filled, corner, missing } = builtCells(target);
        // From above, built tiles are drawn whole and the far ground fills the rest. On the ground the air hides everything past the end,
        // and the far ground fills the tiles near the aim that are not built yet.
        if (missing) farSeen = seconds;
        const shown = farShown({ far, above, missing, battle: battleView, since: seconds - farSeen }), drawn = shown && above ? longest : end;
        reach.aim(target, drawn);
        film.reach(camera.userData.mapAerial && far ? far.reach : end);
        // On the ground the ridges past the end stand above the haze as they do in a photograph.
        if (far === undefined) {
          const opening = opensOnTower && above && !startsClose;
          fetchFar(seoulCity ? target.clone() : undefined, above && !startsClose,
            opening ? namsanViewRadius(camera, target) : undefined,
            opensOnTower && startsClose ? camera : undefined);
        } else if (farLoads.due) {
          const again = () => fetchFar(seoulCity ? target.clone() : undefined, above);
          if (far) farLoads.mend().then(whole => { if (whole && !closed) again(); });
          else again();
        } else if (far?.local && !farLoads.expanding) {
          if (!insideGroup(far.local, index.regions[region], target, 300)) fetchFar();
          else if (far.tower && !towerWindow(camera, target, index.regions[region], far.tower.center)) fetchFar(target.clone(), above);
          else if (far.cropped && !above) fetchFar(target.clone());
          else if (far.opening && namsanViewRadius(camera, target) > far.opening.radius - 120) fetchFar(target.clone(), true);
        }
        far?.update(camera, target, { inner: drawn - 40, outer: above ? 1e9 : end, cells: above ? cells : filled, corner, size: frame.size, shown, ridges: above ? 0 : end - 20, battle: Boolean(battleView) });
        han?.update(target, drawn, above && far ? far.reach * Math.SQRT2 : end, shown, false, reduced ? 0 : seconds);
        if (landmarksFar) {
          landmarksFar.group.visible = shown;
          landmarksFar.update(target, drawn, above ? 6500 : end, above ? cells : filled, corner, frame.size, shown);
        }
        film.far(shown && above ? far.reach : 0, !above && far ? far.ridgeReach : 0);
      }
      each(tile => {
        const local = tile.camera(camera), [ox, oz] = tile.offset;
        localTarget.set(target.x - ox, target.y, target.z - oz);
        const tank = battleView && localTank.set(battleView.tank.x - ox, battleView.tank.y, battleView.tank.z - oz);
        for (const tick of tile.tick) tick(reduced ? 0 : seconds, local, tank, seconds);
        tile.details?.update(local, localTarget, tank, seconds, battleView?.steady);
      });
      if (battleView) props.update(battleView.steady, battleView.tank, true);
      else props.update(camera);
      roofs.update(camera, battleView?.tank ?? eye);
      const rooftops = camera.isPerspectiveCamera && roofs.centre;
      skylineNear.value.set(rooftops ? rooftops.x : 0, rooftops ? rooftops.z : 0, rooftops ? 315 : 0);
      sky.follow(camera);
      film.settle(ground(target.x, target.z), seconds);
      lighting.follow(camera, casting, arrivedFromFlight);
      return weaving.hidden > 0;
    },
    light,
    /** Draws the river's mirror before the picture when some of a river near where the camera looks is in the camera's view.
     * On the terminal's ground view the river is behind the camera: the mirror took a quarter of the draws and 30% of the triangles. */
    beforePicture(camera) {
      if (!mirror || camera.userData.seoulFlight) return;
      const { x, z } = cameraTarget;
      camera.updateMatrixWorld();
      mirrorSight.setFromProjectionMatrix(mirrorMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      let seen = false, nearest = Infinity;
      for (const tile of tiles.values()) {
        if (!tile.group.visible || !tile.river || Math.hypot(tile.offset[0] - x, tile.offset[1] - z) >= half + longest) continue;
        for (const box of tile.waterBoxes) {
          if (!mirrorSight.intersectsBox(box)) continue;
          seen = true;
          nearest = Math.min(nearest, box.distanceToPoint(camera.position));
        }
      }
      if (!seen) { riverSeen.away(); return; }
      if (!riverSeen.seen(camera, inBattle ? nearest : 0)) return;
      const level = city?.id === 'seoul' ? hanWaterY(frame.easting(x)) : frame.level(x, z);
      if (level === undefined) return;
      mirror.draw(renderer, scene, camera, x, level + .07, z);
    },
    addRing() {},
    /** What each open tile drew its buildings with, for the editor's measure (window.__buildings). */
    buildings: () => [...tiles.values()].flatMap(tile => tile.data?.use ?? []),
    /** The tile that holds a building key, if it is open. */
    tileOf: key => [...tiles.values()].find(tile => tile.data?.structures.buildings.some(item => item.sourceId === key))?.id,
    /** Draws a tile again with a draft setting for one building (null: the published one). The old tile stays until the new one is made. */
    redraw(key, draft, seq) {
      const id = this.tileOf(key);
      if (!id) return false;
      const entries = { ...drafts.get(id) };
      if (draft === null) delete entries[key]; else entries[key] = draft;
      if (Object.keys(entries).length) drafts.set(id, entries); else drafts.delete(id);
      redrawn.set(id, { key, seq });
      // The walls of the old tile stay on screen until the new tile has made its own (editor-bridge.js, 6.4).
      const old = tiles.get(id), ghost = new THREE.Group();
      ghost.position.copy(old.group.position);
      for (const mesh of old.group.children.filter(child => ['facade', 'roof', 'tile', 'foundation'].includes(child.userData.part))) ghost.add(mesh);
      for (const child of old.group.children) for (const mesh of child.children ?? []) if (['facade', 'roof', 'tile', 'foundation'].includes(mesh.userData.part)) ghost.add(mesh);
      world.add(ghost);
      ghosts.set(id, ghost);
      close(old);
      // 고친 건물은 옛 벽을 걷는 그 장에 바로 보인다.
      if (open(id)) tiles.get(id).redrawn = true;
      return true;
    },
    onDrawn(listener) { drawnTo = listener; },
    /** The key of the building that holds a scene point. */
    buildingAt(x, z) {
      const tile = [...tiles.values()].find(each => each.data && Math.abs(x - each.offset[0]) <= half && Math.abs(z - each.offset[1]) <= half);
      const item = tile?.data.structures.buildings.find(each => each.ring && containsPoint(each, [x - tile.offset[0], z - tile.offset[1]]));
      return item?.sourceId;
    },
    /** The middle of a building by its key, in scene metres with the ground under it. */
    buildingPoint(key) {
      for (const tile of tiles.values()) {
        const item = tile.data?.structures.buildings.find(each => each.sourceId === key);
        if (item) return [item.point[0] + tile.offset[0], item.baseY + item.heightM / 2, item.point[1] + tile.offset[1]];
      }
    },
    grow(until, surely) {
      const more = grow(until, surely);
      return more || growing;
    },
    get growingTiles() { return [...tiles.values()].some(tile => tile.state !== 'built'); },
    get roadPending() {
      const buildingRoad = id => {
        const state = tiles.get(id)?.state;
        return state === 'reading' || state === 'building';
      };
      return inBattle && (buildingRoad(here) || route.some(buildingRoad));
    },
    lower(step, on) {
      if (step === 'shadow') lighting.lower(on);
      else if (step === 'reflection') mirror?.lower(on);
      else film.lower(step, on);
    },
    /** What the tiles hold now, for measuring. */
    count: () => ({ tiles: tiles.size, built: [...tiles.values()].filter(tile => tile.state === 'built').length, slots: slots.length, props: props.counts(), propBytes: props.bytes(),
      held: Object.fromEntries([...tiles.values()].map(tile => [tile.id, heldBytes(tile)])),
      made: Object.fromEntries([...tiles.values()].map(tile => [tile.id, { away: Math.round(Math.hypot(Math.max(0, Math.abs(tile.offset[0] - eye.x) - half), Math.max(0, Math.abs(tile.offset[1] - eye.z) - half))), state: tile.state, ...tile.made, ground: tile.slot.groundMesh?.userData.bytes ?? 0 }])) }),
    /** Milliseconds spent on each kind of step, in all and the longest single step. */
    timings: () => Object.fromEntries(Object.entries(timings).map(([key, [all, most]]) => [key, [Math.round(all), Math.round(most)]])),
  };
}

// Three는 재질을 준비할 때 카메라가 그리지 않는 층도 순회한다.
// 비행과 착지 준비에서만 전투 전용 물체를 건너뛴다.
export function compileTileScene(renderer, scene, camera) {
  if ((!camera.userData.seoulFlight && !camera.userData.mapAerial) || camera.layers.isEnabled(unitLayer)) {
    return renderer.compileAsync(scene, camera);
  }
  // 조명과 환경은 원래 장면에서 한 번만 모은다. 물체를 새 부모로 옮기지 않는다.
  const subject = new THREE.Group();
  subject.traverse = visit => scene.traverse(object => {
    if (!object.layers.isEnabled(unitLayer) || camera.layers.test(object.layers)) visit(object);
  });
  return renderer.compileAsync(subject, camera, scene);
}

export function flightDrawables(roots, camera, onlyVisible, layer) {
  const meshes = [];
  const collect = object => {
    // 포탑의 빛 번짐은 전차에 붙은 Sprite다. 컴파일만 하면 첫 실전 그림에서 GPU를 기다린다.
    if ((object.isMesh || object.isLine || object.isPoints || object.isSprite) && camera.layers.test(object.layers) &&
        (layer === undefined || object.layers.isEnabled(layer))) meshes.push(object);
  };
  for (const root of roots) root[onlyVisible ? 'traverseVisible' : 'traverse'](collect);
  return meshes;
}

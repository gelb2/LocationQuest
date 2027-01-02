import { cameraOcclusion } from './occlusion.js';
import { coverChooser, coverHouseSteps } from './occlusion-houses.js';
import { drawBuildingCover } from '../shared/building-cover.js';
import { drawRules, hold } from '../shared/draw-rules.js';
import { unitLayer } from '../shared/unit-layers.js';
import { namsanExhibit } from './namsan-exhibits.js';
// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import * as THREE from 'three';
import { indoors, regionLight } from '../lighting.js';
import { areaIndex } from '../mapped/area-index.js';
import { roadIsFootpath } from '../mapped/road-roles.js';
import { stopSiteSteps, inStop } from '../mapped/stop-sites.js';
import { tileFrame } from '../mapped/tile-index.js';
import { recordedWorks } from '../mapped/record-cover.js';
import { shotsIn } from '../mapped/shots.js';
import { tileLayers, tileScene } from '../mapped/load-tiles.js';
import { layerSteps } from '../mapped/layer-pieces.js';
import { beforeMapRetry } from '../mapped/load-scene.js';
import { supportSteps } from './bridge-supports.js';
import { bridgeSteps } from './bridges.js';
import { drivingLines } from '../mapped/bridge-details.js';
import { viaductSteps } from './viaducts.js';
import { hanStructureSteps } from './han-structures.js';
import { undersides } from '../mapped/viaducts.js';
import { gwangjuRoofCapacity, makeRoofProps, skylineClear } from './roof-props.js';
import { roofSkylineSteps, skylineEye, skylineFrom } from './building-details.js';
import { letterShaders, roadWordSheet, signPool } from './letters.js';
import { facadeCapacity, gwangjuFacadeCapacity, makeFacadeProps } from './facade-props.js';
import { groundIn } from './shell-geometry.js';
import { emptySettings, loadBuildingSettings, partsHash, publishedBuildingTiles, publishedSettings } from '../mapped/building-settings.js';
import { atWater, sunkIn } from '../mapped/water-walls.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { facadeLibrary, useFinishes } from './factory/index.js';
import { makeBuildingUse } from './building-use.js';
import { groundsUnderCoverSteps } from './road-covers.js';
import { assembleRoadPaint } from './roads.js';
import { roadTexts } from './road-text.js';
import { terrainSteps } from './terrain-mesh.js';
import { fieldMesh, namsanFields } from './namsan-fields.js';
import { namsanBoard, boardSides } from './namsan-board.js';
import { tileEdge } from './tile-shapes.js';
import { makeFilm } from './film.js';
import { standbyTiles } from './standby-tiles.js';
import { stepOn } from './steps.js';
import { flightReach, tileHorizon } from './tile-horizon.js';
import { flightTiles, landingArea, openingTiles } from './flyover.js';
import { battleAhead, canKeepTileInputs, canRetireFlight, coversFar, dropEarly, farTasks, fetchTileInputs, flightSpare, landTile, leaveTiles, manualAhead, travelSpeed, openingRoads, orderUploads, planRetry, revealSurface, roadQueue, stageSurface, standReach, streamOrder, streamRequests, surfaceUploader, trimLaunch, outOfReach, tileReach } from './tile-stream.js';
import { tileRequest } from './tile-request.js';
import { tileStaging } from './tile-staging.js';
import { landingKeeper, landingSpots } from './landing-spots.js';
import { mapPacks, mapShelf } from '../mapped/map-shelf.js';
import { receiveTiles } from '../mapped/receive-tiles.js';
import { mappedLighting } from './lighting.js';
import { fightSeat } from './shadow-area.js';
import { recast } from './shadow-casters.js';
import { landingShadow } from './shadow-steps.js';
import { groundOf, tileMaterials } from './materials.js';
import { closePlanWorker, drawTilePlan, inflateInWorker, keepNamsanPlanWorker, modelsInWorker, releasePlanBuffers, retainTilePlanWorker, sendSettingsSteps, slotTextures, unpackInWorker } from './plan-textures.js';
import { narrowest, packGroupSteps, spanSender } from './part-spans.js';
import { boundSteps, keepOnGpuOnly, letGo, sceneResources } from '../webgl-resources.js';
import { gpuArrays } from '../gpu-arrays.js';
import { collectionWatch } from '../collection-watch.js';
import { bytesOf, heldBytes, tally, textureBytes } from './tile-bytes.js';
import { tileResources } from './tile-resources.js';
import { beginPart, dropPart, failPart, joinPart, leaveParts, settleTile } from './tile-parts.js';
import { detailReach, makeDetailRange, skywardLayer, streetCards } from './detail-range.js';
import { streetBoxes } from './detail-range/boxes.js';
import { movingCards, trafficGlowTextures } from './traffic.js';
import { lampGlowTextures } from './lamp-glow.js';
import { samePaint } from './same-paint.js';
import { limitReach } from './draw-reach.js';
import { sharedSeats } from './piece-seat.js';
import { drawEdge, groundLap, resetRing, ringHolds, ringWidth, setRing } from './stand-ring.js';
import { loadFarHan } from './far-han.js';
import { farLoading } from './far-loading.js';
import { builtAt, loadFarGround } from './far-ground.js';
import { busStopModels } from './bus-stops.js';
import { tileBuildingSteps } from './tile-buildings.js';
import { tileDrafts } from './tile-drafts.js';
import { buildingLookup, tilePosts, tileStreetViews, tileWalls } from './tile-lookup.js';
import { compileTileScene, tileWarmth } from './tile-warm.js';
import { standingTiles } from './warm-turns.js';
import { civicPlanSteps, facedBy, inForecourt } from './civic.js';
import { besideBridge, ownRail } from './crossings.js';
import { groundsPlanSteps, onGrounds, parkModel } from './grounds.js';
import { inPocket, pocketFloors, pocketPlanSteps } from './pocket-parks.js';
import { preparePlanters } from './scenery.js';
import { rehearsePrints } from './print-sheet.js';
import { touch } from './picture-size.js';
import { packsColours } from '../pictures/pack.js';
import { sheetUploader } from './sheet-upload.js';
import { fixtureSteps } from './street-fixtures.js';
import { railBedSteps, railPlanSteps, railSteps } from './street-rails.js';
import { recordSteps } from './street-records.js';
import { earthMaterial, siteSteps } from './street-sites.js';
import { wallSteps } from './street-walls.js';
import { roadHeight } from '../mapped/road-height.js';
import { finePainter, finePlans, planPictures } from './tile-fine.js';
import { shownParts } from './tile-shown.js';
import { weaveQueue } from './tile-weave.js';
import { riverSky } from './sky.js';
import { treeKit } from './vegetation.js';
import { dropRelief, reliefLamps, reliefFromArrays, reliefOf, reliefSun, useRelief } from './relief.js';
import { sharedMirror } from './water.js';
import { waterMirror } from './water-mirror.js';
import { ownership } from './geometry.js';
import { lowestWaterSteps, hanWaterY } from '../mapped/water-level.js';
import { hospitalPlan } from './street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan } from './street-buildings/ga-tower.js';
import { namsanTowerPlan, namsanTowerSubject, towerSite } from './street-buildings/namsan-tower.js';
import { jongnoInTile } from './jongno/here.js';
import { settling } from './tile-memory.js';
import { modelledIds, tileModules } from './tile-modules.js';
import { tileOwnModelSteps } from './tile-own-models.js';
import { loadPartModels } from './tile-part-models.js';
import { tilePieces } from './tile-pieces.js';
import { tileCrowdSteps, tileTrafficSteps } from './tile-lively.js';
import { tileRecordSteps } from './tile-records.js';
import { tileSight } from './tile-sight.js';
import { explorePreparation, exploreTiles, townTileRequests } from './tile-view.js';
import { tileSignSteps } from './tile-signs.js';
import { tileWaterHeight, tileWaterSteps } from './tile-water.js';
import { tileWoodSteps } from './tile-woods.js';

// Slots for tiles kept at once. Their plan textures are made when the map opens and every tile is drawn into them,
// so the memory of the ground stays the same however far the map is moved.
export const tileSlots = touch ? 9 : 16;

function flightReceiver({ shelf, flightFiles, flightIds, packs, base, index, settings, signal }) {
  let pending;
  return async ({ progress } = {}) => {
    const stop = shelf.watch(progress);
    try {
      return await (pending ??= (async () => {
        const ids = [...new Set([...flightIds, ...packs.flatMap(pack => pack.tiles)])];
        const packed = await flightFiles?.then(() => true, error => { signal?.throwIfAborted(); console.error(error); });
        if (!packed) await receiveTiles(base, index, ids, { signal, fetcher: shelf.fetch, progress });
        await settings.receive(ids, { whole: !packed, progress });
      })().catch(error => { pending = undefined; throw error; }));
    } finally { stop(); }
  };
}

export function planFlightEntry({ frame, index, needed, flightSeen, destinations, origin, plans, slotLimit, hasTile, launchTiles, launchLoads, entryTiles, isTouch = touch }) {
  const land = origin ? landingArea(frame, origin).filter(id => index.tiles[id]) : [];
  const extra = origin ? frame.around(origin.x, origin.z, needed).map(tile => tile.id).filter(id => index.tiles[id]) : [];
  if (isTouch) {
    const cap = Math.min(slotLimit, 8), chosen = openingTiles(flightSeen, [...destinations, ...land]);
    for (const id of chosen.slice(0, cap)) entryTiles.add(id);
    for (const id of land) if (entryTiles.has(id)) launchTiles.add(id);
    for (const id of [...chosen.slice(cap), ...extra]) if (!entryTiles.has(id) && !hasTile(id)) launchLoads.add(id);
    if (origin && plans) {
      const [x, z] = plans.snapped, routes = [plans.routes[1], plans.routes[0], ...plans.routes.slice(2)];
      for (const id of openingRoads(frame, plans.snapped, routes, [origin.x - x, origin.z - z], frame.size * battleAhead)) {
        if (index.tiles[id] && !entryTiles.has(id) && !hasTile(id)) launchLoads.add(id);
      }
    }
    return;
  }
  for (const id of [...land, ...extra]) launchTiles.add(id);
  if (origin && plans) {
    const [x, z] = plans.snapped, held = new Set([...flightSeen, ...destinations, ...launchTiles]);
    const routes = [plans.routes[1], plans.routes[0], ...plans.routes.slice(2)];
    for (const id of openingRoads(frame, plans.snapped, routes, [origin.x - x, origin.z - z], frame.size * battleAhead)) {
      if (!index.tiles[id]) continue;
      if (held.size >= slotLimit && !held.has(id)) { if (!hasTile(id)) launchLoads.add(id); continue; }
      held.add(id);
      launchTiles.add(id);
    }
  }
  for (const id of openingTiles(flightSeen, [...destinations, ...launchTiles])) entryTiles.add(id);
}

// Tiles whose square comes this near where the camera looks are built; those this near where it is heading are fetched first.
const needed = tileReach(touch, { battle: true }).open, heading = 1.6, fetching = 3;
const maskTexels = 512, planTexels = 1024;
const explored = drawRules({ touch }), fought = drawRules({ battle: true, touch }), { longest } = explored.reach;
const [pieceAtRest, pieceFought] = [drawRules({ touch }), drawRules({ battle: true, touch })].map(({ trim, lamp, parkedCar, busStop }) => Math.max(...[trim, lamp, parkedCar, busStop].map(({ end }) => end.m)) * (1 + hold));
const pieceKeepMargin = touch ? 16 : 200;

/** Copies of the camera whose position is in the metres of one tile. Directions and projections stay the camera's own; `view` is that camera itself. */
function localCameras([x, z]) {
  const made = new Map();
  return camera => {
    let local = made.get(camera);
    if (!local) made.set(camera, local = Object.create(camera, { position: { value: new THREE.Vector3() }, view: { value: camera } }));
    local.position.set(camera.position.x - x, camera.position.y, camera.position.z - z);
    return local;
  };
}

/** `clockStep` 이 모은 기록을 읽는다. `again` 이면 읽은 뒤 지워, 로딩이 끝난 뒤의 걸음만 따로 잰다. */
function readSteps(timings, again) {
  const seen = Object.fromEntries(Object.entries(timings).map(([key, [all, most, turn, tile]]) => [key, [Math.round(all), Math.round(most), turn, tile]]));
  if (again) for (const key of Object.keys(timings)) delete timings[key];
  return seen;
}

/** 가리개로 쓸 건물을 고른다. 깊이 그림이 하나뿐이므로 이것도 하나다. */
const hiders = coverChooser();
/** 이 지도가 단계의 이력과 함께 놓을 것(stage-pick.js 가 부른다). 앞의 건물 가림을 버려, 다음 장의 가리개를 그리기 전에는 아무것도 가렸다고 답하지 않는다. 모드를 바꾸거나 지도를 숨기며 떠날 때(`away`)는 눈과 시야도 놓는다. 조각과 자원은 그대로다. */
const releaseView = gaze => away => { drawBuildingCover(undefined, hiders.faces, 0); hiders.forget(); if (away) gaze.leave(); };

/** How long each kind of step takes, for measuring: all of it, the longest single step, which turn that was and in which tile. */
function clockStep(timings, step, spent) {
  const kept = timings[step.label] ??= [0, 0, 0, ''];
  kept[0] += spent;
  step.turn = (step.turn ?? 0) + 1;
  if (spent > kept[1]) { kept[1] = spent; kept[2] = step.turn; kept[3] = step.tile.id; }
}

/** 건물 재질에 전투의 처리를 붙이고 받은 마감을 넘긴다. 전투가 없으면 마감만 넘긴다.
 * `cover` 는 전차를 가린 건물을 옅게 하는 일, `partsWall` 은 벽 모형의 재질이다. 다른 처리를 붙이거나 셰이더를 엮기 전에 부른다. */
function buildingPaints(battle, mats, lifetime) {
  // 전투가 층 묶음으로 떼어 내는 벽과 지붕(battle/piece-paints.js). 다른 처리를 붙이거나 엮기 전에 조각과 같은 글로 정한다.
  const seats = battle && sharedSeats();
  if (seats) { lifetime.defer(seats.dispose); seats.share([...mats.facades, ...mats.roofs, ...mats.roofTiles, mats.foundation, mats.hallRoof, mats.hallTimber]); }
  const cover = battle && cameraOcclusion(mats.foundation, new Set([...mats.facades, ...mats.roofs, ...mats.roofTiles]));
  if (cover) lifetime.defer(cover.dispose);
  // The landmark models read the same finish sheets as the walls: one copy on the GPU, sharp from the first picture.
  if (mats.finishes) useFinishes(mats.finishes);
  // 벽 모형이 있는 건물은 드물어 첫 화면에 없을 때가 많다. 전투는 이 재질을 로딩 때 그려 둔다(battle/index.js rehearse).
  const partsWall = battle && mats.finishes ? facadeLibrary().material : undefined;
  if (partsWall) { seats.share([partsWall]); cover.prepare([partsWall]); }
  return { cover, partsWall };
}

function clearTilePieces(tile) {
  for (const piece of tile.pieces ?? []) {
    piece.generation++;
    piece.releaseKerbs?.();
    piece.groups.length = piece.lights.length = piece.shops.length = 0;
    piece.tasks.length = 0;
    piece.queued = false;
  }
}

function emptySlot(slot) {
  slot.tile = null;
  planPictures(slot.textures).forEach(letGo);
  for (const mesh of slot.groundMeshes ?? []) mesh.removeFromParent();
  slot.groundMeshes?.[0].geometry.dispose();
  slot.groundMeshes = undefined;
  releasePlanBuffers(slot.textures);
}

function pieceAway(tile, [x0, z0, x1, z1], gaze) {
  const eye = gaze.eye(), lx = eye.x - tile.offset[0], lz = eye.z - tile.offset[1];
  return Math.hypot(Math.max(0, x0 - lx, lx - x1), Math.max(0, z0 - lz, lz - z1));
}

export const retiredGroups = new WeakSet();

export function prunePieceQueues(tile, release) {
  while (tile.resumed[0]?.piece && tile.resumed[0].piece.generation !== tile.resumed[0].gen) {
    const part = tile.resumed.shift();
    if (!retiredGroups.has(part.group)) dropPart(part, release);
  }
  while (tile.tasks[0]?.piece && tile.tasks[0].piece.generation !== tile.tasks[0].gen) tile.tasks.shift();
}

function dropStalePiece(current, release) {
  if (!retiredGroups.has(current.group)) dropPart(current, release);
  const i = current.piece.groups.indexOf(current.group);
  if (i >= 0) current.piece.groups.splice(i, 1);
}

function queueTilePieces(gaze, everyTile, inView) {
  if (!gaze.standing()) return;
  for (const tile of everyTile()) for (const piece of tile.pieces ?? []) {
    if (piece.queued || !gaze.pieceNear(tile, piece.box) || !inView(tile, piece.box)) continue;
    piece.queued = true;
    tile.tasks.push(...piece.run());
  }
}

function watchTileSight(tile, getSight, clear) {
  const [ox, oz] = tile.offset;
  const local = point => point && new THREE.Vector3(point.x - ox, point.y, point.z - oz);
  const apply = () => { const sight = getSight(); clear(local(sight[0]), local(sight[1])); };
  tile.clear.push(apply);
  if (getSight()[0]) apply();
}

function enqueueTilePart(tile, part, arriving) {
  tile.arriving = (tile.arriving ?? 0) + 1;
  arriving.push({ tile, ...part });
}

export function retireTilePiece(tile, piece, ctx, gradual = false) {
  if (!piece.queued) return;
  piece.generation++;
  for (let i = tile.tasks.length - 1; i >= 0; i--) if (tile.tasks[i].piece === piece) tile.tasks.splice(i, 1);
  for (let i = tile.resumed.length - 1; i >= 0; i--) if (tile.resumed[i].piece === piece) tile.resumed.splice(i, 1);
  ctx.clearBuilding(tile, piece);
  for (let i = ctx.arriving.length - 1; i >= 0; i--) if (ctx.arriving[i].tile === tile && ctx.arriving[i].piece === piece) {
    const [item] = ctx.arriving.splice(i, 1);
    item.drop?.();
    tile.arriving--;
  }
  const groups = piece.groups.splice(0), groupSet = new Set(groups), retiredMeshes = new Set();
  for (let i = ctx.warming.length - 1; i >= 0; i--) if (ctx.warming[i].tile === tile && groupSet.has(ctx.warming[i].group)) ctx.warming.splice(i, 1);
  ctx.props.remove?.(tile, piece);
  ctx.roofs.remove?.(tile, piece);
  for (const light of piece.lights.splice(0)) { const i = tile.light.indexOf(light); if (i >= 0) tile.light.splice(i, 1); }
  if (tile.shops) for (const light of piece.shops.splice(0)) { const i = tile.shops.indexOf(light); if (i >= 0) tile.shops.splice(i, 1); }
  piece.releaseKerbs?.();
  for (const group of groups) {
    retiredGroups.add(group);
    const loose = tile.loose.get(group);
    if (loose) { try { loose.return(); } catch (error) { console.error(error); } joinPart(tile, group); }
    tile.details?.remove?.(group);
    ctx.cover?.releaseGroup?.(group);
    if (group.visible && tile.group.visible) ctx.recastGroup(group);
    group.removeFromParent();
    group.traverse(object => {
      if (!object.isMesh) return;
      retiredMeshes.add(object);
      object.onBeforeRender = object.onAfterRender = object.onBeforeShadow = object.onAfterShadow = null;
    });
  }
  if (retiredMeshes.size) {
    if (tile.owned) for (const [id, list] of tile.owned) {
      const kept = list.filter(entry => !retiredMeshes.has(entry.mesh));
      if (kept.length) tile.owned.set(id, kept); else tile.owned.delete(id);
    }
    const eyeMeshes = ctx.eyeMeshes();
    if (eyeMeshes) for (let i = eyeMeshes.length - 1; i >= 0; i--) if (retiredMeshes.has(eyeMeshes[i])) eyeMeshes.splice(i, 1);
  }
  if (groups.length) {
    ctx.dropWeave(groupSet);
    if (gradual && !ctx.retire.busy) ctx.retire.start('piece:' + tile.id + ':' + piece.box.join(','), groups);
    else ctx.release(groups);
  }
  piece.queued = false;
}

function retireOutOfRangePieces(ctx) {
  if (!ctx.gaze.standing() || ctx.covered() || ctx.isFlying()) return;
  if (!touch && ctx.retire.busy) return;
  const keep = (ctx.gaze.fighting() ? pieceFought : pieceAtRest) + pieceKeepMargin;
  let retired = 0;
  for (const tile of ctx.tiles.values()) {
    if (!tile.pieces || tile.backstage || tile.warming) continue;
    for (const piece of tile.pieces) {
      if (!piece.queued) continue;
      const away = pieceAway(tile, piece.box, ctx.gaze);
      if (away <= keep) continue;
      if (touch) {
        retireTilePiece(tile, piece, ctx, false);
        if (++retired >= 3) return;
        continue;
      }
      retireTilePiece(tile, piece, ctx, true);
      return;
    }
  }
}

function registerSharedTextures(sharedTextures, resources, slots, fines) {
  for (const { ground, textures } of slots) for (const texture of planPictures(textures)) sharedTextures.add(texture);
  for (const texture of [...lampGlowTextures(), ...trafficGlowTextures()]) {
    sharedTextures.add(texture);
    resources.useTextures([texture]);
  }
  for (const texture of fines.pictures) {
    sharedTextures.add(texture);
    slots[0].ground.terrain.userData.extraTextures.push(texture);
  }
}

function isDeferredFlightTile(tile, flightSeen, frame, arrivedFromFlight, openingFlight, keeper) {
  if (!touch || !openingFlight || arrivedFromFlight || !flightSeen.length || keeper.ids.includes(tile.id)) return false;
  const [fx, fz] = frame.middle(flightSeen[0]);
  return Math.hypot(tile.offset[0] - fx, tile.offset[1] - fz) > frame.size * 1.1;
}

function addSkylineStep(tile, far, buildings, replaced) {
  far.push(function* (group) {
    const skyline = yield* roofSkylineSteps(buildings, replaced);
    if (!skyline) return;
    group.add(skyline);
    tile.skyline = skyline;
    // 원근 카메라에서는 그림자를 옥상 물건이 드리우므로 상자는 그림자를 던지지 않는다. 땅에서 볼 때와 전투에서는 옥상 물건의 끝(draw-rules.js) 밖에 아무것도 세우지 않는다.
    tile.tick.push((_, camera, tank) => { skyline.visible = camera.isPerspectiveCamera ? !tank && camera.userData.mapAerial === true : camera.zoom <= 2; skyline.castShadow = !camera.isPerspectiveCamera; });
  });
}

/** The ground under a point of the scene: the tile that holds it, else the nearest tile that has arrived.
 * A tile's samplers come a step after its data, and a frame may be drawn in between. */
function tileSamplers(tiles, frame) {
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
  const travelAt = sample('travelAt');
  travelAt.levels = (x, z) => {
    const tile = owner(x, z);
    return tile ? tile.travelAt.levels(x - tile.offset[0], z - tile.offset[1]) : [0];
  };
  return { sample, travelAt };
}

/** The map of the whole city, laid out around the frame of `region`. Tiles around where the camera looks are fetched and built
 * a few milliseconds of each frame at a time; tiles left far behind give their slot to new ones. */
/** 가림과 거리 검사는 모든 모드에서 건물별 구간을 읽는다. */
export async function buildTileWorld(renderer, { index, region, base, start, city, board: showBoard, battle: roams, battleReady, deferOpening, flyover: openingFlight, received, shelf = mapShelf(), lost }, { reflection, lifetime, signal, time, guest }) {
  // `guest`는 지도에 얹은 모드가 조각을 함께 쓰는 자리(battle/hooks.js의 모양)다. 전투를 나중에 만드는 지도도 조각을 처음부터 전투가 쓸 수 있게 짓는다. 같은 조각을 이어 쓴다.
  guest?.catch(() => {});
  const frame = tileFrame(index, region), half = frame.half;
  const gaze = tileSight(half, Boolean(roams)), { inView, closeEnough } = gaze, dropView = releaseView(gaze);
  const localTarget = new THREE.Vector3(), localTank = new THREE.Vector3();
  const seoulCity = city?.id === 'seoul';
  // Where the summit tower stands against the frame of this view: a view that opens on the tower gets its opening and landing care.
  const [frameEast, frameNorth] = index.regions[region];
  const opensOnTower = seoulCity && Math.hypot(towerSite[0] - frameEast, towerSite[1] - frameNorth) < 500;
  const board = showBoard && opensOnTower ? namsanBoard(index, frame) : null;
  const query = new URLSearchParams(globalThis.location?.search), editor = query.get('editor') === '1', buses = !board && seoulCity;
  const requiredTiles = publishedBuildingTiles(city, index, editor);
  // 첫 화면 비행과 출발지의 조각은 묶음으로 받아 브라우저 저장소에 둔다. 조각을 여는 쪽은 이름으로 부르고, 있으면 저장소에서 꺼낸다.
  const flightPacks = openingFlight && index.flight?.packs, { packs, known } = mapPacks(index, true, !touch, { home: true });
  const flightFiles = flightPacks && shelf.receive(base, packs, { known, signal });
  flightFiles?.catch(() => {});
  lifetime.defer(shelf.watch(received));
  const settingLoad = seoulCity ? loadBuildingSettings({ base, signal, fetcher: shelf.fetch, requiredTiles, unpack: inflateInWorker, unpackModels: modelsInWorker, published: publishedSettings }) : Promise.resolve(emptySettings());
  const firstLoads = new Map();
  const { requestLayers, requestFineLayers } = tileRequest(base, index, { signal, shelf, unpack: unpackInWorker });
  // launchTiles 는 첫 로딩에서 준비한 출발지와 처음 달릴 길이다. 첫 화면의 비행이 새 조각을 받아도 밀어내지 않는다.
  // launchLoads 는 칸이 모자라 짓지 못한 앞길 조각의 파일이다. 전투가 그 길로 가면 다시 받지 않고 이어 짓는다.
  const entryTiles = new Set(), launchTiles = new Set(), launchLoads = new Set(), fromFlight = new Set(), standby = standbyTiles(frame, index, needed);
  // 첫 화면에 드는 조각. 모두 로딩에서 짓고, 첫 화면에 있는 동안 새로 짓지 않는다.
  const flightSeen = openingFlight ? flightTiles(openingFlight, frame).filter(id => index.tiles[id]) : [];
  for (const id of flightSeen) loadEarly(id);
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
  const settings = await settingLoad, battle = await guest;
  const { cover, partsWall } = buildingPaints(battle, mats, lifetime);
  resources.useMaterials(Object.values(mats).filter(value => value?.isMaterial || Array.isArray(value)));
  // Bare earth of building sites, empty lots and the ground over a tunnel, shared by every tile.
  const earth = earthMaterial(mats.groundOptions);
  resources.useMaterials([earth]);
  signal?.throwIfAborted();
  const kit = treeKit(renderer);
  lifetime.defer(kit.dispose);
  const world = new THREE.Group(), standing = standingTiles(world);
  scene.add(world);
  const sky = riverSky(board ? undefined : renderer);
  scene.add(Object.assign(sky.mesh, { visible: !board }));
  lifetime.defer(sky.dispose);
  const reach = limitReach(scene), whole = (list, at) => reach.holds(list, at) && ringHolds(list, at); resetRing();
  // 간판과 도로 글씨의 셰이더는 전투 로딩 때 만든다. 조각의 재질과 같은 처리를 같은 차례로 붙인다.
  const letters = letterShaders();
  reach.add(letters);
  cover?.add(letters);
  lifetime.defer(letters.userData.dispose);
  // Condensers, hoods, guards and window surrounds of every built part, drawn around a close camera in one mesh a kind.
  const roofs = makeRoofProps(city?.id === 'seoul' ? undefined : gwangjuRoofCapacity);
  cover?.prepare([roofs.material]);
  const props = makeFacadeProps(city?.id === 'seoul' ? facadeCapacity : gwangjuFacadeCapacity);
  // 먼 차, 가로등, 정류장, 담장은 조각을 가리지 않고 상자 묶음 하나에 그린다.
  const boxes = streetBoxes(streetCards, { room: 4096 }), moving = streetBoxes(movingCards, { moving: true, room: 1024 });
  scene.add(...[roofs, props, boxes, moving].map(({ group }) => group));
  lifetime.defer(() => { for (const each of [roofs, props, boxes, moving]) each.dispose(); });
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tiles = new Map(), slots = [];
  const { holder, ...finds } = buildingLookup(tiles, half);
  const drafts = tileDrafts({
    tiles, slots, held: holder, close, build: open,
    newSlot() { const slot = makeSlot(); shareSlot(slot); return slot; },
    ready: tile => tile.state === 'built' && !tile.arriving && !unfinished(tile) && (!tile.streamSurface || revealSurface(tile)),
    shown(tile) {
      tile.light.forEach(set => set());
      tile.group.visible = renderer.shadowMap.needsUpdate = true;
    },
  });
  const { onStage, everyTile } = drafts;
  // 종료 때 남은 조각의 계절 알림과 원경 나무·물결 그림도 조각 소유자가 정리한다.
  lifetime.defer(() => { for (const tile of everyTile()) for (const dispose of tile.lifetime) dispose(); });
  const stopRequests = () => {
    for (const tile of everyTile()) {
      tile.controller.abort();
      settings.release(tile.id);
    }
  };
  signal?.addEventListener('abort', stopRequests, { once: true });
  lifetime.defer(() => { signal?.removeEventListener('abort', stopRequests); stopRequests(); });
  function makeSlot() {
    const textures = slotTextures(maskTexels, planTexels, anisotropy), waterY = { value: 0 }, shift = { value: new THREE.Vector2() };
    const uniforms = () => ({ texture: { value: textures.texture }, area: { value: new THREE.Vector4(-half, -half, half * 2, half * 2) }, paved: { value: textures.paved }, plan: { value: textures.plan }, planTexel: { value: half * 2 / planTexels } });
    const near = uniforms(), far = uniforms();
    const ground = groundOf(mats, near, far, waterY, shift, { tiled: true });
    for (const [name, land] of Object.entries(ground)) if (name !== 'wetBank') land.userData.extraTextures.push(...planPictures(textures));
    resources.useMaterials(Object.values(ground));
    for (const material of Object.values(ground)) reach.add(new THREE.Mesh(undefined, material));
    return { textures, ground, waterY, shift, near, tile: null };
  }
  for (let index = 0; index < (board?.ids.length ?? tileSlots); index++) slots.push(makeSlot());
  const fines = finePlans({ anisotropy, size: half * 2, texels: planTexels, letGo, signal, stopped: () => closed,
    near: (x, z, reach) => frame.around(x, z, reach).map(({ id }) => tiles.get(id)), inView: tile => inView(tile),
    draw: finePainter(requestFineLayers, tile => placesIn(tile), tile => nearSummit(tile)),
    revision: () => placeRevision,
    send(tile, textures, use) { sendPlan(tile, textures); enqueue(tile, { bytes: 1, run: use }); } });
  lifetime.defer(() => {
    for (const slot of [...slots, ...drafts.spares]) releasePlanBuffers(slot.textures);
    fines.release();
  });
  lifetime.defer(openingFlight || battleReady || roams ? retainTilePlanWorker() : closePlanWorker);
  // What every tile uses stays when a tile goes.
  const { own, shareTwin, sharedTextures, release, retire } = tileResources(resources, kit, mats.finishes && facadeLibrary());
  const share = samePaint(own);
  lifetime.defer(retire.finish);
  // 지도를 닫을 때 아직 붙지 않은 묶음은 장면을 순회해도 나오지 않는다.
  lifetime.defer(() => { for (const tile of everyTile()) release(leaveParts(tile)); });
  // 휴대폰은 조각을 만들며 버린 자료 300MB가 15초를 기다리는 동안 최고치를 만든다.
  // 재질이 같은 건물 모형을 조각마다 한 번에 그린다.
  const spans = spanSender(renderer, reach.intersects, cover?.region);
  cover?.split(scene, spans);
  lifetime.defer(spans.close);
  const collection = collectionWatch({ ...(touch ? { wait: 4000 } : {}), reclaim: () => { arrays?.settle(); retire.advance(); } });
  lifetime.defer(() => collection.dispose());
  for (const value of Object.values(mats)) for (const material of [value].flat()) if (material?.isMaterial) own(material);
  own(earth);
  // 간판과 도로 글자의 재질·그림 자리는 조각이 돌려 쓴다. 떠난 조각의 자리는 나눠 비우는 동안 늦게 돌아오므로 네 벌을 더 둔다.
  const signs = signPool(own, texture => renderer.initTexture?.(texture)), words = roadWordSheet(renderer);
  own(words.material);
  signs.fill((board?.ids.length ?? tileSlots * 4) + 4);
  lifetime.defer(() => signs.dispose?.());
  const shareSlot = ({ ground, textures }) => { for (const material of Object.values(ground)) own(material); for (const texture of planPictures(textures)) sharedTextures.add(texture); };
  slots.forEach(shareSlot);
  registerSharedTextures(sharedTextures, resources, slots, fines);

  const { sample, travelAt } = tileSamplers(tiles, frame), ground = sample('ground'), roadAt = sample('roadAt'), roadAcross = roadAt;
  const lighting = mappedLighting(scene, renderer, { around: () => cameraTarget }, ground), descent = landingShadow(lighting.sun), seat = fightSeat(lighting.sun);
  lifetime.defer(() => lighting.dispose());
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  // Its water, cars and people are marked as moving, so from above the still part is kept.
  const film = makeFilm(renderer, { board, sun: lighting.sun, detail: mats.detail, river: blank, riverArea: new THREE.Vector4(0, 0, 1, 1), keep: true });
  lifetime.defer(film.dispose);
  lifetime.defer(() => blank.dispose());
  // The river mirrors what stands around it, as in a region. One mirror serves every tile.
  const mirror = reflection ? sharedMirror(640) : undefined;
  if (mirror) lifetime.defer(() => mirror.dispose());
  // 답을 읽는 자리는 지도마다 한 벌이다.
  const waters = mirror && waterMirror(renderer.getContext(), { mirror, tiles: () => tiles.values(), reach: half + longest, riverLevel: (x, z) => city?.id === 'seoul' ? hanWaterY(frame.easting(x)) : frame.level(x, z) });
  if (waters) lifetime.defer(() => waters.dispose());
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
  let farOpening;
  let flying = false, arrivedFromFlight = false;

  const farLoads = farLoading({
    parts: seoulCity ? {
      han: () => loadFarHan(base, index.regions[region], index.grid, mats, builtAt, signal).then(water => {
        if (closed) return water.dispose();
        han = water;
        film.river(han.uniforms.hanCover.value, han.uniforms.hanArea.value);
        han.light(profile);
        scene.add(han.group);  spans.attach(han.group, true);
        return han;
      }),
      landmarks: () => import('./far-landmarks.js').then(({ farLandmarks }) => {
        if (closed) return;
        landmarksFar = farLandmarks(frame, index.regions[region], mats.detail);
        landmarksFar.group.visible = false;
        landmarksFar.light(profile);
        scene.add(landmarksFar.group);  spans.attach(landmarksFar.group, true);
        return landmarksFar;
      }),
    } : {},
    async ground(parts) {
      const [ground] = await Promise.all([loadFarGround(base, index.regions[region], { signal, anisotropy, renderer, layers: slots.length, detail: mats.detail,
        cards: mats.facades.at(-1).userData.cards, han: parts.han, models: parts.landmarks, compress: packsColours() }), mats.packed, kit.packed]);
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
      scene.add(ground.mesh);  spans.attach(ground.mesh, true);
    },
    wait: () => beforeMapRetry(signal), stopped: () => closed || Boolean(signal?.aborted),
  });
  function fetchFar() {
    if (!far) far = null;
    // A city whose far ground is not built yet shows its tiles and the air past them.
    if (city && !city.far?.spanM) return farOpening = Promise.resolve();
    return farOpening = farLoads.open();
  }
  const skyward = new Set([...mats.roofs, ...mats.roofTiles, mats.laneWhite, mats.laneYellow, mats.lanes, mats.deck]);
  const faceSky = root => root.traverse(mesh => { if (mesh.isMesh && skyward.has(mesh.material)) mesh.layers.set(skywardLayer); });

  const landmarks = [];
  let placeRevision = 0;
  /** 조각 안의 좌표로 옮긴 촬영 지점. */
  const placesIn = ({ offset: [x, z] }) => landmarks.filter(place => place.point).map(({ point, live }) => ({ point: [point[0] - x, point[1] - z], live }));
  // 이 도시의 조각이 쓰는 모형 묶음. 지도가 열리면 미리 받아, 뒤에 새 배포가 나가 옛 파일이 없어져도 쓴다.
  const models = tileModules(), cityModels = ['hanok', seoulCity ? 'seoul' : 'gonjiam'];

  let openedScene = false;
  function modelFailed(tile, cause) {
    if (closed || tile.state === 'gone' || signal?.aborted) return;
    // Every city draws the plain buildings and records why the models were left out (building-use.js).
    console.error(cause);
  }

  // 고친 건물은 옛 벽을 걷는 그 장에 바로 보인다.
  /** Whether a tile lies within reach of the summit tower, where the broadleaved crowns catch the warm sky of the south-east slopes. */
  const nearSummit = tile => Boolean(tile.data?.manifest.namsanTower);

  /** Starts a tile in a free slot: its layers are fetched, then read and built a step at a time.
   * 여벌 자리 `spare` 를 주면 같은 번호의 열린 조각을 그대로 두고 화면 밖에서 지을 조각을 돌려준다. */
  function open(id, spare) {
    if (closed || signal?.aborted) return false;
    const slot = spare ?? slots.find(each => !each.tile);
    if (!slot) return false;
    if (openedScene) models.prefetch(cityModels);
    retire.finish(id);
    const first = firstLoads.get(id);
    const controller = first?.controller ?? new AbortController(), offset = frame.middle(id);
    const tile = { id, slot, offset, controller, state: 'fetching', tasks: [], resumed: [], loose: new Map(), light: [], tick: [], clear: [], lifetime: [], subjects: [], posts: [], walls: [] };
    slot.tile = tile;
    if (spare) tile.backstage = []; else tiles.set(id, tile);
    tile.group = new THREE.Group();
    // Choose once for the whole tile. Returning to the sky must not change
    // how a partially assembled road tracks the groups still in the queue.
    tile.streamSurface = !board && !flying && (!openingFlight || arrivedFromFlight);
    if (!board) tile.group.visible = false;
    tile.group.position.set(offset[0], 0, offset[1]);
    tile.camera = localCameras(offset);
    // A board has no fine pass. Other views can reuse this tile's gzip layers until it leaves.
    if (!board && seoulCity) tile.packedLayers = first?.packedLayers ?? new Map();
    firstLoads.delete(id);
    requestTile(tile, first?.request);
    return spare ? tile : true;
  }

  function requestTile(tile, first) {
    const { id, controller, slot } = tile;
    fetchTileInputs(tile, { layers: requestLayers, settings, first, wait: async signal => { await shelf.forget(id); await beforeMapRetry(signal); } }).then(inputs => {
      if (!inputs || slot.tile !== tile || controller.signal.aborted) return;
      const { bytes, entries } = inputs;
      tile.bytes = bytes;
      if (seoulCity) tile.entries = entries;
      tile.state = 'reading';
      const layers = {};
      tile.tasks.push(...tileLayers.map(name => ({ klass: 0, label: 'read ' + name, *run() { layers[name] = yield* layerSteps(bytes[name]); } })), { klass: 0, label: 'prepare', *run() { tile.data = tileScene(index, id, layers); yield; yield* prepare(tile); } });
      growing = true;
    }, error => { if (slot.tile === tile && !controller.signal.aborted) console.error(error); });
  }

  /** 붙들어 둔 출발지와 앞길을 놓는다. `route` 에 있는 조각의 파일은 남긴다. */
  function releaseLaunch(route = []) {
    launchTiles.clear();
    trimLaunch(launchLoads, firstLoads, route, dropLoad);
  }

  // 비행이 지나는 조각만으로 내려앉을 수 있는 자리들. 비행하는 동안 그 가운데 하나의 네 조각을 늘 지어 둔다.
  const flightIds = flightPacks?.flatMap(pack => pack.tiles) ?? flightSeen;
  const landingReady = id => { const tile = tiles.get(id); return Boolean(tile?.planned && tile.state === 'built' && !tile.arriving && tile.flightWarmed); };
  const keeper = landingKeeper(landingSpots(frame, flightIds, tileReach(touch, { above: true }).open), landingReady);
  /** 비행과 출발지 13곳이 쓸 파일을 모두 받는다. 묶음이 없는 개발 서버에서는 하나씩 받는다. 운영자가 고친 건물의 파일은 묶음에 없어 따로 받는다. */
  const receiveFlight = flightReceiver({ shelf, flightFiles, flightIds, packs, base, index, settings, signal });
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
      const kept = new Set(keeper.ids), spareBut = pinned => flightSpare(tiles.values(), cameraTarget, landingTile, staging.at,
        tile => entryTiles.has(tile.id) || launchTiles.has(tile.id) || staging.ids.includes(tile.id) || battle?.keepTile?.(tile) || tile.warming || pinned.has(tile.id));
      // 작전 화면에서 고른 출발지는 내려앉을 자리보다 먼저다.
      const spare = spareBut(kept) ?? (entryTiles.has(id) ? spareBut(new Set()) : undefined);
      if (!spare) return false;
      close(spare);
    }
    return open(id);
  }

  function close(tile, gradual = false) {
    drafts.left(tile);
    const wasFlight = fromFlight.delete(tile);
    if (!tile.backstage) battle?.closed(tile);
    cover?.release(tile);
    tile.state = 'gone';
    clearTilePieces(tile);
    props.remove(tile); roofs.remove(tile); tile.details?.leave();
    tile.controller.abort();
    for (const packed of tile.packedLayers?.values() ?? []) mapBuffers.recycle(packed);
    tile.packedLayers?.clear();
    settings.release(tile.id);
    if (building?.tile === tile) building = undefined;
    if (tile.group.visible) recast(renderer, lighting.sun, tile.group);
    tile.group.removeFromParent();
    for (const dispose of tile.lifetime) {
      try { dispose(); } catch (error) { console.error(error); }
    }
    fines.coarse(tile);
    emptySlot(tile.slot);
    if (tiles.get(tile.id) === tile) tiles.delete(tile.id);
    for (let i = warming.length; i--;) if (warming[i].tile === tile) warming.splice(i, 1);
    const groups = [standing.close(tile.group), ...leaveParts(tile)];
    if (gradual && !covered() && !(touch && wasFlight)) retire.start(tile.id, groups);
    else release(groups);
    collection.left();
  }

  function rebuild(id, { keepInputs = false } = {}) {
    if (drafts.again(id)) return;
    const tile = tiles.get(id);
    if (!tile) return;
    if (keepInputs && !drafts.of(id) && canKeepTileInputs(tile)) return;
    close(tile);
    open(id);
  }
  const plans = planRetry(rebuild);

  const watchSight = (tile, clear) => watchTileSight(tile, () => sight, clear);

  /** Everything a tile is built from, in the order a far camera sees it: ground, buildings, bridges, water, trees, then what shows only near. */
  function* prepare(tile) {
    const { data, slot } = tile;
    tile.use = makeBuildingUse(tile.id);
    if (seoulCity) yield* tileRecordSteps(tile, { files: bridgeFiles, grid: index.grid, draft: () => drafts.of(tile.id) });
    const { plain, terminal, roadAt, terrainAt, uncut, approach, recorded } = yield* groundsUnderCoverSteps(tile, data, seoulCity);
    // The ground inside the water mask gives way above this. A brook, or a lake or river of the stream records, follows its own banks, which may lie below the tile's river level.
    const level = tile.riverLevel = (x, z) => frame.level(x + tile.offset[0], z + tile.offset[1]) ?? data.elevation.waterY;
    tile.water = x => hanWaterY(frame.easting(tile.offset[0] + x));
    slot.waterY.value = yield* lowestWaterSteps(data, level, tile.water);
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
      yield loadPartModels(tile, wanted, { settings, stand(id) { replaced.add(id); partIds.add(id); } });
      if (tile.state === 'gone') return;
    }
    // 전투에서 무너진 건물은 조각을 다시 지을 때 짓지 않는다.
    for (const id of [...battle?.fallen.get(tile.id) ?? [], ...tile.unbuilt ?? []]) replaced.add(id);
    // Platforms and covered roads that a register also holds as one-storey buildings.
    for (const id of recordedWorks(data)) replaced.add(id);
    Object.assign(tile, { ground: plain, roadAt, terrainAt, travelAt: roadHeight(data, roadAt) });
    yield;
    const inside = (x, z) => x >= -half && x < half && z >= -half && z < half;
    let rocks = [], halls = [], oldTown, gonjiam, seoul, landmarksHere = [], woods, painted;
    // Only the old town and the station square with the rock have their own models. They load before the tile's steps are queued:
    // a step that waits lets the next step of the same tile run, and those use the models. The rock stands on a tile of its own, away from the station.
    const hanokRoofs = data.structures.buildings.some(({ roof }) => roof === 'hanok');
    const station = shotsIn(data.manifest).some(({ kind }) => kind === '역' || kind === '바위');
    // Seoul's landmarks with models of their own (seoul-landmarks.js) load the same way.
    const seoulHere = (data.manifest.namsanTower && (shotsIn(data.manifest).some(namsanExhibit) ||
      data.structures.buildings.some(b => b.sourceId === 'gis_buildings/11170000099490' || b.sourceId === 'gis_buildings/11140000212740'))) || shotsIn(data.manifest).some(({ kind }) => ['팔각정', '봉수대', '케이블카', '동상', '성당', '조형물', '구역사', '비석', '시장문', '거리입구', '서울공공건물', '묘소', '디디피', '홍대정문', '홍대시설', '봉은사', '삼성거리시설', '잠실롯데', '잠실랜드마크', '경기장'].includes(kind)) || jongnoInTile(data.manifest);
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
      landmarksHere = seoul.seoulPlans(recorded(), terrainAt); yield;
      const owned = new Set(seoul.standsIn(landmarksHere, recorded().structures.buildings));
      for (const id of owned) { replaced.add(id); partIds.delete(id); }
      // Its own model wins over a class model the settings name for the same building.
      tile.partModels = tile.partModels.filter(({ item }) => !owned.has(item.id));
    }
    yield;
    if (oldTown) halls = oldTown.hanokPlans(data, terrainAt);
    for (const { id } of halls) if (id) replaced.add(id);
    const village = oldTown?.villagePlan(data);
    const town = oldTown?.townRequest(data, terrainAt, halls, village, [...tile.unbuilt ?? [], ...partIds]);
    tile.handed = new Set(modelledIds(data.structures.buildings, oldTown).filter(id => !town?.own.has(id)));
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
    const deferBuildings = isDeferredFlightTile(tile, flightSeen, frame, arrivedFromFlight, openingFlight, keeper);
    if (deferBuildings) tile.deferredBuildings = true;
    const sentSettings = yield* sendSettingsSteps(tile.entries, tile.controller.signal), plan = (deferBuildings
      ? drawTilePlan(slot.textures, data, tile.bytes, placesIn(tile), replaced, Boolean(data.manifest.namsanTower), sentSettings, true, () => slot.tile === tile, town, false, true)
      : drawTilePlan(slot.textures, data, tile.bytes, placesIn(tile), replaced, Boolean(data.manifest.namsanTower), sentSettings, true, () => slot.tile === tile, town))
      .then(found => {
        if (!found || slot.tile !== tile) return;
        plans.drawn(tile);
        ({ woods, shapes, roadWords: painted } = found);
        applyRelief(shapes?.relief);
        if (shapes) shapes.relief = undefined;
        // The plan's three pictures go up before the ground that reads them joins the picture.
        sendPlan(tile, slot.textures, () => { tile.planUploaded = true; });
      }, error => { console.error(error); if (plans.failed(tile)) return; woods = []; applyRelief(); });
    function* planDrawn() { if (!woods) yield plan; }
    tile.bytes = undefined;
    if (village) tile.subjects.push(village.subject);
    const pavilion = landmarksHere.find(plan => plan.kind === '팔각정');
    yield;
    const fronts = yield* civicPlanSteps(data, roadAt, seoulCity, landmarksHere, halls, village), faced = facedBy(fronts);
    yield;
    const stops = yield* stopSiteSteps(data, seoulCity), atStop = inStop(stops), atDoor = inForecourt(fronts), atBridge = besideBridge(data);
    yield;
    const grounds = yield* groundsPlanSteps(data, terrainAt, seoulCity, fronts), overGrown = onGrounds(grounds), pockets = yield* pocketPlanSteps(data), inParks = inPocket(pockets);
    yield;
    const taken = point => atStop(point) || atDoor(point) || atBridge(point) || inParks({ x: point[0], z: point[1] }) || (gonjiam ? gonjiam.aroundRock(rocks)({ x: point[0], z: point[1] }) : false);
    const shops = [];
    tile.light.push(() => shops.forEach(light => light(profile.glow)));
    // A car stands under a viaduct, not in a deck that crosses at the height of the bank.
    const deckOver = undersides(data.viaducts), underLowDeck = ([x, z]) => deckOver(x, z) < terrainAt(x, z) + 2.2;
    const civicLandmarks = seoul?.civicLandmarks(landmarksHere) ?? [];
    const fields = seoulCity ? namsanFields(data.surface.green) : [];
    const landmark = battle && (each => battle.landmark(each));
    const buildHouses = function* (group) {
      yield* planDrawn();
      yield* tileBuildingSteps(tile.housesGroup = group, tile, { shapes, mats, replaced, modelled: partIds, civic: civicLandmarks, fronts, seoul, profile: () => profile, landmark, stands: () => [...seoul?.standsIn(landmarksHere, data.structures.covers) ?? [], ...battle?.fallen.get(tile.id) ?? []] });
    };
    const buildModels = group => tileOwnModelSteps(group, tile, { terminal, hospital, gaTower, namsanTower }, { oldTown, village, town, shapes: () => shapes, mats, civic: civicLandmarks, profile: () => profile, planDrawn, landmark,
      rocksHere() { if (gonjiam) rocks = gonjiam.rockPlans(data, terrainAt); } });
    const far = [
      function* (group) {
        yield* planDrawn();
        const terrain = shapes ? groundIn(slot, shapes.ground, shapes.groundSpans) : yield* terrainSteps(data.elevation, data.surface.water.length ? slot.ground.terrain : slot.ground.terrainSolid, approach, undefined, inside, tileEdge(data));
        group.add(terrain, ...slot.groundMeshes?.slice(1) ?? []);
        if (fields.length) group.add(fieldMesh(terrain.geometry, fields));
        // The slot's own buffers now hold the ground. The worker's arrays go, or every closure of this tile keeps them as long as it stands.
        if (shapes) shapes.ground = undefined;
      },
      // Road paint comes with the building walls from the worker.
      function* (group) {
        yield* planDrawn();
        if (!shapes?.shells) assembleRoadPaint(group, data, roadAt, mats, terrainAt);
      },
      ...deferBuildings ? [] : [buildHouses],
      // These wait for nothing, so the near parts that read `tile.rails` always come after them.
      function* (group) { tile.rails = yield* railBedSteps(group, data, { ground: terrainAt, detail: mats.detail, half, plan: tile.railPlan }); },
      function* (group) { tile.sites = yield* siteSteps(group, data, { ground: terrainAt, land: earth, detail: mats.detail }); },
      ...deferBuildings ? [] : [buildModels],
      function* (group) {
        yield* bridgeSteps(group, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, ownRail(data), drivingLines(data.mobility.roads, data.viaducts?.strips));
        yield* supportSteps(group, data, terrainAt, [...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath)], mats);
      },
      function* (group) { yield* viaductSteps(group, data, terrainAt, mats); yield* hanStructureSteps(group, data.manifest.tile, mats); },
      group => tileWaterSteps(group, tile, { level, mats, mirror, watch: mesh => waters.watch(mesh), seoul: seoulCity, profile: () => profile, planDrawn,
        // 모든 조각이 함께 쓰는 물결 그림은 지도를 닫을 때 놓는다.
        keepRipples(ripples) { if (!sharedTextures.has(ripples)) { sharedTextures.add(ripples); resources.useTextures([ripples]); } },
        dry: (x, z) => inside(x, z) && terrainAt(x, z) - plain(x, z) < .3 && !atBridge([x, z]) }),
      function* (group) {
        yield* planDrawn();
        const atRock = gonjiam ? gonjiam.aroundRock(rocks) : () => false;
        const planting = yield* tileWoodSteps(group, tile, { pockets, relief, renderer, kit, cut: approach.cut, deckOver, summitGround: nearSummit(tile) ? plain : undefined,
          woods: () => pavilion ? woods.filter(({ x, z }) => !seoul.onSummitPlaza(x - pavilion.point[0], z - pavilion.point[1])) : woods,
          plazas: [namsanTower?.item, village?.yard, ...(data.street.records ?? []).filter(row => row.role === 'site' && row.ring)].filter(Boolean),
          blocked: row => overGrown(row) || inParks(row) || atRock(row) });
        // The worker's list of woods is planted now; only the rows stay.
        woods = [];
        if (battle) onStage(tile, () => battle.planted(tile));
        tile.tick.push((seconds, camera, tank, time) => planting.update(camera, seconds, tank, time));
        watchSight(tile, (eye, target) => planting.keepClear(eye && eye.distanceTo(target), seoulCity));
      },
    ], near = [
      group => tileSignSteps(group, tile, { stops, fronts, grounds, pockets, halls, rocks: () => rocks, landmarks: landmarksHere }, { oldTown, gonjiam, seoul },
        { seoulCity, cityName: city?.fullName, time, mats, profile: () => profile, failed: error => modelFailed(tile, error), landmark, taken }),
      group => fixtureSteps(group, data, roadAt, taken),
      // Every wall of the tile in one mesh, and the stairs, slopes and tunnels of its records in another.
      // A long line belongs to the tile that holds its middle and may run on over the next one, whose ground it then stands on.
      group => wallSteps(group, data.street.fences, (x, z) => inside(x, z) ? roadAt(x, z) : roadAcross(x + tile.offset[0], z + tile.offset[1]), data.street.roadSurfaces, { garden: mats.gardenWall, concrete: mats.bridge, sloped: city?.id === 'seoul', sunk: sunkIn(data.surface.water, data.manifest.bounds), stonesAt: city?.id === 'seoul' ? atWater(data.surface.water, data.manifest.bounds) : undefined }, taken),
      group => railSteps(group, tile.rails),
      function* (group) { tile.records = yield* recordSteps(group, data, { ground: terrainAt, bare: uncut, travel: tile.travelAt, taken, concrete: mats.bridge, land: earth, detail: mats.detail, half }); },
      function* (group) { if (!woods) yield plan; yield* roadTexts(group, painted, roadAt, words); },
      function* (group) {
        const traffic = yield* tileTrafficSteps(group, tile, { battle, buses, boxes: moving, profile: () => profile, put: (each, far) => hiding.put(each, 'far', far),
          away: () => Math.hypot(Math.max(0, Math.abs(tile.offset[0] - cameraTarget.x) - half), Math.max(0, Math.abs(tile.offset[1] - cameraTarget.z) - half)) });
        watchSight(tile, (eye, target) => traffic.keepClear(eye, target));
      },
      group => tileCrowdSteps(group, tile, { battle, profile: () => profile, pixelRatio: () => renderer.getPixelRatio(), replaced, half,
        lawns: () => [...fields, ...(village ? [village.yard] : []), ...pocketFloors(pockets), ...(seoul?.pavedFloors?.(landmarksHere) ?? [])] }),
    ];
    if (seoulCity) addSkylineStep(tile, far, data.structures.buildings, replaced);
    // The first near pass contains the summit pavilion and the plaza. They
    // must be present on arrival even when the eye is above the street range.
    if (tile.summitArrival) far.push(near.shift());
    if (deferBuildings) near.unshift(buildHouses, buildModels);
    tile.tasks.push(...farTasks(far, tile.streamSurface), ...near.map((run, index) => ({ klass: 2, label: 'near ' + index, run })));
    tile.pieces = tilePieces(tile, { half, size: pieceSize, mats, signs, stops, replaced, faced, taken, profile: () => profile, owner: cover && (id => cover.owner(tile, id)),
      addShop: (light, piece, gen) => { if (tile.state !== 'gone' && piece.generation === gen) { shops.push(light); piece.shops.push(light); } },
      addLight: (light, piece, gen) => { if (tile.state !== 'gone' && piece.generation === gen) { tile.light.push(light); piece.lights.push(light); } },
      noParking: point => underLowDeck(point) || atDoor(point) || seoulCity && overGrown({ x: point[0], z: point[1] }),
      putRoofs: (lists, piece, gen) => onStage(tile, () => { if (tile.state !== 'gone' && piece.generation === gen) { if (roofs.addPiece) roofs.addPiece(tile, tile.offset, lists, piece); else roofs.add(tile, tile.offset, lists); } }),
      putProps: (lists, piece, gen) => onStage(tile, () => { if (tile.state !== 'gone' && piece.generation === gen) { if (props.addPiece) props.addPiece(tile, tile.offset, lists, piece); else props.add(tile, tile.offset, lists); battle?.propped?.(tile, piece.box); } }) });
    yield;
    tile.railPlan = yield* railPlanSteps(data, terrainAt);
    yield;
    tile.wet = areaIndex(data.surface.water);
    tile.buildingAt = areaIndex(data.structures.buildings);
    // The original GIS polygon reaches into the open plaza. Use the modelled roof for clearance.
    const [x, z] = pavilion?.point ?? [], original = pavilion && tile.buildingAt(x, z);
    if (original && replaced.has(original.id)) tile.pavilion = { x, z, id: original.id, top: pavilion.floor + 9.6 };
    yield;
    tile.shops = shops;
    tile.details = makeDetailRange(tile.group, { carRadius: city?.id === 'seoul' ? 2.6 : 0, kept: battle && (mesh => battle.keep(mesh)), packed: true, boxes });
    watchSight(tile, tile.details.keepClear);
    tile.coverHouses = yield* coverHouseSteps(data.structures.buildings, tile.replaced = replaced, tile.offset);
    if (battle) { yield* battle.readySteps(tile); onStage(tile, () => battle.opened(tile)); }
    tile.state = 'building';
    world.add(tile.group);
    plan.then(() => { tile.planned = true; if (tile.group.visible) recast(renderer, lighting.sun, tile.group); });
  }

  let lastStep = 0;
  const makingNear = () => [...everyTile()].some(tile => tile.state !== 'failed' && (tile.state !== 'built' || tile.tasks.some(task => task.klass === 2) && closeEnough(tile) && inView(tile)));
  const prepareBattlePlans = (camera, target, schedule, progress, from, first) => fines.prepare(camera, target, schedule, arrive, progress, from, first);

  let building, growing = true, opened = true, preparingView = false;
  const exploring = exploreTiles({ tiles, renew, told: lost, standing: tile => stands(tile) && coversFar(tile), release: () => weaving.release(), signal, closed: () => closed });
  /** 로딩 막 뒤에서 조각을 짓는 중이다. */
  const covered = () => preparingView || exploring.waiting || staging.viewing;
  const timings = {};
  const pieceSize = touch ? 192 : 240;
  const queuePieces = () => queueTilePieces(gaze, everyTile, inView);
  // Reading a tile comes first, then what a far camera sees, then what shows only near. Nearer tiles go first within each.
  /** The step to take next: the nearest tile's earliest kind of work. */
  let here, route = [];
  const priorityOf = (tile, klass, label) => streamOrder(tile, klass, cameraTarget, landingTile ?? staging.at, here, route, label);
  function nextTask() {
    let best, score = Infinity;
    for (const tile of everyTile()) {
      prunePieceQueues(tile, release);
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
    if (task.piece) task.piece.groups.push(group);
    return { tile, group, klass: task.klass, label: task.label, piece: task.piece, gen: task.gen, steps: beginPart(tile, group, (function* () {
      const steps = task.run(group);
      if (typeof steps?.next === 'function') yield* steps;
      yield;
      if (tile.details) yield* tile.details.addSteps(group);
      yield* packGroupSteps(group); yield* boundSteps(group);
      if (cover) yield* cover.ownSteps(group, tile);
    })()) };
  }

  /** 지금 자리에서 보이는 것 가운데 아직 만들 것이 남았는지. */
  const unfinished = tile => tile.tasks.some(task => task.klass < 2 || closeEnough(tile) && inView(tile)) || tile.resumed.length || tile.parked || building?.tile === tile;
  const busy = (tile, nearby = true) => tile.tasks.some(task => task.klass < 2 || nearby && closeEnough(tile)) ||
    tile.resumed.some(task => task.klass < 2 || nearby) || tile.parked || building?.tile === tile && (building.klass < 2 || nearby);

  // A finished part joins the picture when the bytes it sends to the GPU fit in what is left of this frame's share.
  // A part larger than the share goes up alone in a frame of its own.
  const uploadShare = 3e6;
  let uploaded = 0;
  const arriving = [], warming = [], hiding = shownParts();
  const pieceRetireCtx = {
    gaze, tiles, covered, isFlying: () => flying, props, roofs, cover, retire, release, arriving, warming,
    clearBuilding: (tile, piece) => { if (building?.tile === tile && building?.piece === piece) building = undefined; },
    dropWeave: groups => weaving.drop(groups),
    recastGroup: group => recast(renderer, lighting.sun, group), eyeMeshes: () => lighting.sun.shadow.camera?.userData?.eye?.meshes,
  };
  /** 숨길 까닭을 푼다. 그림자 지도는 늘 다시 그리지 않으므로, 나온 묶음의 그림자를 이때 그린다. */
  function reveal(group, why) {
    hiding.free(group, why);
    if (group.visible && group.parent?.visible) recast(renderer, lighting.sun, group);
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
    warmth.keep(camera);
    weaving.advance(2);
    wove = performance.now() - began;
  }
  const enqueue = (tile, part) => enqueueTilePart(tile, part, arriving);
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
  const arrays = battle ? gpuArrays(renderer.getContext()) : undefined;
  let settled = 0;
  const sheets = sheetUploader(renderer);
  lifetime.defer(sheets.dispose);
  function attach(tile, group, label, piece, gen) {
    if (tile.streamSurface) stageSurface(tile, group, label);
    if (!group.children.length) {
      joinPart(tile, group);
      if (piece) { const i = piece.groups.indexOf(group); if (i >= 0) piece.groups.splice(i, 1); }
      return;
    }
    // The first view and flight warm their own meshes. During travel a turn can
    // leave the next road outside the camera until the driver is already close.
    const send = tile.streamSurface && !flying && !covered() && lastTime > 0 && (label === 'far 0' || label === 'far 1' || label === 'far 2');
    sheets.each(group, part => enqueue(tile, { ...part, piece, gen }));
    enqueue(tile, { group, send, bytes: bytesOf(group, send), piece, gen });
    tally(tile, group, label);
  }
  /** Lets the parts and pictures that fit this frame's share into the picture. */
  function arrive(until = Infinity) {
    uploaded = 0;
    const streaming = !board && !flying && (!openingFlight || arrivedFromFlight);
    if (streaming && arriving.length > 1) {
      orderUploads(arriving, cameraTarget, landingTile ?? staging.at, frame.at(cameraTarget.x, cameraTarget.z), route);
    }
    while (arriving.length && performance.now() < until && (uploaded === 0 || uploaded + arriving[0].bytes <= uploadShare)) {
      const { tile, group, texture, run, bytes, send, drop, piece, gen } = arriving.shift();
      if (tile.state === 'gone' || tile.slot.tile !== tile || tile.controller.signal.aborted || piece && piece.generation !== gen) { drop?.(); if (piece) tile.arriving--; continue; }
      tile.arriving--;
      const apart = send && bytes > uploadShare;
      uploaded += apart ? 1 : bytes || 1;
      if (texture) renderer.initTexture(texture);
      else if (run) run();
      else join(tile, group, send, apart);
    }
    if (streaming) {
      for (const tile of tiles.values()) if (revealSurface(tile)) recast(renderer, lighting.sun, tile.group);
    }
    drafts.step();
  }
  function join(tile, group, send, apart) {
    joinPart(tile, group);
    share(group);
    faceSky(group);
    spans.attach(group);
    tile.group.add(group);
    if (tile.deferredBuildings && group === tile.housesGroup) delete tile.deferredBuildings;
    reach.add(group);
    cover?.add(group, false, tile);
    keepOnGpuOnly(group, arrays, { keepOwned: Boolean(battle) });
    tile.group.updateMatrixWorld(true);
    if (battle) onStage(tile, () => battle.joined(tile, group));
    // 움직이는 동안 새로 선 묶음은 셰이더를 따로 엮은 뒤에 보인다. 그동안은 먼 땅이 대신한다. 막 뒤에서 준비하는 조각은 화면을 열기 전에 엮는다.
    if (lastTime > 0 && !covered() && tile.streamSurface && !tile.flightWarmed && !flying && !tile.backstage) weaving.hold(tile, group);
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
    if (tile.group.visible && group.visible) recast(renderer, lighting.sun, group);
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
        clockStep(timings, current, performance.now() - began);
      } catch (error) {
        building = undefined;
        modelFailed(current.tile, error);
        failPart(current, release);
        if (current.piece) { const i = current.piece.groups.indexOf(current.group); if (i >= 0) current.piece.groups.splice(i, 1); }
        // 못 만든 부분은 빈 묶음으로 넘긴다. 나머지로 조각을 마친다.
        if (current.tile.state !== 'gone') {
          if (!current.piece || current.piece.generation === current.gen) attach(current.tile, current.group, current.label, current.piece, current.gen);
          settleTile(current.tile);
        }
        continue;
      }
      if (current.tile.state === 'gone') { building = undefined; dropPart(current, release); continue; }
      if (current.piece && current.piece.generation !== current.gen) { building = undefined; dropStalePiece(current, release); continue; }
      if (done) {
        building = undefined;
        attach(current.tile, current.group, current.label, current.piece, current.gen);
        // What shows only near comes in many parts; after one is made the rest of the frame is left to the garbage collector.
        if (current.klass === 2 && nearSummit(current.tile)) keepNamsanPlanWorker();
        if (current.klass === 2 && !opening) until = 0;
        settleTile(current.tile);
      } else if (value?.then) {
        building = undefined;
        current.tile.parked = (current.tile.parked ?? 0) + 1;
        value.finally(() => {
          current.tile.parked--;
          if (current.piece && retiredGroups.has(current.group)) return;
          current.tile.resumed.push(current);
        });
      }
    } while (performance.now() < until);
    return true;
  }

  const stands = tile => tile?.planned && tile.state === 'built' && !tile.arriving && !busy(tile, inView(tile));
  /** 막 뒤에서 한 몫을 짓고 붙인다. */
  function raise(ms) { queuePieces(); grow(performance.now() + ms, true, true); arrive(); queuePieces(); }

  /** Fetches and lets go of tiles for where the camera looks and where it is heading. */
  let last = new THREE.Vector3(Infinity, 0, 0), velocity = new THREE.Vector2(), lastTime = 0;
  let landingTile, launchReady, reachNow = needed;
  const staging = tileStaging({ index, frame, tiles, slots, eye: cameraTarget, reach: needed, fetching, direct: Boolean(roams), gaze, signal, closed: () => closed, ground: {
    // 첫 화면이 칸을 다 쓰고 있으면 먼 조각을 놓고 연다. 놓지 않으면 출발지가 끝내 열리지 않는다.
    open: id => flying ? openFlight(id) : open(id),
    close, renew, requestTile, grow, arrive, queuePieces, busy, plans: prepareBattlePlans, details: (tank, schedule, progress) => prepareDetails('prepareBattle', tank, schedule, progress),
    far: () => farOpening ?? (deferOpening ? fetchFar() : undefined), firstPlan: fines.first,
  } });
  function stream(target, seconds, above, town, firstPicture) {
    const fighting = gaze.fighting(), staged = Boolean(staging.at || staging.ids.length), { open: near, keep } = tileReach(touch, { above, battle: fighting, staging: staged });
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
    if (fighting) standby.hold(battle?.standby?.());
    const path = manualAhead(frame, target, velocity, reachNow, battlePath);
    route = fighting ? roadQueue(here, path, nearby, detailReach) : path;
    const ahead = frame.around(target.x + velocity.x * heading, target.z + velocity.y * heading, reachNow);
    const priority = landingTile ?? staging.at;
    const aboveExplore = above && !fighting && !staged, held = aboveExplore ? firstPicture : undefined;
    const arrival = town && aboveExplore && townTileRequests({ frame, target, nearby, inView, tiles, capacity: slots.length,
      reserved: [priority, ...launchTiles, ...standby.ids].filter(id => index.tiles[id]), pinned: tile => tile.warming || battle?.keepTile?.(tile) });
    const want = arrival?.want ?? [...new Set([...(priority ? [priority] : []), here, ...route, ...nearby.map(({ id }) => id), ...ahead.map(({ id }) => id), ...staging.ids, ...launchTiles, ...standby.ids])];
    leaveTiles(tiles, tile => {
      const away = Math.hypot(Math.max(0, Math.abs(tile.offset[0] - target.x) - half), Math.max(0, Math.abs(tile.offset[1] - target.z) - half));
      if (away <= keep || want.includes(tile.id) || held?.includes(tile.id) || battle?.keepTile?.(tile)) {
        fromFlight.delete(tile);
        return true;
      }
      return false;
    // 전투를 준비할 때(`opened` 가 거짓)는 자리를 바로 비운다.
    }, tile => opened || fighting || fromFlight.has(tile) && !inView(tile, undefined, true), retire, close);
    if (!fighting) exploring.look(nearby.map(({ id }) => id).filter(id => index.tiles[id]));
    streamRequests(tiles, opened ? want : want.slice(0, 1), preparingView || exploring.waiting ? slots.length : fetching, id => {
      if (!index.tiles[id]) return false;
      if (!slots.some(slot => !slot.tile)) {
        // The farthest tile no one needs gives up its slot.
        const spare = [...tiles.values()].filter(tile => !want.includes(tile.id) && !held?.includes(tile.id) && !battle?.keepTile?.(tile))
          .sort((a, b) => Math.hypot(b.offset[0] - target.x, b.offset[1] - target.z) - Math.hypot(a.offset[0] - target.x, a.offset[1] - target.z))[0];
        if (!spare) return false;
        close(spare, opened && !retire.busy);
      }
      return open(id);
      // 전투는 장마다 다시 부르므로 한 장에 하나씩 요청한다. 넷을 한꺼번에 요청하면 투입한 첫 장에서 7~9ms를 쓴다.
    }, requestTile, performance.now(), fighting ? 1 : undefined);
    return arrival?.waiting;
  }

  const { reachAt, builtCells, inFlightReach } = tileHorizon(frame, tiles);
  /** 조각 바깥의 먼 땅과 강, 명소, 안개를 조각 둘레에 맞춘다. 탐색과 전투, 첫 화면이 함께 쓴다. `drawn` 은 조각을 그리는 끝, `ring` 은 카메라 둘레에 조각의 벽과 땅이 서는 원의 반지름, `end` 는 땅에서 볼 때 안개가 다 덮는 끝이다. */
  function surround(camera, target, seconds, { above, end, drawn, ring = 0, cells, wallCells, corner, battle: fighting = false }) {
    const shown = Boolean(far), inner = drawn - groundLap;
    // 땅에서 본 모습이 위에서 본 모습으로 바뀌는 동안(mapShare)에는 먼 산줄기도 함께 그린다.
    const onGround = !above || camera.userData.mapShare !== undefined;
    reach.aim(target, drawn); setRing(camera, ringWidth(ring, camera.position.y - target.y), drawn);
    drawBuildingCover(camera, hiders.faces, hiders.choose(camera, tiles.values(), whole, cover?.region, target, narrowest(camera), film.picture.height, drawEdge(target, drawn)));
    far?.marks(tiles, battle?.fallen);
    film.reach(camera.userData.mapAerial && far ? far.reach : end, end);
    far?.update(camera, target, { inner, outer: above ? 1e9 : end, cells, wallCells, corner, size: frame.size, shown, ridges: onGround ? end - 20 : 0, seconds, battle: fighting });
    // 땅에서는 안개가 옅은 데서 넘겨주므로 가까운 물이 끝나는 줄을 먼 물이 안쪽부터 받친다.
    han?.update(target, ring ? inner : drawn, above && far ? far.reach * Math.SQRT2 : end, shown, seconds, camera.userData.mapHeight);
    landmarksFar?.update(target, drawn, above && far ? far.reach + 100 : end, wallCells ?? cells, corner, frame.size, shown, above || !far ? 0 : end);
    film.far(shown && above ? far.reach : 0, onGround && far ? far.ridgeReach : 0);
  }
  /** 조각 안의 움직이는 것과 거리에 따라 바뀌는 세부, 소품, 옥상을 이 눈에 맞춘다. `eye` 는 옥상 물건을 놓을 가운데다. */
  function furnish(camera, target, seconds, reduced = false, battleView, eye = battleView?.tank ?? gaze.eye()) {
    each(tile => {
      const local = tile.camera(camera), [ox, oz] = tile.offset;
      localTarget.set(target.x - ox, target.y, target.z - oz);
      const tank = battleView && localTank.set(battleView.tank.x - ox, battleView.tank.y, battleView.tank.z - oz);
      for (const tick of tile.tick) tick(reduced ? 0 : seconds, local, tank, seconds);
      tile.details?.update(local, localTarget, tank, seconds, battleView?.steady);
    });
    boxes.send(); moving.send();
    if (battleView) props.update(battleView.steady, battleView.tank, true, camera); else props.update(camera);
    roofs.update(battleView?.steady ?? camera, eye, Boolean(battleView), camera);
    const rooftops = camera.isPerspectiveCamera && roofs.eye?.x !== Infinity && roofs.eye;
    skylineFrom.value.fromArray(rooftops ? skylineClear(Boolean(battleView)) : [0, 0]).x && skylineEye.value.copy(rooftops);
  }

  /** 높은 데서 내려다본 한 장. 비행(`flying`)과 메뉴 뒤에 세워 둔 지도가 함께 쓴다. */
  function overlook(camera, target, seconds, landing = false) {
    spans.stand(camera, { touch }, scene, dropView); retire.advance();
    weaveParts(camera);
    collection.advance();
    cameraTarget.copy(target);
    if (flying) for (const tile of tiles.values()) tile.group.visible = tile.state === 'built' && readyToFly(tile) && inFlightReach(tile, target);
    const { cells, wallCells, corner } = builtCells(target);
    surround(camera, target, seconds, { above: true, end: flightReach, drawn: flightReach, cells, wallCells, corner });
    if (!landing) furnish(camera, target, seconds, false, undefined, camera.position);
    sky.follow(camera);
    film.settle(ground(target.x, target.z), seconds);
    // 하강하는 동안에는 떠날 때의 그림자를 그대로 쓴다.
    if (!landing) lighting.follow(camera, true, true);
  }

  function each(fn) { for (const tile of tiles.values()) if (tile.data) fn(tile); }
  // Its building and water lookups come at the end of the tile's preparation.
  function tileAt(x, z) { const tile = tiles.get(frame.at(x, z)); return tile?.buildingAt ? tile : undefined; }

  // Once the base layer is visible, a lamp, facade or fine texture joining must not bring back the far geometry.
  const readyToFly = tile => tile.flightWarmed === true;

  const warmth = tileWarmth({ renderer, scene, standing, sunLayers: lighting.sun.shadow.camera.layers.mask, lifetime, mats, kept: Boolean(battle), land: earth, grounds: slots[0].ground, mirror, seoul: seoulCity, street(group) {
    // 조각이 붙을 때와 같은 차례로 재질을 고친다. 차례가 다르면 셰이더의 열쇠가 달라 쓰지 못한다.
    reach.add(group);
    cover?.add(group, false);
    scene.add(group);
  } });
  async function prepareDetails(kind, at, schedule, progress) {
    const made = [];
    if (kind === 'prepareBattle') { for (const model of busStopModels) await schedule(() => { model.prepare(); return true; }); warmth.rehearse(); }
    for (const tile of [...tiles.values()]) {
      if (!tile.details || tile.state !== 'built' || openingFlight && !readyToFly(tile)) continue;
      const [x, z] = tile.offset;
      const work = tile.details[kind](at.x - x, at.z - z);
      const advance = () => stepOn(work, made, () => closed || tile.state === 'gone');
      while (!await schedule(advance)) signal?.throwIfAborted();
      progress?.();
    }
    return made;
  }
  function light(next, nextProfile, floor) {
    profile = nextProfile;
    han?.light(profile);
    far?.light(profile);
    landmarksFar?.light(profile);
    lighting.apply(next, profile, mats, { light() {} }, sky);
    film.light(profile, floor, seoulCity ? hanWaterY(frame.easting(cameraTarget.x)) : tileAt(cameraTarget.x, cameraTarget.z)?.data.elevation.waterY ?? 0);
    reliefSun.value.set(profile.sun.position[0], profile.sun.position[2]).normalize();
    reliefLamps.value = profile.pools;
    boxes.light(profile.glow, indoors(profile));
    each(tile => tile.light.forEach(set => set()));
  }

  const exploreView = explorePreparation({ frame, index, inView, wait: exploring.wait, ground: () => far === undefined && fetchFar(),
    step(camera, target, town) {
      cameraTarget.copy(target);
      const townIds = stream(target, lastTime, gaze.look(camera, target, true), town);
      raise(24);
      return { townIds, reach: reachNow };
    } });
  return {
    board, scene, film, sun: lighting.sun, roadAt, travelAt, ground,
    /** 그 자리의 조각이 땅의 높이를 답할 수 있는지. 아니면 `ground` 는 가까운 조각의 높이를 준다. */
    stands: (x, z) => Boolean(tiles.get(frame.at(x, z))?.ground),
    tiled: true,
    frame,
    mats, partsWall, props, roofs, boxes, moving, lighting, shareTwin, inDrawReach: reach.intersects, stage: spans.attach,
    /** 조각을 다시 짓는다. 파괴 기록을 얹을 때는 준비에 들어가기 전의 입력을 이어 쓸 수 있다. */
    again: rebuild,
    leafAt: (x, z) => { const tile = tileAt(x, z); return tile?.leafAt ? tile.leafAt(x - tile.offset[0], z - tile.offset[1]) : -Infinity; },
    get posts() { return tilePosts(tiles); },
    get walls() { return tileWalls(tiles); },
    wet: (x, z) => { const tile = tileAt(x, z); return tile ? tile.wet(x - tile.offset[0], z - tile.offset[1]) : undefined; },
    waterAt: (x, z) => tileWaterHeight(tileAt(x, z), x, z),
    topAt(x, z) {
      const tile = tileAt(x, z), building = tile?.buildingAt(x - tile.offset[0], z - tile.offset[1]);
      const roof = tile?.pavilion;
      if (battle?.fallen.get(tile?.id)?.has(building?.id)) return -Infinity;
      if (roof && building?.id === roof.id) {
        return Math.hypot(x - tile.offset[0] - roof.x, z - tile.offset[1] - roof.z) <= 7.1 ? roof.top : -Infinity;
      }
      return building ? tile.tops?.get(building.id) ?? building.baseY + building.heightM : -Infinity;
    },
    get streetViews() { return tileStreetViews(tiles); },
    /** The subjects near a scene point, in the metres of the tile that holds it, and that tile's place in the scene. */
    subjectsAt(x, z) { const tile = tileAt(x, z); return tile ? { subjects: tile.subjects, offset: tile.offset } : { subjects: [], offset: [0, 0] }; },
    /** 카메라와 전차 사이에서 옅어질 때 그 건물과 함께 옅어질 번호. 건물이 없거나 조각이 없으면 0. */
    coverOwner(tileId, building) { const tile = building && cover && tiles.get(tileId); return tile ? cover.owner(tile, building) : 0; },
    get subjects() { return []; },
    tops: new Map(),
    /** The tiles that hold where the camera first looks, built before the first picture. `whole` 이면 둘레까지 막 뒤에서 세울 지도라 가운데와 함께 받고 푼다. */
    async opening(target, close, whole) {
      cameraTarget.copy(board?.center ?? target);
      // A board needs all its edges for the first picture. The continuous map starts at the aim.
      if (board) {
        for (const id of board.ids) open(id);
      } else {
        if (close) gaze.stand(target);
        opened = preparingView = Boolean(whole);
        stream(target, 0, whole);
        opened = true;
      }
      // The south edge of the summit tile lies only 112 m from the tower.
      // Build the adjoining canopy before descent, leaving street details until landing.
      const [east, north] = index.regions[region];
      const summit = opensOnTower && close && !board && Math.hypot(east + target.x - towerSite[0], north - target.z - towerSite[1]) < 10;
      // The wide approach has no street-level eye. The first live camera
      // update queues close details for the actual eye, not the tower shaft.
      if (summit) gaze.stand();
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
          if (whole) stream(target, 0, true);
          grow(performance.now() + (summit || whole ? 24 : 12), true, batch);
          await new Promise(resolve => setTimeout(resolve, batch || whole ? 1 : 8));
          signal?.throwIfAborted();
        }
        openedScene = true;
        if (!board) models.prefetch(cityModels);
      } finally {
        clearInterval(queueing); preparingView = false;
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
    places(list) { landmarks.splice(0, landmarks.length, ...list); placeRevision++; },
    keepClear(eye, target) {
      sight = [eye?.clone(), target?.clone()];
      each(tile => tile.clear.forEach(clear => clear()));
    },
    async compile(camera) {
      if (surfaceBuffers) surfaceBuffers.warm();
      if (!lettered) { lettered = true; rehearsePrints(); preparePlanters(); parkModel.prepare(); }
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
    // 첫 화면에 드는 조각과 내려앉을 자리, 작전 출발지를 칸에 붙인다.
    reserveFlightView(points, origin, plans) {
      entryTiles.clear();
      if (!points) return;
      releaseLaunch();
      const destinations = points.map(point => frame.at(point.x, point.z));
      planFlightEntry({ frame, index, needed, flightSeen, destinations, origin, plans, slotLimit: slots.length, hasTile: id => tiles.has(id), launchTiles, launchLoads, entryTiles });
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
    /** 조각 바깥을 채우는 먼 땅을 탐색의 로딩에서 받는다. */
    async receiveFar() { if (!board && far === undefined) await fetchFar(); },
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
        if (tile.streamSurface && !flying) continue;
        if (tile.flightWarmed || !this.flightReady(tile.id)) continue;
        const value = priorityOf(tile, 0);
        if (value < score) { best = tile.id; score = value; }
      }
      return best;
    },
    nextFlightPart(camera, output, schedule) {
      while (warming.length) {
        const { tile, group } = warming.shift();
        if (tile.state === 'gone') continue;
        return warmth.warm([group], camera, output, schedule, () => closed || tile.state === 'gone').then(() => {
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
      try { await warmth.warm([tile.group], camera, output, schedule, () => closed || tile.state === 'gone'); }
      finally { tile.warming = false; }
      if (closed || tile.state === 'gone') return;
      tile.flightWarmed = true;
      if (arrivedFromFlight && !flying) tile.group.visible = true;
      renderer.shadowMap.needsUpdate = true;
    },
    prepareBattleDetails: (tank, schedule, progress) => prepareDetails('prepareBattle', tank, schedule, progress),
    prepareExploreDetails: (eye, schedule) => prepareDetails('prepareExplore', eye, schedule),
    /** 탐색으로 돌아간 첫 그림의 재질을 준비한다. `made`를 주면 그 소품만 준비한다. */
    warmExplore(camera, output, schedule, made) {
      const roots = made ?? scene.children.filter(object => object !== world);
      if (!made) for (const tile of tiles.values()) if (tile.state === 'built') roots.push(tile.group);
      const warm = warmth.warm(roots, camera, output, schedule, () => closed, { once: !made });
      return made ? warm : warm.then(weaving.release);
    },
    warmBattleScene(camera, output, schedule, unitsOnly, onBatch) {
      if (unitsOnly) return warmth.warm([scene], camera, output, schedule, () => closed, { onlyVisible: true, layer: unitLayer });
      const roots = scene.children.filter(object => object !== world);
      roots.push(letters);
      for (const tile of tiles.values()) if (readyToFly(tile) || !openingFlight && tile.state === 'built') roots.push(tile.group);
      return warmth.battle(roots, camera, output, schedule, () => closed, onBatch).then(weaving.release);
    },
    growBattle: staging.grow,
    prepareBattleView: (...view) => board ? undefined : staging.view(...view),
    prepareBattlePlans,
    releaseBattleView: staging.release,
    prepareBattle: staging.stand,
    prepareExploreView: exploreView.prepare,
    refetchTiles: exploring.refetch,
    /** 첫 화면을 열 준비. 화면에 드는 조각을 열고, 먼 땅과 강, 명소가 다 오면 첫 자세를 맞춘다. */
    async warmFlight({ camera, target }) {
      cameraTarget.copy(target);
      gaze.stand();
      const ground = far && han && landmarksFar ? undefined : fetchFar();
      for (const id of flightSeen) openFlight(id);
      let waiting = Boolean(ground);
      ground?.finally(() => { waiting = false; });
      while (waiting) {
        grow(performance.now() + 4, true, true);
        arrive();
        await new Promise(resolve => setTimeout(resolve, 0));
        signal?.throwIfAborted();
      }
      await ground;
      if (!far || !han || !landmarksFar) throw new Error('서울 상공 자료를 열 수 없습니다.');
      openedScene = true;
      models.prefetch(cityModels);
      this.fly(camera, target);
    },
    /** 첫 화면의 한 장. 그림은 탐색을 위에서 볼 때와 같고, 조각을 새로 받지 않는다. `landing` 이면 `destination` 으로 내려가는 중이다. */
    fly(camera, target, seconds = 0, landing = false, destination) {
      flying = true;
      overlook(camera, target, seconds, landing);
      if (landing && destination && !retire.busy) {
        const spare = flightSpare(tiles.values(), destination, landingTile, staging.at,
          tile => !canRetireFlight(tile, target, destination, flightReach + half) || entryTiles.has(tile.id) || launchTiles.has(tile.id) || keeper.ids.includes(tile.id) || battle?.keepTile?.(tile));
        if (spare) close(spare, true);
      }
    },
    /** 메뉴 뒤에 세워 둔 지도의 한 장. 전투의 시선과 가림을 풀고 이미 연 조각만 그린다. 조각을 새로 받거나 놓지 않는다. */
    hover(camera, target, seconds) {
      gaze.fight(false);
      cover?.frame(undefined, target, seconds);
      arrive(performance.now() + 2);
      overlook(camera, target, seconds);
    },
    openTiles: () => [...tiles.keys()],
    /** 그 조각이 다 서서 위에서 내려다볼 수 있는지. */
    standsWhole(id) {
      const tile = tiles.get(id);
      return Boolean(tile?.planned && tile.state === 'built' && !tile.arriving && coversFar(tile));
    },
    cover,
    /** 이 장에서 새 조각의 셰이더를 엮은 시간(ms). */
    get wove() { return wove; },
    collection: collection.counts,
    arrays: arrays?.counts,
    ...settling(collection),
    /** 셰이더를 엮느라 숨긴 묶음이 남아 있으면 참이다. 지도는 그동안 그림을 이어 그린다. */
    update(seconds, camera, reduced, target, casting, battleView) {
      retire.advance();
      weaveParts(camera);
      if (covered()) retire.finish();
      collection.advance(battleView ? performance.now() : undefined);
      if (arrays && performance.now() - settled > 1000) { settled = performance.now(); arrays.settle(); }
      // 첫 화면, 탐색, 전투가 같은 지도를 쓴다. 시작 주소의 모드는 전환 뒤에도 바뀌지 않는다.
      const fighting = Boolean(battleView);
      gaze.fight(fighting);
      if (fighting) staging.release();
      if (flying) {
        flying = false; arrivedFromFlight = true; descent.land(); retire.finish();
        dropPrefetch(launchLoads);
        for (const tile of tiles.values()) {
          fromFlight.add(tile);
          landTile(tile);
        }
      }
      spans.stand(camera, { battle: fighting, touch }, scene, dropView); cover?.frame(battleView?.steady, target, seconds, battleView?.tank, battleView?.coverCell);
      cameraTarget.copy(target);
      // 달리는 동안에는 다 만든 부분이 여럿 기다려도 한 프레임에 이만큼만 붙인다.
      arrive(arrivedFromFlight ? performance.now() + 4 : fighting ? performance.now() + 2 : Infinity);
      const above = gaze.look(camera, target);
      if (!board) stream(target, seconds, above, false, exploreView.takeFirstTiles());
      retireOutOfRangePieces(pieceRetireCtx);
      queuePieces();
      fines.refine(camera, target, makingNear, lastStep);
      if (!board) {
        // From above, built tiles are drawn whole and the far ground fills the rest. On the ground the walls and the ground of the tiles stand inside a ring
        // around the camera, the boxes and the far ground stand past it, and the air hides everything past the end.
        const rules = fighting ? fought : explored, end = reachAt(target, above && !far, rules.reach), { cells, wallCells, corner } = builtCells(target), { drawn, ring } = standReach(rules, { far, above, end });
        // On the ground the ridges past the end stand above the haze as they do in a photograph.
        if (far === undefined) fetchFar();
        else if (farLoads.due) {
          if (far) farLoads.mend().then(whole => { if (whole && !closed) fetchFar(); });
          else fetchFar();
        }
        surround(camera, target, reduced ? 0 : seconds, { above, end, drawn, ring, cells, wallCells, corner, battle: Boolean(battleView) });
      }
      furnish(camera, target, seconds, reduced, battleView);
      sky.follow(camera);
      film.settle(ground(target.x, target.z), seconds);
      seat.watch(camera, fighting ? target : undefined, seconds);
      lighting.follow(camera, casting, descent.staged(fighting));
      return weaving.hidden > 0;
    },
    light,
    /** Draws the river's mirror before the picture when some of a river near where the camera looks is in the camera's view.
     * On the terminal's ground view the river is behind the camera: the mirror took a quarter of the draws and 30% of the triangles. */
    beforePicture(camera) {
      if (mirror) waters.draw(renderer, scene, camera, cameraTarget, gaze.fighting());
    },
    addRing() {},
    ...finds,
    /** Draws a tile again with a draft setting for one building (null: the published one). The old tile stands until the new one is whole. */
    redraw: drafts.redraw,
    onDrawn: drafts.onDrawn,
    grow(until, surely) {
      const more = staging.owning || grow(until, surely); // 가려진 첫 시야는 tile-staging.js 만 짓는다.
      return more || growing;
    },
    get growingTiles() { return [...tiles.values()].some(tile => tile.state !== 'built'); },
    get roadPending() {
      const buildingRoad = id => {
        const state = tiles.get(id)?.state;
        return state === 'reading' || state === 'building';
      };
      return gaze.fighting() && (buildingRoad(here) || route.some(buildingRoad));
    },
    lower(step, on) {
      if (step === 'shadow') lighting.lower(on);
      else if (step === 'reflection') mirror?.lower(on);
      else film.lower(step, on);
    },
    /** What the tiles hold now, for measuring. */
    count: () => ({ tiles: tiles.size, built: [...tiles.values()].filter(tile => tile.state === 'built').length, slots: slots.length, props: props.counts(), propBytes: props.bytes(),
      held: Object.fromEntries([...tiles.values()].map(tile => [tile.id, heldBytes(tile)])),
      made: Object.fromEntries([...tiles.values()].map(tile => [tile.id, { away: Math.round(gaze.away(tile)), state: tile.state, visible: tile.group.visible, ...tile.made, ground: tile.slot.groundMeshes?.[0].userData.bytes ?? 0 }])) }),
    /** 짓는 일마다 [합(ms), 가장 긴 걸음(ms), 그 걸음의 차례, 그 조각]. */
    timings: again => readSteps(timings, again),
  };
}

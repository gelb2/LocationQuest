// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// 실제 조각의 거리 소품, 간판, 차, 다리, 철길을 게임의 함수로 노드에서 짓는다. 휴대폰의 전투와 같은 거리 묶음을 쓴다. 그래픽 장치도 브라우저도 쓰지 않는다.
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';

const pen = () => new Proxy({}, { set: () => true, get: (_, key) => key === 'measureText' ? text => ({ width: String(text).length * 12, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 3 }) : key === 'getImageData' || key === 'createImageData' ? (...a) => { const [w, h] = a.slice(-2); return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; } : /Gradient|Pattern/.test(String(key)) ? () => ({ addColorStop() {} }) : () => {} });
globalThis.document ??= { createElement: () => { const page = { width: 0, height: 0, style: {} }; return Object.assign(page, { getContext: () => page.pen ??= Object.assign(pen(), { canvas: page }) }); } };
globalThis.location ??= new URL('http://127.0.0.1/');
globalThis.matchMedia ??= query => ({ matches: query.includes('coarse'), addEventListener() {} });
globalThis.screen ??= { width: 420, height: 912 };
export const load = path => import(new URL('../../game-map/src/' + path, import.meta.url));

const { loadTile, loadTileIndex, tileScene } = await load('mapped/load-tiles.js'), { readJson } = await load('mapped/load-scene.js'), { epsg5186 } = await load('mapped/tile-index.js');
const { tileShapes } = await load('world-real/tile-shapes.js'), { tileGrounds } = await load('world-real/tile-grounds.js'), { tilePieces } = await load('world-real/tile-pieces.js');
const { makeDetailRange } = await load('world-real/detail-range.js'), { packGroupSteps } = await load('world-real/part-spans.js'), { ownership } = await load('world-real/geometry.js');
const { bridgeSteps } = await load('world-real/bridges.js'), { supportSteps } = await load('world-real/bridge-supports.js'), { viaductSteps } = await load('world-real/viaducts.js'), { footbridgeSteps } = await load('world-real/footbridges.js');
const { fixtureSteps } = await load('world-real/street-fixtures.js'), { wallSteps } = await load('world-real/street-walls.js'), { recordSteps } = await load('world-real/street-records.js');
const { railBedSteps, railPlanSteps, railSteps } = await load('world-real/street-rails.js'), { trafficSteps } = await load('world-real/traffic.js'), { busStopSteps, bandOf } = await load('world-real/bus-stops.js');
const { stopSiteSteps, inStop } = await load('mapped/stop-sites.js'), { drivingLines } = await load('mapped/bridge-details.js'), { roadHeight } = await load('mapped/road-height.js'), { roadIsFootpath } = await load('mapped/road-roles.js');
const { withRailDecks, viaductRecordSteps } = await load('mapped/viaducts.js'), { bridgeDataSteps } = await load('mapped/bridge-grade.js'), { stopPrints, tactilePrints } = await load('world-real/stop-prints.js'), { PrintSheet } = await load('world-real/print-sheet.js'), { streetMaterials } = await load('world-real/street-rehearsal.js');
const { applyBuildingSettings, partsHash } = await load('mapped/building-settings.js'), { areaIndex } = await load('mapped/area-index.js'), { tileCrowdSteps } = await load('world-real/tile-lively.js'), { ownRail, besideBridge } = await load('world-real/crossings.js'), { drain } = await load('world-real/steps.js');
const site = new URL('../../game-map/public/cities/seoul/', import.meta.url), source = new URL('../../game-map/src/world-real/', import.meta.url), base = site.href;
const json = name => { const url = new URL(name, source); return existsSync(url) ? JSON.parse(readFileSync(url)) : undefined; }, records = json('bridges.json'), deckRoads = json('deck-roads.json');
export const zipped = url => { const bytes = readFileSync(url); return JSON.parse(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes); };

const published = zipped(new URL('buildings/current.json', site)).tiles;

/** 재질은 이름만 있으면 된다. */
const paper = new Map(), mats = new Proxy({}, { get: (_, name) => { if (!paper.has(name)) paper.set(name, new T.MeshStandardMaterial({ name: 'mat ' + String(name) })); return paper.get(name); } });

export const size = 960, half = size / 2;
/** 위도, 경도 둘레의 조각. `reach`(m) 안에 드는 조각만 짓는다. 좌표는 그 점이 원점이다. 조각마다 `groups` 에 이름 붙은 무리가 있다. */
export async function propsAround([latitude, longitude], { reach = 440, buses = false, log } = {}) {
  ownership.on = true;
  const options = { fetcher: async url => { const file = new URL(url); return existsSync(file) ? new Response(await readFile(file)) : new Response('', { status: 404 }); } }, index = await loadTileIndex(base, options), { grid: { west, north } } = index, [east, up] = epsg5186(longitude, latitude), at = [east - west, north - up], middle = at.map(value => Math.floor(value / size)), tiles = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const id = `${middle[0] + dx}_${middle[1] + dz}`;
    if (!index.tiles[id]) continue;
    const { bytes } = await loadTile(base, index, id, options), data = tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([name, value]) => [name, readJson(value)])));
    const x = data.manifest.anchor[0] - at[0], z = data.manifest.anchor[1] - at[1];
    if (Math.hypot(Math.max(0, Math.abs(x) - half), Math.max(0, Math.abs(z) - half)) > reach) continue;
    const viaducts = withRailDecks(json(`viaducts/${id}.json`), json(`rail-decks/${id}.json`));
    if (viaducts) drain(viaductRecordSteps(data, viaducts));
    data.settledBridges = { ...records[id], roads: deckRoads[id] };
    drain(bridgeDataSteps(data, data.settledBridges));
    // 전용 모형으로 서는 건물에는 벽 물건과 가게를 짓지 않는다(tile-world.js 의 replaced).
    if (published[id]) applyBuildingSettings(data, zipped(new URL(`buildings/tiles/${id}-${published[id]}.json.gz`, site)).buildings);
    const replaced = new Set(data.structures.buildings.filter(item => partsHash(item.settings)).map(item => item.id));
    const tile = { id, data, replaced, x, z, offset: [x, z], light: [], tick: [], state: 'building', groups: {}, roofs: [], props: [] }, { roadAt, terrainAt, uncut } = tileGrounds(data);
    Object.assign(tile, { roadAt, terrainAt, travelAt: roadHeight(data, roadAt) });
    const { ground, groundSpans, shells } = tileShapes(data, [], false, undefined, true);
    tile.ground = { arrays: ground, spans: groundSpans }; tile.houses = shells.filter(({ key }) => /^(?:facade|roof|tile|foundation)\b/.test(key));
    tile.group = new T.Group(); tile.group.position.set(x, 0, z);
    tile.details = makeDetailRange(tile.group, { carRadius: 2.6, kept: () => {}, packed: true });
    /** 한 무리를 지어 게임과 같은 차례로 거리 묶음과 칸 묶음에 넣는다. */
    const put = (name, steps) => {
      const group = new T.Group();
      try {
        const out = drain(steps(group));
        tile.group.add(group); drain(tile.details.addSteps(group)); drain(packGroupSteps(group));
        group.traverse(mesh => { mesh.userData.part ??= name; });
        (tile.groups[name] ??= []).push(group);
        return out;
      } catch (error) { log?.(`${id} ${name}: ${error.stack.split('\n').slice(0, 3).join(' ')}`); tile.group.remove(group); }
    };
    const stops = drain(stopSiteSteps(data, true)), atStop = inStop(stops), atBridge = besideBridge(data), taken = point => atStop(point) || atBridge(point);
    tile.railPlan = drain(railPlanSteps(data, terrainAt));
    put('다리', function* (group) { yield* bridgeSteps(group, data.mobility.bridges, data.surface.water, mats, data.elevation.waterY, ownRail(data), drivingLines(data.mobility.roads, data.viaducts?.strips)); yield* supportSteps(group, data, terrainAt, [...data.mobility.bikePaths, ...data.mobility.roads.filter(roadIsFootpath)], mats); });
    put('고가', group => viaductSteps(group, data, terrainAt, mats));
    put('육교', group => footbridgeSteps(group, data.street.footbridges, terrainAt, mats.detail, true));
    put('철길 바닥', function* (group) { tile.rails = yield* railBedSteps(group, data, { ground: terrainAt, detail: mats.detail, half, plan: tile.railPlan }); });
    if (tile.rails) put('철길', group => railSteps(group, tile.rails));
    put('정류장', function* (group) {
      const sheet = new PrintSheet(), tactile = tactilePrints(sheet), pictures = stopPrints(sheet, stops, bandOf, '서울특별시'), prints = yield* sheet.materialSteps(true);
      yield* busStopSteps(group, stops, roadAt, { pictures, sheet, tactile, ...streetMaterials(prints, mats.detail) });
    });
    put('거리 시설', group => fixtureSteps(group, data, roadAt, taken));
    put('담장', group => wallSteps(group, data.street.fences, roadAt, data.street.roadSurfaces, { garden: mats.gardenWall, concrete: mats.bridge, sloped: true }, taken));
    put('시설 기록', group => recordSteps(group, data, { ground: terrainAt, bare: uncut, travel: tile.travelAt, taken, concrete: mats.bridge, land: mats.land, detail: mats.detail, half }));
    put('차', function* (group) { tile.traffic = yield* trafficSteps(group, data, tile.travelAt, undefined, buses); });
    // 걷는 사람, 반짝이는 빛, 가까운 풀. 전투를 켠 지도와 같은 풀의 양이다.
    put('사람과 풀', group => tileCrowdSteps(group, tile, { battle: {}, profile: () => ({ glow: 0, sparkle: 0 }), pixelRatio: () => 1, replaced, lawns: () => [], half }));
    tile.buildingAt = areaIndex(data.structures.buildings);
    const pieces = tilePieces(tile, { half, size: 240, mats, signs: undefined, stops, replaced, faced: () => false, taken, profile: () => ({ glow: 0 }), owner: undefined, addShop() {}, noParking: () => false, putRoofs: lists => tile.roofs.push(lists), putProps: lists => tile.props.push(lists) });
    for (const { box, run } of pieces) {
      if (Math.hypot(Math.max(box[0] + x, 0, -box[2] - x), Math.max(box[1] + z, 0, -box[3] - z)) > 330) continue;
      for (const [k, { run: steps }] of run().entries()) put(['벽 장식', '가게', '벽 물건', '거리 물건', '세운 차', '연석'][k], steps);
    }
    tile.group.updateMatrixWorld(true);
    tiles.push(tile);
  }
  const here = tiles.find(tile => Math.abs(tile.x) <= half && Math.abs(tile.z) <= half);
  return { tiles, floor: here.terrainAt(-here.x, -here.z) };
}

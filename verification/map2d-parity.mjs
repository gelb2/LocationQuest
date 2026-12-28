// 정본: [2D와 3D 동시 개발](../design/GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)
// 저장소 원본만 읽는다. node --expose-gc verification/map2d-parity.mjs --tiles 4_7,-13_0,13_16
// --range 0:40 은 정렬한 격자에서 처음 40칸. 명소까지 실제 그림을 만들 때 작은 묶음에 --models 를 더한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileFetch as fetcher } from '../game-map/src/file-fetch.js';
import { loadBuildingSettings, partsHash, publishedBuildingTiles } from '../game-map/src/mapped/building-settings.js';
import { joinCities } from '../game-map/src/mapped/city-join.js';
import { humpBoundary } from '../game-map/src/mapped/contract.js';
import { readJson } from '../game-map/src/mapped/load-scene.js';
import { loadTile, loadTileIndex, tileScene } from '../game-map/src/mapped/load-tiles.js';
import { recordedWorks } from '../game-map/src/mapped/record-cover.js';
import { tileFrame, tileOf } from '../game-map/src/mapped/tile-index.js';
import { mergeLayers } from '../game-map/src/mapped/tile-merge.js';
import { withRailDecks } from '../game-map/src/mapped/viaducts.js';
import { joinedReader } from '../game-map/src/pixel-real/city-tiles.js';
import { landmarks } from '../game-map/src/pixel-real/landmarks.js';
import { borderInputs } from './map2d/border.mjs';
import { modelCheck } from './map2d/models.mjs';
import { groundsUnderCoverSteps } from '../game-map/src/world-real/road-covers.js';
import { drain } from '../game-map/src/world-real/steps.js';
import { tileRecordSteps } from '../game-map/src/world-real/tile-records.js';
import { buildings, results, streets } from './map2d/compare.mjs';

const [mode, list, option, ...rest] = process.argv.slice(2), models = option === '--models';
assert.ok(list && (models || option === undefined) && !rest.length, '--tiles 4_7 또는 --range 0:40 [--models]');
const base = new URL('../game-map/public/', import.meta.url).href;
const cities = [];
for (const [id, url] of [['seoul', base + 'cities/seoul/'], ['gwangju', base]]) {
  const index = await loadTileIndex(url, { fetcher });
  const { projection, size, west, north } = index.grid;
  assert.deepEqual([projection, size, west, north], ['EPSG:5186', 960, 210240, 551040]);
  cities.push({ id, base: url, index });
}
const { index, ownerOf, holdersOf } = joinCities(cities), frame = tileFrame(index, 'gyeongan');
const all = Object.keys(index.tiles).sort();
assert.deepEqual(cities.map(city => Object.keys(city.index.tiles).length), [762, 556]);
assert.equal(all.length, 1317);
assert.deepEqual(holdersOf('4_7'), ['seoul', 'gwangju']);
function selection() {
  if (mode === '--tiles') return list.split(',');
  assert.ok(mode === '--range' && /^\d+:\d+$/.test(list));
  const [start, end] = list.split(':').map(Number);
  assert.ok(start < end && end <= all.length);
  return all.slice(start, end);
}
const keys = selection();
assert.ok(keys.length && new Set(keys).size === keys.length && keys.every(key => Object.hasOwn(index.tiles, key)));
const city = cities[0], settings = await loadBuildingSettings({ base: city.base, fetcher, requiredTiles: publishedBuildingTiles(city, city.index, false) });
async function entries(id) {
  try { return await settings.tileSettings(id); } finally { settings.release(id); }
}
// 브라우저의 viaduct-files.js 는 import.meta.glob으로 같은 파일을 연다.
function json(path, optional = false) {
  try { return JSON.parse(readFileSync(new URL('../game-map/src/world-real/' + path + '.json', import.meta.url), 'utf8')); }
  catch (error) { if (!optional || error.code !== 'ENOENT') throw error; }
}
const [bridges, decks, roads, paving, tunnels] = ['bridges', 'deck-roads', 'road-paving', 'tunnel-paving', 'tunnel-records'].map(path => json(path));
const files = {
  loadViaducts: id => withRailDecks(json('viaducts/' + id, true), json('rail-decks/' + id, true)),
  loadBridges: id => structuredClone({ ...bridges[id], roads: decks[id] }),
  loadRoadPaving: id => structuredClone(roads[id]), loadTunnelPaving: id => structuredClone(paving[id]), loadTunnelRecords: id => structuredClone(tunnels[id]),
};
const records = id => ({ viaducts: files.loadViaducts(id), bridges: files.loadBridges(id), roads: files.loadRoadPaving(id), paving: files.loadTunnelPaving(id), tunnels: files.loadTunnelRecords(id) });
const out = results(), check = modelCheck(settings, out);
const read = joinedReader({ cities, frame, ownerOf, holdersOf }, () => ({
  fetcher, records, settings: entries, parts: check.parts,
  landmarks: models ? landmarks : { ...landmarks, *stand() {} },
}));

function total(prefix, data) {
  out.count(prefix + 'Buildings', data.structures.buildings.length);
  out.count(prefix + 'Roads', data.mobility.roads.length);
  out.count(prefix + 'Bridges', data.mobility.bridges.length);
  out.count(prefix + 'Surfaces', data.street.roadSurfaces.length);
}
async function original(city, id) {
  const { bytes } = await loadTile(city.base, city.index, id, { fetcher });
  const layers = Object.fromEntries(Object.entries(bytes).map(([name, body]) => [name, readJson(body)]));
  layers.street.data.humps = layers.street.data.humps.map(humpBoundary);
  out.count(city.id);
  total(city.id, { structures: layers.structures.data, mobility: layers.mobility.data, street: layers.street.data });
  return layers;
}
async function corrected(city, id, layers, joined) {
  const data = tileScene(city.index, id, layers), seoul = city.id === 'seoul', tile = { id, data };
  const before = data.structures.buildings.length;
  if (seoul) {
    tile.entries = await entries(id);
    drain(tileRecordSteps(tile, { files, grid: city.index.grid, draft: () => undefined }));
  }
  const count = data.structures.buildings.length;
  const grounds = drain(groundsUnderCoverSteps(tile, data, seoul));
  const { buildings: standing, covers } = data.structures;
  if (joined) {
    out.count('afterHalls', before);
    out.count('removedBySettings', before - count);
    out.count('overRoad', count - standing.length);
    out.count('covers', covers.length);
    out.count('raised', covers.filter(b => b.posts).length);
    out.count('recorded', recordedWorks(data).size);
    out.count('parts', standing.filter(b => partsHash(b.settings)).length);
    out.count('ridges', standing.filter(b => b.followRidge).length);
    out.count('holes', standing.reduce((n, b) => n + b.holes.length, 0));
    out.count('vertices', standing.reduce((n, b) => n + b.ring.length, 0));
  }
  return { data, grounds, expected: [...standing, ...covers] };
}

async function compare(id) {
  const sources = holdersOf(id).map(name => cities.find(c => c.id === name)), first = sources[0];
  const layers = await original(first, id);
  let combined = layers, omitted;
  const originals = [];
  if (sources.length > 1) {
    const other = await original(sources[1], id);
    for (const [i, raw] of [layers, other].entries()) {
      const source = sources[i], own = await corrected(source, id, structuredClone(raw), false);
      originals.push(own.expected);
      console.log(JSON.stringify({ id, city: source.id, raw: raw.structures.data.buildings.length, corrected: own.expected.length, roads: own.data.mobility.roads.length }));
    }
    combined = mergeLayers(layers, { city: sources[1].id, layers: other });
    const added = combined.structures.data.buildings.length - layers.structures.data.buildings.length;
    if (mode === '--tiles' && id === '4_7') {
      // mergeLayers는 물건마다 높이는 바꿔도 윤곽 배열은 원본을 유지한다.
      const kept = new Set(combined.structures.data.buildings.map(item => item.ring));
      omitted = other.structures.data.buildings.filter(item => !kept.has(item.ring));
      assert.equal(omitted.length + added, other.structures.data.buildings.length);
    }
    out.count('joinedExtra', added);
    out.count('joinedOverlap', other.structures.data.buildings.length - added);
  }
  total('joined', { structures: combined.structures.data, mobility: combined.mobility.data, street: combined.street.data });
  const reference = await corrected(first, id, combined, true), flat = await read(id);
  const [col, row] = tileOf(id), [east, north] = index.regions.gyeongan, [x, z] = flat.shift;
  assert.equal(frame.at(x, z), id);
  assert.ok(Math.hypot(x + east - 210240 - 960 * col - 480, north - z - 551040 + 960 * row + 480) < .001);
  const two = flat.data.structures, drawing = flat.world.buildingsAt([x - 2048, z - 2048, x + 2048, z + 2048], .3);
  if (omitted) borderInputs(frame, flat, originals, omitted, out);
  out.count('corrected3D', reference.expected.length);
  out.count('corrected2D', two.buildings.length + (two.covers?.length ?? 0));
  out.count('drawing', drawing.length);
  buildings(reference.expected, [...two.buildings, ...two.covers ?? []], [0, 0], out, id, 'data');
  buildings(reference.expected, drawing, flat.shift, out, id, 'draw');
  streets(reference.data, flat, out, id);
  if (models) {
    await check.compare(id, reference, index.grid, drawing);
    out.count('replaced', drawing.filter(b => b.solid).length);
    out.count('pages', flat.world.solids([-1e5, -1e5, 1e5, 1e5]).length);
  }
  out.count('tiles');
}
let peakMiB = 0;
for (const key of keys) {
  await compare(key);
  peakMiB = Math.max(peakMiB, Math.ceil(process.memoryUsage().rss / 1048576));
  if (peakMiB > 870) throw new Error('메모리 상한 ' + key);
  if (models || out.counts.tiles % 10 === 0) global.gc?.();
}
if (models && out.counts.parts !== (out.counts.partOverrides ?? 0) + (out.counts.partModels ?? 0)) out.miss('partAccounting', list, out.counts.parts);
console.log(JSON.stringify({ mode, list, models, peakMiB, ...out, overrides: check.overrides }));
if (Object.keys(out.errors).length) process.exitCode = 1;

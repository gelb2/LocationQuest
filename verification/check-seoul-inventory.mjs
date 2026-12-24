// 정본: [서울 조각 검사](../design/TERRAIN-DATA-CANON.md#서울-조각-검사)
// node verification/check-seoul-inventory.mjs <전체 서울 치트 검사 폴더> <결과 폴더>
// 지형, 설정, 전투용 제외 처리와 실제 게임 화면의 수를 같은 조각 번호로 대조한다.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { checkedLayer, digest } from '../game-map/tools/factory/run/publication.mjs';
import { tileScene, tileLayers } from '../game-map/src/mapped/load-tiles.js';
import { applyBuildingSettings, partsHash } from '../game-map/src/mapped/building-settings.js';
import { eachDongCell } from './cheat/tile-location.mjs';
import { dongGrid } from '../game-map/src/battle/navigation-dongs.js';
import { overRoad } from '../game-map/src/mapped/over-road.js';
import { handMade } from '../game-map/tools/factory/run/standing.mjs';
import { recordedWorks } from '../game-map/src/mapped/record-cover.js';
import { withRailDecks, withViaducts } from '../game-map/src/mapped/viaducts.js';
import { roadIsFootpath } from '../game-map/src/mapped/road-roles.js';

const [proof, out] = process.argv.slice(2);
assert.ok(proof && out, '치트 검사 결과와 저장할 폴더가 필요합니다.');
const base = 'game-map/public/cities/seoul', layers = join(base, 'tiles'), models = join(base, 'buildings');
const run = join(process.env.FACTORY_CACHE ?? 'game-map/.terrain-cache', 'seoul/factory/run');
const read = file => JSON.parse(readFileSync(file));
const optional = file => existsSync(file) ? read(file) : undefined;
const hash = file => digest(readFileSync(file));
function unpack(file, sha) {
  const bytes = gunzipSync(readFileSync(file));
  if (sha) assert.ok(/^[a-f0-9]{12}$/u.test(sha) && digest(bytes).startsWith(sha), file);
  return JSON.parse(bytes);
}
const index = read(join(layers, 'index.json')), current = read(join(models, 'current.json'));
const dongs = unpack(join(base, 'navigation/dongs.json.gz')), grid = dongGrid(dongs, [0, 0]);
const zones = read('game-map/geodata/cities/seoul/zone-tiles.json');
const photoByKey = read('game-map/tools/factory/landmarks/looks.json');
const photoByName = read('game-map/tools/factory/landmarks/seen.json');
const result = read(join(proof, 'result.json')), stream = read(join(proof, 'seoul/stream.json'));
const shots = new Map(stream.results.map(row => [row.key, row]));
const keys = Object.keys(index.tiles).sort();
assert.equal(result.checks.seoul.status, 'passed');
assert.equal(stream.expected, keys.length);
assert.equal(stream.results.length, keys.length);
assert.deepEqual(stream.errors, []);
assert.deepEqual([...shots.keys()].sort(), keys);
assert.deepEqual(Object.values(zones).flat().sort(), keys);
const zoneOf = new Map(), madeBy = new Map(), published = new Map(), logs = {};
for (const [zone, tiles] of Object.entries(zones)) {
  for (const key of tiles) zoneOf.set(key, zone);
  const stage = join(run, 'tiles', zone, 'steps.json'), line = join(run, 'line', zone + '.json');
  const sent = join(run, 'published', zone + '.json');
  const log = optional(stage), built = log?.built ?? {}, report = optional(line), ledger = optional(sent);
  const steps = Array.isArray(built) ? built : Object.entries(built);
  for (const [key, method] of steps) {
    if (!madeBy.has(key)) madeBy.set(key, []);
    madeBy.get(key).push({ zone, method, tools: log.toolsHash });
  }
  for (const [key, sha] of Object.entries(ledger?.tiles ?? {})) {
    if (tiles.includes(key)) published.set(key, { zone, sha });
  }
  logs[zone] = { stage: existsSync(stage) ? hash(stage) : null, line: report ? hash(line) : null,
    sent: ledger ? hash(sent) : null, step: report?.steps.find(row => row.단계 === '조각')?.내용,
    issues: Array.isArray(report?.notes?.화면) ? report.notes.화면.flatMap(row => row.문제 ?? []) : report?.notes?.화면?.문제 ?? [] };
}
// 동 격자의 칸 수와 실제 건물 기준점은 따로 센다. 경계와 이름은 실행 중인 게임이 쓰는 함수를 쓴다.
const perTile = new Map(keys.map(key => [key, new Map()]));
const counts = () => ({ parts: 0, excluded: 0, battle: 0, facade: 0, kept: 0, missing: 0, models: 0,
  custom: 0, work: 0, hanok: 0, fixed: 0, photoKey: 0, photoName: 0, skinMatch: 0 });
function district(key, id) {
  const map = perTile.get(key);
  if (!map.has(id)) map.set(id, { id, name: grid.name(id) || '경계 밖', cells: 0, ...counts() });
  return map.get(id);
}
eachDongCell(dongs, index.grid.size, (key, id) => {
  if (perTile.has(key)) district(key, id).cells++;
});
const unique = new Set(), samples = [], faults = [];
const parts = new Map();
function modelFor(building, settings) {
  const sha = partsHash(settings);
  if (!sha) return;
  if (!parts.has(sha)) {
    const model = unpack(join(models, 'models', sha + '.json.gz'), sha);
    const item = model.ops.find(row => row.op === 'module');
    parts.set(sha, { key: model.building, name: model.name, module: item?.id, type: item?.args?.type, skin: item?.args?.skin });
  }
  const item = parts.get(sha);
  assert.equal(item.key, building, sha);
  return item;
}
const tiles = [];
for (const key of keys) {
  const shot = shots.get(key), zone = zoneOf.get(key), sha = current.tiles[key];
  assert.equal(hash(join(proof, 'seoul', key + '.jpg')), shot.sha256, key);
  const files = index.tiles[key].layers, docs = {};
  for (const name of tileLayers) docs[name] = checkedLayer(layers, key, name, files[name]).value;
  const standing = handMade(index, key, docs);
  const settings = unpack(join(models, 'tiles', key + '-' + sha + '.json.gz'), sha);
  assert.equal(settings.tile, key);
  const data = withViaducts(tileScene(index, key, docs), withRailDecks(optional(join('game-map/src/world-real/viaducts', key + '.json')), optional(join('game-map/src/world-real/rail-decks', key + '.json'))));
  const [mx, mz] = data.manifest.anchor;
  const original = data.structures.buildings.slice(), works = recordedWorks(data);
  applyBuildingSettings(data, settings.buildings);
  const remaining = new Set(data.structures.buildings), off = new Set(overRoad(data));
  const roads = data.street.roadSurfaces.filter(row => row.role === 'road_surface'), total = counts(), roles = {};
  let motorLines = 0, walkLines = 0;
  for (const r of data.mobility.roads) {
    const name = [r.source, r.role, r.recorded ? 'record' : 'draw'].join('/');
    roles[name] = (roles[name] ?? 0) + 1;
    if (r.source !== 'osm' || r.recorded) continue;
    if (!roadIsFootpath(r)) motorLines++;
    else if (r.role !== 'cycleway') walkLines++;
  }
  let collapsed = 0, over = 0;
  for (const item of original) {
    const building = item.sourceId, entry = settings.buildings[building];
    const [x, z] = item.point, dong = district(key, grid.at(x + mx, z + mz));
    const add = field => { dong[field]++; total[field]++; };
    unique.add(building);
    add('parts');
    if (!remaining.has(item) || off.has(item.id)) {
      if (!remaining.has(item)) collapsed++;
      else over++;
      add('excluded');
      continue;
    }
    add('battle');
    if (entry?.keep) add('kept');
    else if (item.settings?.facade) add('facade');
    else { add('missing'); faults.push([key, building, '외관과 보존 표시 없음']); }
    const model = modelFor(building, item.settings);
    if (model) add('models');
    const own = standing.own.has(building) && !works.has(item.id);
    if (works.has(item.id)) add('work');
    if (own) add('custom');
    if (standing.hanok.has(building)) add('hanok');
    if (standing.fixed.has(building)) add('fixed');
    const byKey = photoByKey[building], byName = model && photoByName[model.name];
    if (byKey) add('photoKey');
    if (byName) add('photoName');
    const seen = byKey ?? byName;
    // 같은 외벽 값은 연결의 단서다. 실물 전체와 일치한다는 판정에 쓰지 않는다.
    const matched = Boolean(seen?.wall && seen.wall === model?.skin?.wall && (!seen.finish || seen.finish === model.skin.finish));
    if (matched) add('skinMatch');
    if (seen || own) samples.push({ key, building, dong: dong.id, name: dong.name, own, model: model?.name,
      byKey: Boolean(byKey), byName: Boolean(byName), matched, reference: seen?.from });
  }
  if ((motorLines || roads.length) && !shot.plan.carriageway) faults.push([key, '차도 미표시']);
  if (walkLines && !shot.plan.pavement) faults.push([key, '보행로 미표시']);
  // 촬영 위치를 남기기 전의 원본 검사에는 중심선 분류도 없다.
  const lines = shot.aim ? { motorLines, walkLines } : {};
  for (const [field, actual] of Object.entries({ ...lines, buildings: total.battle, facade: total.facade, kept: total.kept,
    uncovered: total.missing, roads: data.mobility.roads.length, surfaces: roads.length, trees: data.vegetation.trees.length, losses: 0 })) {
    if (shot[field] !== actual) faults.push([key, field, actual, shot[field]]);
  }
  const ledger = published.get(key);
  tiles.push({ key, zone, madeBy: madeBy.get(key) ?? [], ledger: ledger ? ledger.sha === sha ? 'same' : 'different' : 'missing',
    settings: sha, ...total, collapsed, over, roadLines: data.mobility.roads.length, roles, motorLines, walkLines, surfaces: roads.length,
    ngii: roads.filter(row => row.id.startsWith('street_objects/ngii-road/')).length,
    added: roads.filter(row => row.id.startsWith('street_objects/ngii-fill/')).length,
    trees: shot.trees, plan: shot.plan, shot: shot.sha256, dongs: [...perTile.get(key).values()].sort((a, b) => a.id - b.id) });
  if (tiles.length % 50 === 0) console.error(tiles.length, '조각', faults.length, '차이');
}
const totals = Object.fromEntries(Object.keys(counts()).map(field => [field, tiles.reduce((sum, row) => sum + row[field], 0)]));
const inventory = { version: 1, proof: result.revision, index: hash(join(layers, 'index.json')), settings: hash(join(models, 'current.json')),
  districts: hash(join(base, 'navigation/dongs.json.gz')), logs, tiles, totals, sourceKeys: unique.size, modelFiles: parts.size, samples, faults };
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'inventory.json'), JSON.stringify(inventory) + '\n');
console.log(JSON.stringify({ tiles: tiles.length, totals, sourceKeys: unique.size, modelFiles: parts.size, issues: faults.length, first: faults.slice(0, 4) }));
process.exitCode = Number(faults.length > 0);

// 구역 하나를 지도에 싣는다: 실행기가 만든 조각(F/run/tiles/<구역>)을 지도 조각에 더하고, 건물 설정(F/shape)과 명소 전용 모형(models/json)을 설정 파일로 쓴다.
// 지도에 서 있던 조각은 조각 파일을 바꾸지 않고 설정만 더하며, 손으로 만든 모형·측량 교정·한옥은 그대로 둔다(standing.mjs).
// --tiles를 주면 그 조각만 싣는다. 싣지 않은 조각은 지도에 있던 그대로 남는다.
// 쓰는 곳은 지도가 읽는 public/cities/seoul/{tiles,buildings}이고, 운영에서는 scripts/upload-map-store.mjs가 같은 폴더를 지도 저장소로 올린다.
//   node tools/factory/run/publish.mjs --zone cheongnyangni [--site <public/cities/seoul 자리>]
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { handMade, keepStanding } from './standing.mjs';
import { applyCorrections } from './corrections.mjs';
import { landmarkModels } from './landmark-models.mjs';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map(text => { const [key, ...rest] = text.trim().split(/[ =]/u); return [key, rest.join(' ')]; }));
if (!/^[a-z0-9-]+$/u.test(args.zone ?? '')) throw new Error('--zone <구역>이 필요합니다.');
const here = new URL('.', import.meta.url).pathname, game = join(here, '../../..');
const F = join(process.env.LQ_FACTORY_CACHE ?? process.env.FACTORY_CACHE ?? join(game, '.terrain-cache'), 'seoul/factory');
const site = args.site || join(game, 'public/cities/seoul'), from = join(F, 'run/tiles', args.zone, 'public/tiles');
const read = file => JSON.parse(file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file)), sha = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const write = (file, body) => { writeFileSync(file + '.tmp', body); renameSync(file + '.tmp', file); };

// 0. 관문: 전용 모형이 없는 명소가 하나라도 있으면 아무것도 싣지 않는다. 일반 건물 규칙으로 채우고 넘어가지 않는다.
const gate = landmarkModels(args.zone);
if (gate.missing.length) { console.error(`전용 모형이 없는 명소 ${gate.missing.length}곳, 발행하지 않는다: ` + gate.missing.map(each => `${each.name}(${each.why})`).join(', ')); process.exit(1); }

// 1. 조각: 해시 이름의 층 파일을 복사하고 목록에 더한다. 구역 밖 조각은 그대로 둔다.
const added = read(join(from, 'index.json')), listFile = join(site, 'tiles/index.json'), list = read(listFile), only = args.tiles ? new Set(args.tiles.split(',')) : null, ids = Object.keys(added.tiles).filter(id => !only || only.has(id));
for (const id of Object.keys(added.tiles)) if (only && !only.has(id)) delete added.tiles[id];
const stepsFile = join(F, 'run/tiles', args.zone, 'steps.json'), built = existsSync(stepsFile) ? read(stepsFile).built ?? {} : {}, standing = new Set(ids.filter(id => list.tiles[id] && built[id] !== 'whole'));
const changed = ids.filter(id => JSON.stringify(list.tiles[id]?.layers) !== JSON.stringify(added.tiles[id].layers));
for (const id of changed) { rmSync(join(site, 'tiles', id), { recursive: true, force: true }); mkdirSync(join(site, 'tiles', id), { recursive: true });
  const named = new Set(Object.entries(added.tiles[id].layers).flatMap(([layer, values]) => values.filter(value => typeof value === 'string').map(value => `${layer}-${value.slice(0, 12)}`)));
  for (const file of readdirSync(join(from, id))) if (named.has(file.split('.')[0])) cpSync(join(from, id, file), join(site, 'tiles', id, file)); }
if (changed.length) write(listFile, JSON.stringify({ ...list, tiles: { ...list.tiles, ...added.tiles }, revision: createHash('sha256').update(JSON.stringify({ ...list.tiles, ...added.tiles })).digest('hex') }));

// 2. 설정: 조각마다 자동 설정 하나. 명소는 전용 모형을 단다. 모형의 건물키가 어느 조각에도 없으면 적어 둔다.
const out = join(site, 'buildings'); mkdirSync(join(out, 'tiles'), { recursive: true }); mkdirSync(join(out, 'models'), { recursive: true });
const currentFile = join(out, 'current.json'), current = existsSync(currentFile) ? read(currentFile) : { v: 1, city: 'seoul', revision: 0, tiles: {} };
const { models } = gate;
const placed = [], tiles = {}, settings = [];
let corrected = 0;
// 작은 층은 압축하지 않은 채로 있다.
const layersOf = id => Object.fromEntries(tileLayers.map(layer => { const file = join(from, id, `${layer}-${added.tiles[id].layers[layer][0].slice(0, 12)}.json`); return [layer, read(existsSync(file + '.gz') ? file + '.gz' : file)]; }));
const ledger = {};
for (const id of ids) {
  const shaped = read(join(F, 'shape', id + '.json.gz')), layers = layersOf(id), scene = tileScene(added, id, structuredClone(layers)), inside = new Set(scene.structures.buildings.map(item => item.sourceId));
  const hand = standing.has(id) ? handMade(added, id, layers) : null;
  // 검사가 고친 설정(F/verify/<조각>.fixed.json.gz)이 자동 설정보다 먼저다.
  const fixedFile = join(F, 'verify', id + '.fixed.json.gz'), fixed = existsSync(fixedFile) ? read(fixedFile).buildings : {};
  for (const [key, value] of Object.entries(fixed)) if (shaped.buildings[key]) { shaped.buildings[key] = value; corrected++; }
  for (const { name, text, building } of models) {
    if (!inside.has(building) || hand?.own.has(building) || hand?.hanok.has(building)) continue;
    const hash = sha(text);
    write(join(out, 'models', hash + '.json.gz'), gzipSync(text, { level: 9 }));
    shaped.buildings[building] = { ...(shaped.buildings[building] ?? { v: 1 }), model: { id: 'parts:' + hash } };
    placed.push({ name, building, tile: id });
  }
  if (hand) for (const key of Object.keys(shaped.buildings)) shaped.buildings[key] = keepStanding(key, shaped.buildings[key], hand);
  // 조각이 그리는 건물(이웃에서 걸친 것까지)의 설정만 싣는다.
  const drawn = new Set([...inside, ...(scene.edge?.buildings ?? []).map(item => item.sourceId)]);
  if (hand) for (const key of Object.keys(shaped.buildings)) if (!drawn.has(key)) delete shaped.buildings[key];
  const bare = [...inside].filter(key => !shaped.buildings[key]);
  ledger[id] = { 건물: inside.size, 설정: inside.size - bare.length, 설정없음: bare, 손모형: hand ? [...hand.own].filter(key => inside.has(key)).length : 0, 측량교정: hand ? [...hand.fixed].filter(key => inside.has(key)).length : 0, 한옥: hand ? [...hand.hanok].filter(key => inside.has(key)).length : 0 };
  const body = JSON.stringify({ v: 1, tile: id, inputs: {}, buildings: shaped.buildings }), hash = sha(body);
  for (const old of readdirSync(join(out, 'tiles'))) if (old.startsWith(id + '-') && old !== `${id}-${hash}.json.gz`) rmSync(join(out, 'tiles', old));
  write(join(out, 'tiles', `${id}-${hash}.json.gz`), gzipSync(body, { level: 9 }));
  current.tiles[id] = tiles[id] = hash;
  for (const key of inside) if (shaped.buildings[key]) settings.push(key);
}
delete current.finishes;
const was = existsSync(currentFile) ? read(currentFile) : null, before = JSON.stringify(was?.tiles ?? '');
if (before !== JSON.stringify(current.tiles)) { current.revision = (current.revision ?? 0) + 1; write(currentFile, JSON.stringify(current)); }
// 어느 조각도 쓰지 않는 모형 파일은 지운다.
const used = new Set(Object.entries(current.tiles).flatMap(([id, hash]) => Object.values(read(join(out, 'tiles', `${id}-${hash}.json.gz`)).buildings).map(each => each.model?.id?.replace('parts:', '')).filter(Boolean)));
for (const name of readdirSync(join(out, 'models'))) if (!used.has(name.split('.')[0])) rmSync(join(out, 'models', name));
// 3. 손으로 확인해 고친 건물을 다시 건다.
if (!args.site) {
  applyCorrections(site);
  const after = read(currentFile);
  // 고친 건물을 다시 건 결과가 앞서 실린 것과 같으면 판 번호를 올리지 않는다.
  if (was && JSON.stringify(after.tiles) === before && after.revision !== was.revision) write(currentFile, JSON.stringify({ ...after, revision: after.revision = was.revision }));
  current.revision = after.revision;
  for (const id of ids) tiles[id] = after.tiles[id];
}
const missing = models.map(({ name, building }) => ({ name, building })).filter(each => !placed.some(done => done.name === each.name));
mkdirSync(join(F, 'run/published'), { recursive: true });
write(join(F, 'run/published', args.zone + '.json'), JSON.stringify({ v: 1, zone: args.zone, revision: current.revision, tiles, settings: [...new Set(settings)], models: placed, modelsWithoutBuilding: missing, changedTiles: changed, ledger }));
console.log(JSON.stringify({ 조각: ids.length, 바뀐조각파일: changed.length, 설정: new Set(settings).size, 설정없음: Object.values(ledger).reduce((sum, each) => sum + each.설정없음.length, 0), 검사가고친것: corrected, 모형: placed.map(each => each.name), 자리없는모형: missing }));

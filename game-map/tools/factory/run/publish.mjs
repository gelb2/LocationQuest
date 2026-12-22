// 정본: [서울 건물 자동 제작기](../README.md)
// 지도 밖에서 원본과 완성된 설정을 대조한다. 모든 조각의 검사가 끝나야 공개 목록을 교체한다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { checkSettings } from '../../../../src/shared/buildings/contract.mjs';
import { assertAccepted, failures } from '../verify/accept.mjs';
import { canonical, hash12, readJson as read, readIfExists } from '../verify/io.mjs';
import { zoneTileIds } from '../zone-tiles.mjs';
import { handMade, keepStanding } from './standing.mjs';
import { correctSettings } from './corrections.mjs';
import { checkModels } from '../looks/proof.mjs';
import { readApproved } from '../looks/audit.mjs';
import { factoryDir, landmarkModels } from './landmark-models.mjs';
import { checkedLayer, digest, mergePublication, selectedTiles, transaction } from './publication.mjs';

const argv = process.argv.slice(2);
function option(key) {
  const i = argv.indexOf(key);
  if (i < 0) return argv.find(t => t.startsWith(key + '='))?.slice(key.length + 1);
  if (!argv[i + 1] || argv[i + 1].startsWith('--') || argv.lastIndexOf(key) !== i) throw Error('잘못된 옵션 ' + key);
  return argv[i + 1];
}
const zone = option('--zone');
if (!/^[a-z0-9-]+$/u.test(zone ?? '')) throw Error('--zone <구역>이 필요합니다.');
const here = dirname(fileURLToPath(import.meta.url)), game = resolve(here, '../../..');
const F = resolve(factoryDir()), cache = resolve(F, '../..'), run = join(F, 'run'), site = resolve(option('--site') ?? join(game, 'public/cities/seoul'));
const from = join(run, 'tiles', zone, 'public/tiles'), out = join(site, 'buildings');
const listFile = join(site, 'tiles/index.json'), currentFile = join(out, 'current.json'), record = join(run, 'published', zone + '.json');
const tx = transaction(run, [listFile, currentFile, record]);
const list = JSON.parse(tx.original(listFile)), current = JSON.parse(tx.original(currentFile) ?? 'null') ?? { v: 1, city: 'seoul', revision: 0, tiles: {} };
const previous = JSON.parse(tx.original(record) ?? 'null'), added = read(join(from, 'index.json'));
const ids = selectedTiles(option('--tiles'), zoneTileIds(zone, join(cache, 'seoul/places')), added.tiles);
const facts = process.env.FACTORY_FACTS_DIR ?? join(F, 'facts'), env = { ...process.env, LQ_FACTORY_CACHE: cache,
  FACTORY_CACHE: cache, FACTORY_FACTS_DIR: facts, LQ_TILES_DIRS: from, LQ_REPO_ROOT: resolve(cache, '../..'), FACTORY_DIR: F };
process.env.LQ_LOOKS_TILES = from;
process.env.LQ_LOOKS_SELECTION = ids.join(',');
const gate = landmarkModels(zone);
if (gate.missing.length) throw Error('전용 모형이 없는 명소 ' + gate.missing.length + '곳. ' + gate.missing.slice(0, 5).map(m => m.name).join(', '));
const reviewed = readApproved(zone);
checkModels(reviewed, gate.models.filter(m => m.by === 'class').map(m => JSON.parse(m.text)));
const invoke = (program, args, options = {}) => execFileSync(program, args, { cwd: here, env, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8', ...options });
const python = process.env.LQ_PYTHON ?? process.env.LQ_FACTORY_PY ?? 'python3';
invoke(python, ['../sources/sources.py', 'scan']);
invoke(process.execPath, ['tile_check.mjs', from, ids.join(',')]);
const proof = JSON.parse(invoke(python, ['../sources/publish_inputs.py', ids.join(',')]));
const sourceHash = digest(canonical(proof.sources));
const oldHashes = { ...current.tiles }, changed = [], placed = [], ledger = {}, tiles = {}, settings = {};
const numbers = new Set(), active = new Map();
let corrected = 0;

function unpacked(path, hash) {
  const raw = gunzipSync(readFileSync(path));
  if (hash && hash12(raw) !== hash) throw Error('해시 불일치 ' + path);
  return raw;
}

function retained(id, hash) {
  if (!/^[a-f0-9]{12}$/u.test(hash)) throw Error('설정 이름 불일치 ' + id);
  const item = JSON.parse(unpacked(join(out, 'tiles', id + '-' + hash + '.json.gz'), hash));
  assert.equal(item.tile, id);
  const { value } = checkedLayer(join(site, 'tiles'), id, 'structures', list.tiles[id].layers.structures);
  const own = new Map();
  for (const { sourceId: key } of value.data.buildings) {
    if (!Object.hasOwn(item.buildings, key)) throw Error('보존할 설정 누락 ' + key);
    own.set(key, hash12(canonical(item.buildings[key])));
  }
  return own;
}

function verifyInputs(id, inside) {
  const entry = proof.tiles[id], reportBytes = unpacked(join(F, 'verify', id + '.json.gz')), report = JSON.parse(reportBytes);
  const shapeBytes = unpacked(join(F, 'shape', id + '.json.gz')), shape = JSON.parse(shapeBytes);
  assertAccepted(id, report, inside);
  assert.equal(shape.tile, id);
  assert.equal(shape.inputs['facts/' + id], entry.facts.slice(0, 12));
  assert.equal(report.inputs['facts/' + id], entry.facts.slice(0, 12));
  assert.equal(report.inputs['shape/' + id], hash12(shapeBytes));
  assert.deepEqual(report.inputs.layers, added.tiles[id].layers);
  if (shape.inputs['roofs/' + id]) assert.equal(shape.inputs['roofs/' + id], entry.roofs.slice(0, 12));
  const fixed = readIfExists(join(F, 'verify', id + '.fixed.json.gz'));
  if (fixed) {
    assert.equal(fixed.tile, id);
    assert.equal(fixed.inputs['verify/' + id], hash12(reportBytes));
  }
  for (const [key, row] of Object.entries(report.buildings)) {
    const value = fixed?.buildings[key];
    if (!value && !row.correction) continue;
    assert.ok(value && shape.buildings[key] && hash12(canonical(value)) === row.correction, '검사 교정 불일치 ' + key);
    shape.buildings[key] = value;
    corrected++;
  }
  return { buildings: shape.buildings, inputs: { ...entry, sources: sourceHash, shape: digest(shapeBytes),
    verify: digest(reportBytes), structures: added.tiles[id].layers.structures[0] } };
}

function prepare(id, sandbox) {
  const layers = {}, candidate = added.tiles[id], prior = list.tiles[id];
  const modified = canonical(prior) !== canonical(candidate);
  if (modified) changed.push(id);
  for (const layer of tileLayers) {
    const { value, files } = checkedLayer(from, id, layer, candidate.layers[layer]);
    layers[layer] = value;
    for (const [file, bytes] of files) {
      if (modified) tx.stage(join(site, 'tiles', id, file), bytes);
      else assert.ok(existsSync(join(site, 'tiles', id, file)), '공개 층 누락 ' + file);
      write(join(sandbox, 'tiles', id, file), bytes);
    }
    if (!modified) checkedLayer(join(site, 'tiles'), id, layer, prior.layers[layer]);
  }
  const scene = tileScene(added, id, structuredClone(layers)), inside = new Set(scene.structures.buildings.map(item => item.sourceId));
  const { buildings, inputs } = verifyInputs(id, inside);
  const hand = handMade(added, id, layers);
  for (const { name, text, building } of gate.models) {
    if (!inside.has(building) || hand.own.has(building) || hand.hanok.has(building)) continue;
    assert.ok(!numbers.has(building) && buildings[building], '명소 건물 중복 또는 설정 누락 ' + building);
    numbers.add(building);
    const hash = hash12(text);
    tx.stage(join(out, 'models', hash + '.json.gz'), gzipSync(text, { level: 9 }));
    write(join(sandbox, 'models', hash + '.json'), text);
    buildings[building] = { ...buildings[building], model: { id: 'parts:' + hash } };
    placed.push({ name, building, tile: id });
  }
  const drawn = new Set([...inside, ...(scene.edge?.buildings ?? []).map(item => item.sourceId)]);
  for (const key of Object.keys(buildings)) {
    if (!drawn.has(key)) delete buildings[key];
    else buildings[key] = keepStanding(key, buildings[key], hand);
  }
  correctSettings(id, buildings);
  for (const key of inside) {
    const value = buildings[key];
    if (!value || (!value.keep && !checkSettings(value).ok) || (value.keep && !hand.own.has(key) && !hand.hanok.has(key)))
      throw Error('최종 설정 누락 또는 형식 오류 ' + key);
    if (Object.hasOwn(settings, key)) throw Error('건물 소속 중복 ' + key);
    settings[key] = hash12(canonical(value));
  }
  const count = keys => [...keys].filter(key => inside.has(key)).length;
  ledger[id] = { 건물: inside.size, 설정: inside.size, 설정없음: [], 손모형: count(hand.own), 측량교정: count(hand.fixed), 한옥: count(hand.hanok), inputs };
  const body = canonical({ v: 1, tile: id, inputs, buildings }), hash = hash12(body), bytes = gzipSync(body, { level: 9 });
  write(join(sandbox, 'buildings/tiles', id + '-' + hash + '.json.gz'), bytes);
  write(join(sandbox, 'shape', id + '.json.gz'), bytes);
  tx.stage(join(out, 'tiles', id + '-' + hash + '.json.gz'), bytes);
  current.tiles[id] = tiles[id] = hash;
  list.tiles[id] = candidate;
  active.set(id, inside);
}

function write(file, bytes) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

const sandbox = mkdtempSync(join(tmpdir(), 'lq-publication-'));
try {
  for (const id of ids) prepare(id, sandbox);
  if (changed.length) {
    list.revision = digest(JSON.stringify(list.tiles));
    tx.stage(listFile, JSON.stringify(list));
  }
  if (ids.some(id => oldHashes[id] !== tiles[id])) {
    current.revision = (current.revision ?? 0) + 1;
    tx.stage(currentFile, JSON.stringify(current));
  }
  write(join(sandbox, 'tiles/index.json'), JSON.stringify(list));
  write(join(sandbox, 'buildings/current.json'), JSON.stringify(current));
  invoke(process.execPath, ['stand_check.mjs', sandbox, ids.join(',')]);
  const verified = join(sandbox, 'verify');
  invoke(process.execPath, ['../verify/cli.mjs', '--tiles', ids.join(','), '--out', verified, '--jobs', '2', '--force'],
    { env: { ...env, LQ_TILES_DIRS: join(sandbox, 'tiles'), FACTORY_SHAPE_OUT: join(sandbox, 'shape'), FACTORY_MODELS_DIR: join(sandbox, 'models') } });
  const result = read(join(verified, 'summary-tiles.json'));
  assert.deepEqual(failures(result, ids), []);
  assert.equal(result.fixed, 0, '최종 검증에서 추가 교정이 필요하다');
  for (const id of ids) {
    const raw = unpacked(join(verified, id + '.json.gz'), result.hashes[id]);
    const checked = JSON.parse(raw);
    assertAccepted(id, checked, active.get(id));
    assert.equal(checked.inputs['shape/' + id], tiles[id]);
    assert.equal(checked.inputs['facts/' + id], proof.tiles[id].facts.slice(0, 12));
    ledger[id].final = digest(raw);
    tx.stage(join(run, 'published-checks', ledger[id].final + '.json.gz'), gzipSync(raw));
  }
  const published = mergePublication(previous, { zone, revision: current.revision, tiles, settings, models: placed,
    modelsWithoutBuilding: [], changedTiles: changed, ledger }, current.tiles, retained);
  tx.stage(join(run, 'published-checks', sourceHash + '.json.gz'), gzipSync(canonical(proof.sources)));
  tx.stage(record, JSON.stringify(published));
  tx.commit();
  console.log(JSON.stringify({ 조각: ids.length, 바뀐조각파일: changed.length, 설정: Object.keys(settings).length, 설정없음: 0,
    검사가고친것: corrected, 모형: placed.length, 전체조각: Object.keys(published.tiles).length }));
} finally { rmSync(sandbox, { force: true, recursive: true }); }

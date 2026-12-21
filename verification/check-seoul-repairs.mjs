// 정본: [서울 조각 검사](../design/TERRAIN-DATA-CANON.md#서울-조각-검사)
// node verification/check-seoul-repairs.mjs <기록 폴더> [--raw]
// 현재 지도, 원본 대조표, 게임이 읽은 값이 가리키는 건물을 대조한다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { canonical } from '../game-map/tools/factory/verify/io.mjs';
import { tileScene, tileLayers } from '../game-map/src/mapped/load-tiles.js';
import { applyBuildingSettings } from '../game-map/src/mapped/building-settings.js';
import { restoreCoordinates } from '../game-map/src/mapped/coordinate-stream.js';

const [dir, ...args] = process.argv.slice(2);
assert.ok(dir, '검사할 기록 폴더를 지정한다');
const site = 'game-map/public/cities/seoul', cache = process.env.FACTORY_CACHE ?? 'game-map/.terrain-cache';
const sha = content => createHash('sha256').update(content).digest('hex');
const load = file => JSON.parse(readFileSync(file));
const index = load(join(site, 'tiles/index.json')), current = load(join(site, 'buildings/current.json'));
const receipt = load(join(dir, 'seoul-source-32.json')), scope = load(join(dir, 'seoul-scope-32.json'));
const rejected = load(join(dir, 'seoul-rejected-5.json'));
const { rows } = load(join(dir, 'seoul-game-32.json'));
const registry = load('game-map/tools/factory/sources/registry.json');
const approved = Object.assign({}, ...registry.groups.map(group => group.sha256));
const entries = Object.entries(receipt.sources);
assert.ok(entries.length && new Set(entries.map(([name]) => basename(name))).size === entries.length);
for (const [name, hash] of entries) {
  assert.equal(approved[name], hash, name);
  if (args.includes('--raw')) assert.equal(sha(readFileSync(join(cache, name))), hash, name);
}
assert.equal(sha(canonical(scope)), receipt.scope);
const stages = Object.fromEntries(Object.entries(receipt.tiles).map(([tile, r]) => [tile, {
  facts: r.facts, prior: r.prior, previous: r.previous, structures: r.structures, buildings: r.buildings,
}]));
assert.equal(sha(canonical({ v: 1, sources: receipt.sources, tiles: stages })), receipt.source);
assert.deepEqual(Object.keys(scope).sort(), Object.keys(stages).sort());
const proofs = new Map(rows.map(row => [row.id, row]));
assert.equal(proofs.size, rows.length);
function content(file, hash) {
  const raw = file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file);
  assert.ok(/^(?:[a-f0-9]{12}|[a-f0-9]{64})$/u.test(hash) && sha(raw).startsWith(hash), file);
  return raw;
}
let hits = 0;
for (const [id, record] of Object.entries(receipt.tiles)) {
  const layers = index.tiles[id].layers;
  assert.equal(layers.structures[0], record.structures);
  assert.equal(current.tiles[id], record.settings);
  const settings = JSON.parse(content(join(site, 'buildings/tiles', id + '-' + record.settings + '.json.gz'), record.settings));
  assert.equal(settings.tile, id);
  for (const key of ['facts', 'shape', 'verify', 'structures']) assert.equal(settings.inputs[key], record[key]);
  assert.equal(settings.inputs.source, receipt.source);
  const docs = {};
  for (const name of tileLayers) {
    const [hash, bytes, packed] = layers[name];
    const prefix = join(site, 'tiles', id, name + '-');
    let raw;
    try { raw = content(prefix + hash.slice(0, 12) + '.json.gz', hash); }
    catch (error) { if (error.code !== 'ENOENT') throw error; raw = content(prefix + hash.slice(0, 12) + '.json', hash); }
    assert.equal(raw.length, bytes);
    if (packed) {
      const stream = content(prefix + packed + '.bin.gz', packed);
      assert.deepEqual(Buffer.from(restoreCoordinates(stream, bytes)), raw);
    }
    docs[name] = JSON.parse(raw);
  }
  const scene = tileScene(index, id, docs);
  applyBuildingSettings(scene, settings.buildings);
  assert.deepEqual(Object.keys(record.buildings).sort(), Object.keys(scope[id]).sort());
  for (const [key, evidence] of Object.entries(record.buildings)) {
    const match = proofs.get(key);
    assert.equal(match.tile, id);
    assert.equal(match.mode, scope[id][key]);
    assert.equal(evidence.mode, match.mode);
    assert.equal(match.before === null, evidence.mode === 'restore');
    assert.ok(!rejected[id]?.[key]);
    assert.equal(match.images.length, 2);
    assert.notEqual(...match.images);
    const drawn = scene.structures.buildings.filter(item => item.sourceId === key);
    assert.ok(drawn.length, key);
    for (const item of drawn) {
      assert.equal(item.heightM, Number(evidence.heightSource[1].toFixed(2)), key);
      assert.equal(item.floors, evidence.floorsSource[1], key);
      if (evidence.heightSource[0] !== 'v') assert.equal(item.heightQuality, 'display_estimate');
      assert.deepEqual({ id: item.id, height: item.heightM, floors: item.floors, facade: item.settings.facade.preset, outline: item.ring.length }, match.after);
    }
    hits++;
  }
}
assert.equal(hits, rows.length);
console.log(JSON.stringify({ tiles: Object.keys(stages).length, buildings: hits, sources: entries.length, raw: args.includes('--raw') }));

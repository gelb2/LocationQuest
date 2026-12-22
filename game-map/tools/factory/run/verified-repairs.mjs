// 지정한 건물만 들어 있는 시험 결과를 실제 게임과 같은 파일로 묶는다. 원본과 현재 지도는 바꾸지 않는다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { parseArgs } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { applyBuildingSettings } from '../../../src/mapped/building-settings.js';
import { restoreCoordinates } from '../../../src/mapped/coordinate-stream.js';
import { tileLayers, tileScene } from '../../../src/mapped/load-tiles.js';
import { checkSettings } from '../../../../src/shared/buildings/contract.mjs';
import { assertAccepted, failures } from '../verify/accept.mjs';
import { canonical } from '../verify/io.mjs';
import { handMade } from './standing.mjs';
import { checkedLayer } from './publication.mjs';

const { values } = parseArgs({ options: Object.fromEntries(['site', 'stage', 'scope', 'target'].map(name => [name, { type: 'string' }])) });
const site = resolve(values.site), stage = resolve(values.stage), dest = resolve(values.target);
assert.ok(!existsSync(dest) && !dest.startsWith(site + '/'), '기존 지도와 분리된 새 폴더가 필요하다');
const sha = data => createHash('sha256').update(data).digest('hex');
const read = file => JSON.parse(readFileSync(file));
function content(file, hash) {
  const data = file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file);
  assert.ok([12, 64].includes(hash?.length) && sha(data).startsWith(hash), '파일 해시 불일치 ' + file);
  return data;
}
function layerPath(root, tile, name, hash) {
  const plain = join(root, 'tiles', tile, name + '-' + hash.slice(0, 12) + '.json');
  return existsSync(plain) ? plain : plain + '.gz';
}
const original = read(join(site, 'tiles/index.json')), active = read(join(site, 'buildings/current.json'));
const scope = read(values.scope), ledger = read(join(stage, 'sources.json')), proposed = read(join(stage, 'tiles/index.json'));
const tiles = Object.keys(scope).sort(), keys = Object.values(scope).flatMap(records => Object.keys(records));
const receipt = { ...ledger, mode: 'selected', scope: sha(canonical(scope)) }, source = sha(canonical(ledger));
assert.ok(tiles.length && keys.length && new Set(keys).size === keys.length);
assert.deepEqual(Object.keys(ledger.tiles).sort(), tiles);
assert.deepEqual(Object.keys(proposed.tiles).sort(), tiles);
assert.deepEqual(proposed.grid, original.grid);
const registry = read(new URL('../sources/registry.json', import.meta.url));
const expected = Object.assign({}, ...registry.groups.map(group => group.sha256));
const cache = process.env.FACTORY_CACHE;
const sources = new Map(Object.entries(ledger.sources).map(([name, hash]) => [basename(name), hash.slice(0, 12)]));
assert.ok(sources.size && sources.size === Object.keys(ledger.sources).length, '원본 기록이 없거나 겹친다');
for (const [name, hash] of Object.entries(ledger.sources)) {
  assert.equal(expected[name], hash, '원본 등록부 불일치 ' + name);
  assert.equal(sha(readFileSync(join(cache, name))), hash, '원본 해시 불일치 ' + name);
}
const ready = read(join(stage, 'verify/summary-tiles.json'));
assert.equal(ready.partial, true);
assert.deepEqual(failures(ready, tiles, keys), []);
assert.deepEqual(ready.keys, [...keys].sort());
process.env.LQ_TILES_DIRS = [join(stage, 'tiles'), join(site, 'tiles')].join(':');
process.env.FACTORY_SHAPE_OUT = join(stage, 'shape');
const { verifyTile } = await import('../verify/tile.mjs');
const { factsFile } = await import('../verify/source.mjs');
const files = new Map();
const audit = mkdtempSync(join(tmpdir(), 'lq-source-recheck-'));
try {
  for (const tile of tiles) {
    const plan = scope[tile], ids = Object.keys(plan).sort(), item = ledger.tiles[tile], changed = proposed.tiles[tile];
    assert.deepEqual(Object.keys(item.buildings).sort(), ids);
    assert.equal(original.tiles[tile].layers.structures[0], item.previous);
    assert.deepEqual({ ...changed, layers: { ...changed.layers, structures: original.tiles[tile].layers.structures } }, original.tiles[tile]);
    const [hash, length, binary] = changed.layers.structures;
    assert.equal(hash, item.structures);
    const raw = content(layerPath(stage, tile, 'structures', hash), hash);
    assert.equal(raw.length, length);
    const name = 'tiles/' + tile + '/structures-';
    if (hash !== item.previous) files.set(name + hash.slice(0, 12) + '.json.gz', readFileSync(layerPath(stage, tile, 'structures', hash)));
    if (binary) {
      const path = name + binary + '.bin.gz';
      assert.deepEqual(Buffer.from(restoreCoordinates(content(join(stage, path), binary), length)), raw);
      if (binary !== original.tiles[tile].layers.structures[2]) files.set(path, readFileSync(join(stage, path)));
    }
    const report = JSON.parse(content(join(stage, 'verify', tile + '.json.gz'), ready.hashes[tile]));
    assertAccepted(tile, report, ids, { partial: true });
    const facts = JSON.parse(content(factsFile(tile), item.facts));
    const inputsByFile = new Map(Object.values(facts.inputs).flatMap(group => Object.entries(group)));
    assert.deepEqual(inputsByFile, sources, '대조표의 원본을 전부 확인하지 않았다 ' + tile);
    assert.ok(facts.inputs.vworld && facts.inputs['vworld-parcels'] && facts.inputs['register-title'] && facts.inputs['ngii-building']);
    const shapeHash = report.inputs['shape/' + tile];
    const shaped = JSON.parse(content(join(stage, 'shape', tile + '.json.gz'), shapeHash));
    assert.equal(report.inputs['facts/' + tile], item.facts.slice(0, 12));
    assert.equal(shaped.inputs['facts/' + tile], item.facts.slice(0, 12));
    assert.deepEqual(report.inputs.layers, changed.layers);
    const rerun = await verifyTile(tile, { out: audit, only: new Set(ids), force: true });
    assert.equal(rerun.hash, ready.hashes[tile], '검증 결과를 재현할 수 없다 ' + tile);
    const layers = Object.fromEntries(tileLayers.map(name =>
      [name, checkedLayer(join(stage, 'tiles'), tile, name, changed.layers[name]).value]));
    const prior = checkedLayer(join(site, 'tiles'), tile, 'structures', original.tiles[tile].layers.structures).value;
    const outside = file => ({ ...file, data: { ...file.data, buildings: file.data.buildings.filter(obj => !plan[obj.sourceId]) } });
    assert.deepEqual(outside(layers.structures), outside(prior), '범위 밖 건물이 바뀌었다 ' + tile);
    const hand = handMade(original, tile, layers);
    const old = active.tiles[tile];
    const defaults = JSON.parse(content(join(site, 'buildings/tiles', tile + '-' + old + '.json.gz'), old));
    const settings = defaults.buildings;
    const fixedFile = join(audit, tile + '.fixed.json.gz');
    const fixed = existsSync(fixedFile) ? JSON.parse(gunzipSync(readFileSync(fixedFile))).buildings : {};
    for (const key of ids) {
      const evidence = item.buildings[key], entry = facts.buildings[key];
      assert.equal(evidence.mode, plan[key]);
      assert.equal(plan[key] === 'restore', !Object.hasOwn(settings, key));
      assert.ok(!settings[key]?.keep && !settings[key]?.model && !settings[key]?.o &&
        ![hand.own, hand.fixed, hand.hanok].some(set => set.has(key)), '보존할 개별 작업이 있다 ' + key);
      assert.deepEqual(evidence.heightSource, [entry.height.from, entry.height.use]);
      assert.deepEqual(evidence.floorsSource, [entry.floors.from, entry.floors.use]);
      const features = layers.structures.data.buildings.filter(feature => feature.sourceId === key);
      assert.ok(features.length, '원본 조각에서 누락 ' + key);
      for (const feature of features) {
        assert.equal(feature.heightM, Number(entry.height.use.toFixed(2)), '조각 높이 ' + key);
        assert.equal(feature.floors, entry.floors.use, '조각 층수 ' + key);
        if (['F', 'R', 'x'].includes(entry.height.from)) assert.equal(feature.heightQuality, 'display_estimate');
      }
      const value = fixed[key] ?? shaped.buildings[key];
      assert.ok(checkSettings(value).ok && value.facade && !value.model, '설정 불일치 ' + key);
      if (plan[key] === 'restore') assert.equal(evidence.parcel?.reason, 'on_parcel');
      if (plan[key] === 'unlink') assert.equal(evidence.parcel?.reason, 'outside_parcel');
      settings[key] = value;
    }
    const scene = tileScene(original, tile, structuredClone(layers));
    applyBuildingSettings(scene, settings);
    for (const key of ids) {
      const drawn = scene.structures.buildings.filter(row => row.sourceId === key);
      assert.ok(drawn.length && drawn.every(row => row.settings?.facade), '설정이 적용되지 않았다 ' + key);
      const entry = facts.buildings[key];
      for (const row of drawn) {
        assert.equal(row.heightM, Number(entry.height.use.toFixed(2)), '높이 ' + key);
        assert.equal(row.floors, entry.floors.use, '층수 ' + key);
      }
    }
    const inputs = { ...defaults.inputs, source, facts: item.facts, shape: shapeHash, verify: rerun.hash, structures: hash };
    const payload = JSON.stringify({ ...defaults, inputs, buildings: settings });
    const key = sha(payload).slice(0, 12);
    files.set('buildings/tiles/' + tile + '-' + key + '.json.gz', gzipSync(payload, { level: 9 }));
    receipt.tiles[tile] = { ...item, previousSettings: old, settings: key, binary, shape: shapeHash, verify: rerun.hash };
    active.tiles[tile] = key;
    original.tiles[tile] = changed;
    if (active.meshes) delete active.meshes[tile];
  }
} finally { rmSync(audit, { recursive: true, force: true }); }
original.revision = sha(JSON.stringify(original.tiles));
active.revision++;
files.set('tiles/index.json', JSON.stringify(original));
files.set('buildings/current.json', JSON.stringify(active));
files.set('receipt.json', JSON.stringify({ ...receipt, source, revision: original.revision, settings: active.revision }, null, 2) + '\n');
mkdirSync(dest, { recursive: true });
for (const [file, data] of files) {
  mkdirSync(join(dest, file, '..'), { recursive: true });
  writeFileSync(join(dest, file), data, { flag: 'wx' });
}
console.log(JSON.stringify({ tiles, keys: keys.length, source, revision: original.revision, settings: active.revision }));

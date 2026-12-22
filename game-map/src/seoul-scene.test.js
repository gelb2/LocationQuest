// 정본: [서울 조각 검사](../../design/TERRAIN-DATA-CANON.md#서울-조각-검사)
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import test from 'node:test';
import { loadMappedScene } from './mapped/load-scene.js';
import { layerNames, validateScene } from './mapped/contract.js';

const base = new URL('../public/cities/seoul/data/', import.meta.url);
const fetcher = async url => new Response(await readFile(new URL(url)));

test('서울 모든 구역을 원본 해시와 대조하고 2D 과속방지턱을 실측 두 변으로 그린다', async () => {
  const regions = (await readdir(base, { withFileTypes: true })).filter(p => p.isDirectory());
  const zones = JSON.parse(await readFile(new URL('../geodata/cities/seoul/zone-tiles.json', import.meta.url)));
  const names = new Set(regions.map(p => p.name));
  for (const name of Object.keys(zones.zones ?? zones)) assert.ok(names.has(name), name);
  let checked = 0;
  for (const { name } of regions) {
    const scene = await loadMappedScene(new URL(name + '/', base).href, { fetcher });
    for (const hump of scene.street.humps) {
      assert.deepEqual(hump.ring.at(-1), hump.ring[0]);
      if (!hump.id.startsWith('street_objects/hump/hump_area/')) continue;
      const [a, b, c] = hump.ring;
      assert.ok(Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - hump.lengthM) < 1e-7);
      assert.ok(Math.abs(Math.hypot(c[0] - b[0], c[1] - b[1]) - hump.widthM) < 1e-7);
      for (const i of [0, 1]) assert.ok(Math.abs((a[i] + c[i]) / 2 - hump.center[i]) < 1e-7);
      checked++;
    }
  }
  assert.ok(checked > 0);
});

test('경계가 있는 방지턱은 유지하고 손상된 수치와 불완전한 폴리곤은 거부한다', async () => {
  const dir = new URL('dongjak/', base);
  const json = async file => JSON.parse(await readFile(new URL(file, dir)));
  const manifest = await json('manifest.json');
  const layers = Object.fromEntries(await Promise.all(layerNames.map(async key =>
    [key, (await json(manifest.layers[key].file)).data])));
  const row = layers.street.humps.find(h => !('ring' in h));
  const check = () => validateScene(manifest, layers);
  const original = structuredClone(row);
  check();
  assert.deepEqual(row, original);
  for (const bad of [{ axis: [0, 0] }, { widthM: 0 }, { lengthM: NaN }, { holes: [] }, { ring: null },
    { point: [0, 0] }, { id: 'other' }, { role: 'invalid' }]) {
    Object.assign(row, bad);
    assert.throws(check);
    for (const key of Object.keys(bad)) delete row[key];
    Object.assign(row, original);
  }
  row.ring = [[0, 0], [1, 0], [1, 2], [0, 0]];
  row.holes = [];
  assert.equal(check().street.humps.find(h => h.id === row.id), row);
});

// 정본: [들이받기와 무너짐](../../game-mode/README.md#들이받기와-무너짐)
// RUINS_BEFORE=1 node --test --test-concurrency=2 verification/battle-ruins/record.mjs
// 이어서 RUINS_BEFORE 없이 한 번 더 실행한다. 지형과 적을 제외하고 실제 건물의 벽과 바닥 파편을 한 채씩 비교한다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Frustum } from 'three';
import { battle, seedRandom } from '../cut-alloc/fixture.mjs';
import { tileFrame } from '../../game-map/src/mapped/tile-index.js';
import { applyBuildingSettings } from '../../game-map/src/mapped/building-settings.js';
import { windows } from '../../game-map/src/world-real/factory/exterior.js';
import { isPilotis } from '../../game-map/src/world-real/factory/pilotis.js';
import { unitLayer } from '../../game-map/src/shared/unit-layers.js';
import index from '../../game-map/public/cities/seoul/tiles/index.json' with { type: 'json' };
import manifest from '../../game-map/public/cities/seoul/buildings/current.json' with { type: 'json' };

const points = { 을지로: ['yongsan', 126.990997, 37.566344], 강남: ['gangnam', 127.0276, 37.4989], 홍대: ['mapo', 126.9235, 37.5556] };
const base = '72a056dd3cc330c71ab3d7d5f6da0c21ee8b49dc', before = process.env.RUINS_BEFORE === '1';
const out = process.env.RESULTS || '.local-data/ruins';
mkdirSync(out, { recursive: true });
const read = path => JSON.parse(gunzipSync(readFileSync('game-map/public/cities/seoul/' + path)));
function houses(place) {
  const open = place === '필로티', radius = open ? 700 : 260, all = [];
  const [region, lng, lat] = points[open ? '강남' : place], f = tileFrame(index, region), [x, z] = f.point(lng, lat);
  for (const { id } of f.around(x, z, radius)) {
    const [dx, dz] = f.middle(id), [hash, , key] = index.tiles[id].layers.structures;
    const { data } = read('tiles/' + id + '/structures-' + (key ?? hash.slice(0, 12)) + '.json.gz');
    if (manifest.tiles[id]) applyBuildingSettings({ structures: data }, read('buildings/tiles/' + id + '-' + manifest.tiles[id] + '.json.gz').buildings);
    const move = ([u, v]) => [u + dx - x, v + dz - z];
    for (const b of data.buildings) {
      const point = move(b.point);
      if (Math.hypot(...point) > radius || open && !isPilotis(b)) continue;
      all.push({ ...b, tileId: id, point, ring: b.ring.map(move), holes: b.holes.map(h => h.map(move)), baseY: 0, pilotis: isPilotis(b) });
    }
  }
  return all.sort((a, b) => Math.hypot(...a.point) - Math.hypot(...b.point) || a.id.localeCompare(b.id)).slice(0, open ? 8 : 128);
}

const scene = 'data:text/javascript,' + encodeURIComponent('export const camera = {}, batches = globalThis.drawRuins;');
registerHooks({
  resolve(id, context, next) {
    if (id === './scene.js' && context.parentURL?.includes('/src/battle/')) return { url: scene, shortCircuit: true };
    return next(id, context);
  },
  load(url, context, next) {
    const file = url.match(/(game-map\/src\/battle\/(?:ruins|ruin-paint|ruin-rubble|ruin-lay|batch|cut)\.js)$/)?.[1];
    if (!before || !file) return next(url, context);
    return { source: execFileSync('git', ['show', base + ':' + file]), format: 'module', shortCircuit: true };
  },
});
const { makeBatches } = await import('../../game-map/src/battle/batch.js');
const drawn = [], batches = globalThis.drawRuins = makeBatches({ draw(m) { drawn.push(m); } });
seedRandom();
const site = await battle({ inDrawReach: () => true }, 12 + windows.length), { field } = site;
site.mats.facades.fill(site.mats.facades[12], 12);
const front = drawn.find(mesh => !mesh.isInstancedMesh && mesh.layers.isEnabled(unitLayer));
assert.equal(Boolean(front), !before);
batches.finishPreparation();
batches.rewrite();
// 카메라의 여섯 면을 모두 건물 아래로 옮겨 가까운 벽의 모든 삼각형을 읽는다.
const area = new Frustum();
for (const plane of area.planes) plane.setComponents(0, 1, 0, 50);
const digest = () => createHash('sha256');
const fall = b => { b.hp = 0; b.fellAt = -10; b.state = 'ruined'; b.rubbleMesh = field.rubble(b); };

function sample(b) {
  fall(b);
  batches.sync();
  const data = b.rubbleMesh.userData, attributes = digest(), shapes = digest();
  let walls = 0;
  function part(geometry, i) {
    walls++;
    for (const key of ['position', 'normal', 'uv', 'rim', 'skin', 'tint', 'trim', 'coverOwner']) {
      const a = geometry.attributes[key], start = i * a.itemSize;
      const value = a.array.subarray(start, start + a.itemSize);
      if (key === 'position') shapes.update(front ? new Float32Array([value[0] - b.x, value[1] - b.baseY, value[2] - b.z]) : value);
      else attributes.update(value);
    }
  }
  if (front) {
    if (front.visible && front.intersectsFrustum(area)) {
      const g = front.geometry;
      for (const i of g.index.array.subarray(0, g.drawRange.count)) part(g, i);
    }
  } else for (const { geometry } of data.cuts) {
    for (let i = 0; i < geometry.drawRange.count; i++) part(geometry, i);
  }
  const floor = digest().update(JSON.stringify(data.points));
  for (const slot of data.scraps) floor.update(slot.matrix).update(slot.set.material.name);
  const result = { id: b.item.tileId + '|' + b.id, points: shapes.digest('hex'), walls, attributes: attributes.digest('hex'),
    ground: data.scraps.length, transforms: floor.digest('hex'), pilotis: b.item.pilotis };
  assert.equal(walls === 0, b.item.pilotis, b.id);
  field.restoreBuildings();
  batches.sync();
  return result;
}

const lines = [['동네', '건물', '필로티', '가까운 벽 삼각형', '바닥 파편', '함께 그린 외벽 재질', '사용한 벽 칸', '변경 전 SHA-256', '변경 후 SHA-256']];
for (const place of [...Object.keys(points), '필로티']) test(place + ' 지도 원본', () => {
  const { houses: row } = site.open(place, houses(place));
  assert.equal(row.length, place === '필로티' ? 8 : 128);
  const results = row.map(sample), path = join(out, '건물-' + place);
  const data = JSON.stringify(results);
  writeFileSync(path + (before ? '-a' : '-b') + '.json', data);
  if (before) return;
  const reference = readFileSync(path + '-a.json', 'utf8');
  assert.deepEqual(results, JSON.parse(reference));
  for (const b of row) fall(b);
  batches.sync();
  const vertices = results.reduce((s, r) => s + r.walls, 0), ground = results.reduce((s, r) => s + r.ground, 0);
  assert.equal(front.intersectsFrustum(area), vertices > 0);
  assert.equal(front.geometry.drawRange.count, vertices);
  assert.equal(field.groundParts.counts().active, ground);
  const wall = field.groundParts.wallCounts();
  assert.equal(wall.overflow, 0);
  lines.push([place, row.length, results.filter(r => r.pilotis).length, vertices / 3, ground, front.geometry.groups.length, wall.active,
    digest().update(reference).digest('hex'), digest().update(data).digest('hex')]);
  field.restoreBuildings();
  batches.sync();
});
test.after(() => {
  if (!before && lines.length === 5) writeFileSync(join(out, 'geometry.tsv'), lines.map(row => row.join('\t')).join('\n') + '\n');
});

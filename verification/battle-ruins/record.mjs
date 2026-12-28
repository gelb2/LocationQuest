// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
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
import { Frustum, MeshStandardMaterial } from 'three';
import { distance } from './distance.mjs';
import { battle, seedRandom } from '../cut-alloc/fixture.mjs';
import { tileFrame } from '../../game-map/src/mapped/tile-index.js';
import { applyBuildingSettings } from '../../game-map/src/mapped/building-settings.js';
import { windows } from '../../game-map/src/world-real/factory/exterior.js';
import { isPilotis } from '../../game-map/src/world-real/factory/pilotis.js';
import { unitLayer } from '../../game-map/src/shared/unit-layers.js';
import index from '../../game-map/public/cities/seoul/tiles/index.json' with { type: 'json' };
import manifest from '../../game-map/public/cities/seoul/buildings/current.json' with { type: 'json' };

const points = { 을지로: ['yongsan', 126.990997, 37.566344], 강남: ['gangnam', 127.0276, 37.4989], 홍대: ['mapo', 126.9235, 37.5556] };
const base = '56dafc852c149a4a56db1aaa3cae40f812617a86', before = process.env.RUINS_BEFORE === '1';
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
// world-real/materials.js와 같이 12종과 공통 마감 한 종류를 준비 단계부터 쓴다.
const styles = new Map();
function style(key) {
  if (!styles.has(key)) styles.set(key, Object.assign(new MeshStandardMaterial(), { name: key }));
  return styles.get(key);
}
const facades = Array.from({ length: 12 + windows.length }, (_, i) => style('facade' + Math.min(12, i)));
const mats = new Proxy({ facades }, { get: (src, key) => src[key] ?? (typeof key === 'string' ? style(key) : undefined) });
const site = await battle({ mats, inDrawReach: () => true }, 13), { field } = site;
const front = drawn.find(mesh => !mesh.isInstancedMesh && mesh.layers.isEnabled(unitLayer));
assert.equal(Boolean(front), !before);
batches.finishPreparation();
batches.rewrite();
// 카메라의 여섯 면을 모두 건물 아래로 옮겨 가까운 벽의 모든 삼각형을 읽는다.
const area = new Frustum();
for (const plane of area.planes) plane.setComponents(0, 1, 0, 50);
const digest = () => createHash('sha256');
const fall = b => { b.hp = 0; b.fellAt = -10; b.state = 'ruined'; b.rubbleMesh = field.rubble(b); };

// 표시용 원본 배열만 센다. 그림자·인스턴스가 공유하는 행렬과 여러 뷰가 읽는 배열은 하나로 센다.
let local;
function buffers(row) {
  const seen = new Map(), bytes = { shape: 0, index: 0, matrix: 0, radii: 0, local: 0 };
  const add = (key, array) => {
    if (!array || seen.has(array.buffer)) return;
    seen.set(array.buffer, key);
    bytes[key] += array.buffer.byteLength;
  };
  for (const mesh of drawn) {
    for (const attr of Object.values(mesh.geometry.attributes)) add('shape', attr.array);
    add(mesh.isInstancedMesh ? 'shape' : 'index', mesh.geometry.index?.array);
    add('matrix', mesh.instanceMatrix?.array);
    add('radii', mesh.radii);
  }
  // 첫 벽을 통해 읽은 궤도 판정 배열은 벽이 없는 곳으로 가도 같은 풀에 남는다.
  if (local) add('local', { buffer: local });
  if (front) for (const b of row) {
    for (const cut of b.rubbleMesh.userData.cuts) add('local', cut.geometry.attributes.position.array);
  }
  return { seen, bytes };
}
const initial = buffers([]), capacity = [];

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
    for (let i = 0; i < geometry.drawRange.count; i++) part(geometry, geometry.drawRange.start + i);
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
  const reference = readFileSync(path + '-a.json', 'utf8');
  if (!before) assert.deepEqual(results, JSON.parse(reference));
  const evicted = field.cutEvictions().rubble;
  for (const b of row) fall(b);
  batches.sync();
  const vertices = results.reduce((s, r) => s + r.walls, 0), ground = results.reduce((s, r) => s + r.ground, 0);
  const remaining = row.filter(b => b.rubbleMesh.userData.cuts.length).length;
  const { seen, bytes } = buffers(row);
  for (const [buffer, key] of seen) {
    if (key === 'local') { local ??= buffer; assert.equal(buffer, local); }
    else assert.equal(initial.seen.get(buffer), key);
  }
  const lost = field.cutEvictions().rubble - evicted;
  capacity.push([place, before ? 'a' : 'b', row.length, remaining, lost, ground, ...Object.values(bytes), Object.values(bytes).reduce((a, b) => a + b, 0)]);
  if (before) { field.restoreBuildings(); batches.sync(); return; }
  assert.equal(remaining, results.filter(r => r.walls > 0).length);
  assert.equal(lost, 0);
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
const levels = [['동네', '건물', '창 칸', '가까이 삼각형', '멀리 삼각형', '아랫선 최대 오차 mm', '모서리 최대 오차 mm', '창 UV 최대 오차']];
if (!before) for (const [place, [region, lng, lat]] of Object.entries(points)) test(place + ' 먼 벽', () => {
  // 한 채씩 대조할 때 옮겼던 좌표를 실제 장면의 원점에 맞춰 부동 소수점 오차도 포함한다.
  const [x, z] = tileFrame(index, region).point(lng, lat), shift = ([u, v]) => [u + x, v + z];
  const source = houses(place).map(b => ({ ...b, point: shift(b.point), ring: b.ring.map(shift), holes: b.holes.map(h => h.map(shift)) }));
  const { houses: row } = site.open(place + '-시야', source);
  assert.equal(row.length, 128);
  for (const b of row) fall(b);
  batches.sync();
  levels.push([place, row.length, ...distance(front, area)]);
  field.restoreBuildings();
  batches.sync();
});

test.after(() => {
  if (levels.length === 4) writeFileSync(join(out, 'distance.tsv'), levels.map(row => row.join('\t')).join('\n') + '\n');
  const file = join(out, '건물-자리-a.json');
  if (before) writeFileSync(file, JSON.stringify(capacity));
  else if (lines.length === 5) {
    const both = JSON.parse(readFileSync(file)).flatMap((r, i) => [r, capacity[i]]);
    const header = ['동네', '판', '건물', '벽을 가진 집', '회수된 벽', '바닥 파편', '기하 속성 B', '벽 색인 B', '표시 행렬 B', '반지름 B', '궤도 좌표 B', '합계 B'];
    writeFileSync(join(out, 'capacity.tsv'), [header, ...both].map(row => row.join('\t')).join('\n') + '\n');
    writeFileSync(join(out, 'geometry.tsv'), lines.map(row => row.join('\t')).join('\n') + '\n');
  }
});

// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 절단 시험과 같은 전투를 열되, 장면은 실제 묶음을 사용한다. 카메라가 GPU에 보낼 범위를 확인한다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { BoxGeometry, Frustum, Matrix4, MeshStandardMaterial, Object3D, OrthographicCamera, PerspectiveCamera } from 'three';
import { battle, seedRandom } from '../../verification/cut-alloc/fixture.mjs';
import { makeBatches } from './battle/batch.js';
import { unitLayer } from './shared/unit-layers.js';
import { drawRules } from './shared/draw-rules.js';
import { skinOf } from './world-real/factory/exterior.js';
import { openStages } from './world-real/stage-pick.js';

const recorded = [], batches = makeBatches({ draw(mesh) { recorded.push(mesh); } });
globalThis.drawRuins = batches;
const scene = 'data:text/javascript,' + encodeURIComponent('export const camera = {}, batches = globalThis.drawRuins;');
registerHooks({ resolve(id, context, next) {
  if (id === './scene.js' && context.parentURL?.includes('/src/battle/')) return { url: scene, shortCircuit: true };
  return next(id, context);
} });
seedRandom();
let end = 900;
const reach = box => box[0] <= end && box[2] >= -end;
const site = await battle({ inDrawReach: reach }, 24), { field } = site;
const area = (x, y, z, tx = 0, ty = 1, tz = 0) => {
  const camera = new PerspectiveCamera(58, 1.5, .1, 4000);
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
  camera.updateMatrixWorld();
  return Object.assign(new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), { camera });
};
// 100m에서 LOD, 142m에서 임포스터로 바뀌는 화면이다.
const rules = { battle: true, touch: true }, { px } = drawRules(rules).ruin.edges[0];
/** 그 카메라의 한 장을 연다. `gap` 이 1이면 앞 장에 이어지고, 2면 한 장을 건너뛰어 단계를 새로 고른다. */
function look({ camera }, gap = 2) {
  for (let i = 0; i < gap; i++) openStages(camera, px * 200 / camera.projectionMatrix.elements[5], rules);
}
const normal = { facade: { preset: 'stucco-ivory', color: '#d5cec0', finish: 'stucco', window: 'pair' } };
const house = (i, x, z, settings = normal) => ({
  id: '집' + i, baseY: 0, heightM: 18, floors: 6, year: 2002, use: '공동주택', source: 'gis_buildings', roof: 'flat', holes: [], point: [x, z],
  ring: [[x - 7, z - 6], [x + 7, z - 6], [x + 7, z + 6], [x - 7, z + 6], [x - 7, z - 6]], settings,
});
const pair = Array.from({ length: 12 }, (_, i) => house(i, 0, 0));
const one = pair[0], two = pair.slice(1).find(b => skinOf(one).window === skinOf(b).window);
const items = [one, { ...house(1, 24, 0), id: two.id }, house('건너편', 0, 170, null), house('필로티', -22, 0, { ...normal, entrance: { type: 'pilotis' } })];
const buildings = site.open('0_0', items).houses;
const fall = b => { b.hp = 0; b.state = 'ruined'; b.fellAt = -10; b.rubbleMesh = field.rubble(b); };
const seen = (mesh, cone) => mesh.visible && (!mesh.frustumCulled || mesh.intersectsFrustum(cone));
const visible = (mesh, cone) => { look(cone); return seen(mesh, cone); };
const front = () => recorded.find(mesh => !mesh.isInstancedMesh && mesh.layers.isEnabled(unitLayer));
const shadow = () => recorded.find(mesh => !mesh.isInstancedMesh && !mesh.layers.isEnabled(unitLayer));
const count = b => b.rubbleMesh.userData.cuts.reduce((n, m) => n + m.geometry.drawRange.count, 0);
const near = area(0, 18, 65), far = area(0, 45, 310);
batches.finishPreparation();
batches.rewrite();
function rebuild() {
  for (const b of buildings) fall(b);
  batches.sync();
}
const indicesOf = ({ geometry: { index, drawRange: { start, count } } }) => [...index.array.subarray(start, start + count)];

test.afterEach(() => {
  end = 900;
  field.restoreBuildings();
  batches.sync();
  batches.shadeWith(null);
});

test('같은 재질의 두 벽은 한 번 그리고, 등 뒤와 필로티에는 벽을 그리지 않는다', () => {
  rebuild();
  const wall = front();
  assert.ok(wall, '건물별 메쉬를 재질별로 모은 벽이 없다');
  assert.ok(visible(wall, near));
  const { geometry } = wall, { skin, tint, trim } = skinOf(one);
  assert.equal(geometry.groups.length, 1);
  assert.equal(geometry.groups[0].count, count(buildings[0]) + count(buildings[1]));
  assert.equal(count(buildings[3]), 0);
  assert.equal(wall.material[geometry.groups[0].materialIndex], buildings[0].rubbleMesh.userData.cuts[0].material);
  for (const [key, expected] of Object.entries({ skin, tint, trim })) {
    const at = geometry.index.array[0] * 4;
    assert.deepEqual([...geometry.attributes[key].array.slice(at, at + 4)], expected);
  }
  assert.ok(visible(shadow(), area(0, 250, 230, 0, 0, 90)));
  assert.equal(shadow().geometry.drawRange.count, buildings.reduce((n, b) => n + count(b), 0));
  assert.equal(geometry.drawRange.count, count(buildings[0]) + count(buildings[1]), '해가 보는 목록은 화면 목록과 분리한다');
  assert.equal(visible(wall, area(0, 1, 240, 0, 1, 245)), false);
  assert.equal(geometry.drawRange.count, 0);
});

test('먼 벽은 윗선을 지키고, 같은 화면에는 색인을 다시 올리지 않는다', () => {
  rebuild();
  const wall = front();
  assert.ok(wall, '벽 묶음이 없다');
  assert.ok(visible(wall, far));
  const { geometry } = wall;
  assert.equal(geometry.groups.length, 2);
  assert.equal(geometry.drawRange.count, buildings.reduce((n, b) => n + count(b), 0) * .75);
  const before = geometry.index.version;
  assert.ok(visible(wall, far));
  assert.equal(geometry.index.version, before);
  end = -100;
  assert.equal(visible(wall, far), false);
  end = 900;
  assert.ok(visible(wall, far));
  assert.equal(geometry.groups.length, 2);
});

test('같은 벽이 들어오는 그림자 시야는 색인 업로드를 다시 예약하지 않는다', () => {
  rebuild();
  const depth = shadow(), { index } = depth.geometry, sun = () => area(0, 250, 230, 0, 0, 90);
  assert.ok(seen(depth, sun()));
  const expected = indicesOf(depth), after = index.version, pending = index.updateRanges.map(range => ({ ...range }));
  assert.ok(seen(depth, sun()));
  assert.equal(index.version, after);
  assert.deepEqual(index.updateRanges, pending);
  index.clearUpdateRanges();
  for (let i = 0; i < 3; i++) assert.ok(seen(depth, sun()));
  assert.equal(index.version, after);
  assert.deepEqual(index.updateRanges, []);
  assert.deepEqual(indicesOf(depth), expected);
});

test('시야 밖 벽의 추가·파손·제거는 시야 안 그림자 색인 업로드를 다시 예약하지 않는다', async t => {
  const { T } = site, { blank } = await import('./battle/cut.js');
  const { ruinWalls, wallIndices } = await import('./battle/ruin-walls.js');
  const materials = [new T.MeshBasicMaterial()];
  const shape = blank('wall', wallIndices / 2), depth = new T.BufferGeometry();
  shape.boundingSphere = depth.boundingSphere = new T.Sphere();
  for (const g of [shape, depth]) g.setIndex(new T.BufferAttribute(new Uint16Array(wallIndices), 1));
  const bank = ruinWalls(new T.Mesh(shape, materials), new T.Mesh(depth, materials[0]), reach,
    () => ({ bounds: new T.Box3(), ball: new T.Sphere() }));
  t.after(() => { bank.dispose(); materials[0].dispose(); });
  bank.opened();
  function put(owner, x) {
    const count = 12, position = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { position[i * 3] = x + i % 3; position[i * 3 + 1] = i % 4; }
    bank.put({ x, baseY: 0, z: 0 }, owner, { first: 0, count, position, normal: new Float32Array(count * 3), rim: new Float32Array(count * 3), uv: new Float32Array(count * 2) }, materials[0]);
    return owner.cuts[0];
  }
  const camera = new OrthographicCamera(-20, 20, 20, -20, .1, 400);
  camera.position.set(0, 200, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  const sun = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const ownerA = { cuts: [] }, ownerB = { cuts: [] };
  put(ownerA, 0);
  assert.ok(bank.shadow.intersectsFrustum(sun));
  const expected = indicesOf(bank.shadow), version = depth.index.version;
  assert.equal(version, 1);
  depth.index.clearUpdateRanges();

  // 시야 밖 벽 추가 → 그림자 색인 변화 없음
  const slotB = put(ownerB, 400);
  assert.ok(bank.shadow.intersectsFrustum(sun));
  assert.equal(depth.index.version, version);
  assert.deepEqual(depth.index.updateRanges, []);
  assert.deepEqual(indicesOf(bank.shadow), expected);

  // 시야 밖 벽 반쪽 파손 → 그림자 색인 변화 없음
  const localB = slotB.geometry.attributes.position;
  localB.array[1] = -1e4;
  localB.addUpdateRange(0, 18);
  assert.ok(bank.shadow.intersectsFrustum(sun));
  assert.equal(depth.index.version, version);
  assert.deepEqual(depth.index.updateRanges, []);
  assert.deepEqual(indicesOf(bank.shadow), expected);

  // 시야 밖 벽 제거 → 그림자 색인 변화 없음
  bank.release(ownerB);
  assert.ok(bank.shadow.intersectsFrustum(sun));
  assert.equal(depth.index.version, version);
  assert.deepEqual(depth.index.updateRanges, []);
  assert.deepEqual(indicesOf(bank.shadow), expected);
});

test('그림자 색인은 같은 개수의 다른 벽, 자리 재사용, 반쪽 파손, 제거와 재등장을 순서대로 반영한다', async t => {
  const { T } = site, { blank } = await import('./battle/cut.js');
  const { ruinWalls, wallIndices } = await import('./battle/ruin-walls.js');
  const materials = [new T.MeshBasicMaterial(), new T.MeshBasicMaterial()];
  const shape = blank('wall', wallIndices / 2), depth = new T.BufferGeometry();
  shape.boundingSphere = depth.boundingSphere = new T.Sphere();
  for (const g of [shape, depth]) g.setIndex(new T.BufferAttribute(new Uint16Array(wallIndices), 1));
  const bank = ruinWalls(new T.Mesh(shape, materials), new T.Mesh(depth, materials[0]), reach,
    () => ({ bounds: new T.Box3(), ball: new T.Sphere() }));
  t.after(() => { bank.dispose(); for (const material of materials) material.dispose(); });
  bank.opened();
  function put(owner, x, style, windows = 1) {
    const count = windows * 12, position = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { position[i * 3] = x + i % 3; position[i * 3 + 1] = i % 4; }
    bank.put({ x, baseY: 0, z: 0 }, owner, { first: 0, count, position, normal: new Float32Array(count * 3), rim: new Float32Array(count * 3), uv: new Float32Array(count * 2) }, materials[style]);
    return owner.cuts[0];
  }
  const lit = (x, half) => {
    const camera = new OrthographicCamera(-half, half, half, -half, .1, 400);
    camera.position.set(x, 200, 10); camera.lookAt(x, 0, 0); camera.updateMatrixWorld();
    return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  };
  const left = [0, 1, 2, 0, 2, 3], both = [...left, 3, 2, 4, 3, 4, 5];
  const order = (slot, window = 0, half = both) => half.map(i => slot.first + window * 6 + i);
  const all = lit(24, 32), check = (frustum, expected) => {
    bank.sync();
    assert.equal(bank.shadow.intersectsFrustum(frustum), expected.length > 0);
    assert.deepEqual(indicesOf(bank.shadow), expected);
  };
  const a = { cuts: [] }, b = { cuts: [] }, c = { cuts: [] };
  const third = put(c, 48, 1), first = put(a, 0, 0), second = put(b, 24, 0);
  check(lit(0, 5), order(first));
  check(lit(24, 5), order(second));
  check(all, [...order(first), ...order(second), ...order(third)]);
  bank.release(a);
  check(all, [...order(second), ...order(third)]);
  const reused = put(a, 0, 0, 2);
  assert.equal(reused, first);
  check(all, [...order(second), ...order(reused), ...order(reused, 1), ...order(third)]);
  const { position } = reused.geometry.attributes;
  for (let i = 19; i < 36; i += 3) position.array[i] = -1e4;
  position.addUpdateRange(18, 18);
  check(all, [...order(second), ...order(reused, 0, left), ...order(reused, 1), ...order(third)]);
  const { version } = depth.index, pending = depth.index.updateRanges.map(range => ({ ...range }));
  for (const owner of [b, c, a]) bank.release(owner);
  check(all, []);
  assert.equal(depth.index.version, version);
  assert.deepEqual(depth.index.updateRanges, pending);
  const back = put(a, 0, 0);
  assert.equal(back, first);
  check(all, order(back));
});

test('본 카메라와 거울, 건카메라가 그림자 색인 갱신 상태를 공유하지 않는다', () => {
  rebuild();
  const wall = front(), depth = shadow(), sun = area(0, 250, 230, 0, 0, 90);
  const mirror = area(24, 4, 12, 24, 4, 0), auxiliary = area(0, 10, 115, 0, 8, 170);
  mirror.camera.userData.mirror = drawRules(rules).reach.mirror;
  const drawn = mesh => [indicesOf(mesh), mesh.geometry.groups.map(group => ({ ...group }))];
  const state = mesh => [drawn(mesh), mesh.geometry.index.version, mesh.geometry.index.updateRanges.map(range => ({ ...range }))];
  assert.ok(visible(wall, near));
  const main = state(wall);
  assert.ok(seen(depth, sun));
  const shaded = state(depth);
  assert.ok(seen(wall, near));
  assert.deepEqual(state(wall), main);
  assert.ok(seen(wall, mirror));
  const reflected = drawn(wall);
  assert.notDeepEqual(reflected, main[0]);
  assert.deepEqual(state(depth), shaded);
  assert.ok(seen(wall, auxiliary));
  const secondary = state(wall);
  assert.notDeepEqual(secondary[0], reflected);
  assert.notDeepEqual(secondary[0], main[0]);
  assert.ok(seen(depth, sun));
  assert.deepEqual(state(depth), shaded);
  assert.deepEqual(state(wall), secondary);
  assert.ok(seen(wall, near));
  assert.deepEqual(drawn(wall), main[0]);
});

test('한 묶음에 있는 바닥 파편도 화면과 안개 끝으로 가려 내고 그림자는 남긴다', () => {
  const meshes = [], pile = makeBatches({ draw: m => meshes.push(m) });
  const floor = pile.rubblePool(2048, reach), box = new BoxGeometry(), mat = new MeshStandardMaterial();
  pile.reserve(box, mat, 48, true, false, 2048);
  pile.preparePages(8);
  pile.finishPreparation();
  const owner = { scraps: [], points: [] }, part = new Object3D();
  for (const [x, z] of [[0, 170], [1200, -2000], [1, -3], [2, -5]]) {
    part.position.set(x, 0, z);
    floor.put(owner, box, mat, part);
  }
  pile.sync();
  const view = meshes.find(m => m.layers.isEnabled(unitLayer) && visible(m, near));
  assert.ok(view);
  assert.equal(view.count, 2, '화면에 든 조각만 보낸다');
  const depth = meshes.find(m => !m.layers.isEnabled(unitLayer) && m.visible);
  assert.ok(depth);
  // 해의 눈은 아래를 내려다본다. 그림자 지도에 드는 줄만 담고, 화면이 앞으로 모아 둔 차례는 그대로 둔다.
  const sun = (x, z, half) => { const camera = new OrthographicCamera(-half, half, half, -half, 1, 400); camera.position.set(x, 200, z); camera.up.set(0, 0, -1); camera.lookAt(x, 0, z); camera.updateMatrixWorld(); return new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); };
  const picked = [...view.instanceMatrix.array], sent = view.instanceMatrix.version, rows = () => Array.from({ length: depth.count }, (_, i) => depth.instanceMatrix.array[i * 16 + 14]).sort((a, b) => a - b);
  assert.ok(seen(depth, sun(0, 0, 190)));
  assert.deepEqual(rows(), [-5, -3, 170], '화면에서 뺀 조각도 해의 눈에 들면 그림자를 드리운다');
  assert.ok(seen(depth, sun(1200, -2000, 190)));
  assert.deepEqual(rows(), [-2000]);
  assert.equal(seen(depth, sun(600, 0, 190)), false);
  assert.equal(depth.count, 0);
  assert.deepEqual([[...view.instanceMatrix.array], view.instanceMatrix.version, view.count], [picked, sent, 2]);
  assert.deepEqual([view.instanceMatrix.array[12], view.instanceMatrix.array[28]].sort(), [1, 2]);
  const original = view.instanceMatrix, version = original.version;
  assert.ok(visible(view, near));
  assert.equal(original.version, version);
  assert.equal(visible(view, area(0, 1, 250, 0, 1, 270)), false);
  assert.ok(visible(view, area(0, 1, 65, 0, 0, 170)));
  assert.equal(view.count, 1);
  assert.equal(view.instanceMatrix.array[14], 170);
  assert.equal(view.instanceMatrix, original);
  assert.deepEqual(owner.points.filter((_, i) => i % 5 === 2), [170, -2000, -3, -5]);
  floor.dispose();
});

test('궤도로 민 반쪽은 거리 단계를 바꿔도 되살아나지 않고, 도시 복구 때 그림자도 돌려준다', async () => {
  rebuild();
  const { grind } = await import('./battle/crumble-grind.js');
  const b = buildings[0], wall = front();
  assert.ok(wall);
  const data = b.rubbleMesh.userData, nearCount = count(b) + count(buildings[1]);
  const full = buildings.reduce((n, house) => n + count(house), 0);
  const original = wall.geometry.attributes.position.array, indices = wall.geometry.index.array;
  const log = [];
  batches.shadeWith({ rest: m => log.push(m), clear: box => { assert.ok(box.length === 6 && box.every(Number.isFinite)); log.push('지우기'); } });
  for (let i = 0; i < data.scraps.length; i++) field.groundParts.erase(data, i);
  site.tank.position.x = b.x - 7;
  site.tank.position.z = b.z - 6;
  site.late.steeringPolicy.vL = 3;
  grind();
  site.late.steeringPolicy.vL = 0;
  batches.sync();
  assert.ok(b.cleared?.size);
  assert.ok(log.includes('지우기'));
  assert.ok(log.includes(shadow()));
  assert.ok(visible(wall, near));
  assert.equal(wall.geometry.drawRange.count, nearCount - 6);
  assert.ok(visible(wall, far));
  assert.equal(wall.geometry.drawRange.count, full * .75 - 3);
  assert.ok(visible(shadow(), far));
  assert.equal(shadow().geometry.drawRange.count, full - 6);
  assert.ok(visible(wall, near));
  assert.equal(wall.geometry.drawRange.count, nearCount - 6);
  field.restoreBuildings();
  batches.sync();
  assert.ok(buildings.every(b => b.state === 'intact' && !b.rubbleMesh));
  assert.equal(field.groundParts.counts().active, 0);
  assert.equal(field.groundParts.wallCounts().active, 0);
  assert.equal(wall.visible, false);
  assert.equal(shadow().visible, false);
  fall(b);
  batches.sync();
  assert.ok(visible(wall, near));
  assert.equal(wall.geometry.drawRange.count, count(b));
  assert.equal(wall.geometry.attributes.position.array, original);
  assert.equal(wall.geometry.index.array, indices);
});

test('128채의 벽과 바닥 파편이 같은 재질에 몰려도 칸과 메쉬를 늘리지 않는다', () => {
  const wall = front(), n = recorded.length, counters = field.cutCounts();
  assert.ok(wall);
  // 10층 이상인 아파트는 한 단지 안에서 창 종류를 바꾸지 않는다.
  const houses = Array.from({ length: 128 }, (_, i) => ({ ...house('모음' + i, (i % 16 - 8) * 16, Math.floor(i / 16) * 16), floors: 12, heightM: 36 }));
  const row = site.open('1_0', houses).houses;
  for (const b of row) fall(b);
  batches.sync();
  assert.ok(visible(wall, area(0, 60, 380)));
  assert.equal(wall.geometry.groups.length, 1);
  assert.equal(wall.geometry.drawRange.count, row.reduce((n, b) => n + count(b), 0) * .75);
  assert.equal(row.filter(b => !count(b) || b.rubbleMesh.userData.scraps.includes(null)).length, 0);
  assert.equal(recorded.length, n);
  assert.deepEqual(field.cutCounts(), counters);
  assert.equal(field.groundParts.wallCounts().overflow, 0);
  assert.equal(field.groundParts.counts().overflow, 0);
  assert.deepEqual(batches.overflows(), []);
  const cone = area(0, 60, 380);
  const piles = recorded.filter(m => m.isInstancedMesh && m.layers.isEnabled(unitLayer) && visible(m, cone));
  assert.equal(piles.reduce((n, mesh) => n + mesh.count, 0), field.groundParts.counts().active);
  for (const mat of [site.scene.exposedCoreMat, site.scene.rubbleMat, site.scene.rebarMat]) assert.equal(piles.filter(m => m.material.id === mat.id).length, 1);
  field.restoreBuildings();
  batches.sync();
  assert.equal(field.groundParts.wallCounts().active, 0);
  assert.equal(field.groundParts.counts().active, 0);
  assert.equal(batches.pageCounts().active, 0);
});

// 8a51312b2에서 원래 벽의 로컬 좌표에 건물 원점을 더하고 나머지 속성은 그대로 이어 읽은 값이다.
for (const [i, digest] of [
  [0, '723f9ff183ae2c43d22d7eb8e28e019e49a3bdfa93c65c4ea96aaf72fa8c4e8f'],
  [2, '3833a852da644485f105d7da738ca15cd71032e473bc050c7ec752158124827c'],
]) test(`${i ? '팔레트' : '제작기'} 벽의 삼각형과 마감이 원본과 같고, 멀어져도 윗선이 같다`, () => {
  const b = buildings[i], wall = front();
  assert.ok(wall);
  fall(b);
  batches.sync();
  const { geometry: g } = wall, { index, attributes } = g;
  const { x, z } = b;
  const view = distance => area(x, 5, z + distance, x, 1, z);
  const top = () => {
    const points = new Set();
    for (const vertex of index.array.subarray(0, g.drawRange.count)) {
      if (attributes.position.getY(vertex) > 0) points.add(vertex);
    }
    return points;
  };
  assert.ok(visible(wall, view(55)));
  assert.equal(g.drawRange.count, 264);
  const hash = createHash('sha256');
  for (const i of index.array.subarray(0, g.drawRange.count)) {
    for (const key of ['position', 'normal', 'uv', 'rim', 'skin', 'tint', 'trim', 'coverOwner']) {
      const attr = attributes[key], start = i * attr.itemSize;
      hash.update(attr.array.subarray(start, start + attr.itemSize));
    }
  }
  assert.equal(hash.digest('hex'), digest);
  const tops = top();
  assert.ok(tops.size > 0);
  assert.ok(visible(wall, view(156)));
  assert.equal(g.drawRange.count, 198);
  assert.deepEqual(top(), tops);
  assert.ok(visible(wall, view(122)));
  assert.equal(g.drawRange.count, 198);
  assert.ok(visible(wall, view(80)));
  assert.equal(g.drawRange.count, 264);
  // 이어지는 장에서 자리를 넘으면 그 장에 바로 바뀌고 한 번만 담는다.
  look(view(122), 1);
  assert.ok(seen(wall, view(122)));
  assert.deepEqual([g.drawRange.count, ...g.groups.map(({ stage }) => stage)], [198, 1]);
  assert.deepEqual(top(), tops);
});

test('맞은 집만 무너진다. 조각을 다시 열면 같은 잔해로 돌아오고 밟은 자리만 빈다', async () => {
  const { clearedKey } = await import('./battle/ground.js');
  const wall = front();
  assert.ok(wall);
  const group = site.open('복귀', [house('한채', 76, 0), house('옆집', 98, 0)]);
  const [b, other] = group.houses;
  field.beforeCollapse(b, undefined, new site.T.Vector3(b.x, 3, b.z));
  site.step(900);
  batches.sync();
  assert.equal(other.state, 'intact');
  assert.equal(other.rubbleMesh, null);
  assert.equal(b.state, 'ruined');
  assert.equal(b.rubbleMesh.userData.cuts.length, 2);
  const cone = area(76, 16, 55, 76, 0, 0);
  const read = () => {
    assert.ok(visible(wall, cone));
    const { attributes, index, drawRange } = wall.geometry;
    return Array.from(index.array.subarray(0, drawRange.count), i => [...attributes.position.array.subarray(i * 3, i * 3 + 3)]);
  };
  const initial = read(), points = [...b.rubbleMesh.userData.points];
  const reopen = () => {
    field.closeBuildings(group);
    batches.sync();
    assert.equal(wall.visible, false);
    field.openBuildings(group);
    field.layRuins(b.x, b.z);
    batches.sync();
    assert.equal(group.houses[1].state, 'intact');
  };
  reopen();
  assert.deepEqual(read(), initial);
  assert.deepEqual(b.rubbleMesh.userData.points, points);
  const key = clearedKey(initial[0][0], initial[0][2]);
  b.cleared = new Set([key]);
  reopen();
  const left = read();
  assert.ok(left.length < initial.length && left.length > 0);
  assert.deepEqual(left, initial.filter((_, i) => {
    const [x, , z] = initial[i - i % 6];
    return clearedKey(x, z) !== key;
  }));
});

test('창 칸 수가 다른 바닥 파편은 같은 상자와 색인을 읽고, 창 좌표만 달라진다', async () => {
  const { pieceGeos } = await import('./battle/ruin-paint.js'), { layGeo } = await import('./battle/ruin-rubble.js');
  const { facadeGrid } = await import('./mapped/facade-grid.js');
  const box = new BoxGeometry().toNonIndexed();
  for (const [n, geo] of pieceGeos.entries()) {
    assert.equal(geo.attributes.position.count, 24);
    assert.equal(geo.index.count, 36);
    assert.equal(geo.index, pieceGeos[0].index);
    for (const key of ['position', 'normal', 'rim']) assert.equal(geo.attributes[key], pieceGeos[0].attributes[key]);
    for (const [i, v] of geo.index.array.entries()) {
      for (const key of ['position', 'normal']) for (let c = 0; c < 3; c++) assert.equal(geo.attributes[key].array[v * 3 + c], box.attributes[key].array[i * 3 + c]);
      assert.equal(geo.attributes.uv.getX(v), Math.fround(box.attributes.uv.getX(i) * (n + 1) / facadeGrid.columns));
      assert.equal(geo.attributes.uv.getY(v), Math.fround(box.attributes.uv.getY(i) / facadeGrid.rows));
    }
  }
  // 바닥에 누운 조각은 폭이 달라도 도형 하나다. 셰이더가 칸 수를 곱하면 폭마다 둔 좌표와 같다.
  assert.equal(layGeo.index, pieceGeos[0].index);
  for (const key of ['position', 'normal', 'rim']) assert.equal(layGeo.attributes[key], pieceGeos[0].attributes[key]);
  for (let v = 0; v < 24; v++) {
    const x = layGeo.attributes.uv.getX(v);
    assert.ok(x <= -1); assert.equal(layGeo.attributes.uv.getY(v), pieceGeos[0].attributes.uv.getY(v));
    pieceGeos.forEach((geo, n) => assert.ok(Math.abs((-1 - x) * (n + 1) - geo.attributes.uv.getX(v)) < 1e-6));
  }
});

test('같은 창 재질을 여러 번호가 가리켜도 파편용 재질은 한 벌만 만든다', async t => {
  const { ruinPaint } = await import('./battle/ruin-paint.js');
  const face = new MeshStandardMaterial(), { copy } = MeshStandardMaterial.prototype;
  let created = 0;
  t.mock.method(MeshStandardMaterial.prototype, 'copy', function (source) { if (source === face) created++; return copy.call(this, source); });
  const paints = ruinPaint(Array(10).fill(face));
  assert.equal(paints.shards.length, 1);
  assert.equal(created, 1);
  paints.release();
  face.dispose();
});

test('화면과 그림자 정렬에 쓰는 공이 모든 벽을 감싸고, 거두면 빈 공으로 돌아간다', () => {
  rebuild();
  const wall = front();
  assert.ok(wall);
  assert.ok(visible(wall, far));
  const { boundingSphere, attributes, index, drawRange } = wall.geometry;
  assert.equal(shadow().geometry.boundingSphere, boundingSphere);
  const point = new site.T.Vector3();
  for (const i of index.array.subarray(0, drawRange.count)) {
    point.fromBufferAttribute(attributes.position, i);
    assert.ok(boundingSphere.containsPoint(point));
  }
  field.restoreBuildings();
  batches.sync();
  assert.ok(boundingSphere.isEmpty());
});

test('파편 19,200개의 앞뒤를 바꾸고 일부를 회수해도 보이는 조각과 원래 위치가 맞는다', () => {
  const meshes = [], pile = makeBatches({ draw: m => meshes.push(m) });
  const limit = 19200, floor = pile.rubblePool(limit, reach), box = new BoxGeometry(), mat = new MeshStandardMaterial();
  pile.reserve(box, mat, 48, true, false, limit, 2560);
  pile.preparePages(96);
  pile.finishPreparation();
  const owner = { scraps: [], points: [] }, part = new Object3D(), back = area(0, 1, 65, 0, 0, 170);
  for (let i = 0; i < limit; i++) {
    part.position.set(i % 16, 0, i % 2 ? 170 : -10);
    floor.put(owner, box, mat, part);
  }
  pile.sync();
  const pages = meshes.filter(mesh => mesh.visible && mesh.layers.isEnabled(unitLayer));
  const shown = (frustum, z) => {
    let n = 0;
    for (const mesh of pages) if (visible(mesh, frustum)) {
      for (let i = 0; i < mesh.count; i++) assert.equal(mesh.instanceMatrix.array[16 * i + 14], z);
      n += mesh.count;
    }
    return n;
  };
  assert.equal(shown(near, -10), limit / 2);
  assert.equal(shown(back, 170), limit / 2);
  assert.equal(shown(near, -10), limit / 2);
  assert.equal(pile.pageCounts().overflow, 0);
  for (let i = 0; i < limit; i += 2) floor.erase(owner, i);
  pile.sync();
  assert.equal(shown(near, -10), 0);
  assert.equal(shown(back, 170), limit / 2);
  assert.equal(floor.counts().active, limit / 2);
  for (let i = 0; i < limit; i++) assert.equal(owner.points[i * 5 + 2], i % 2 ? 170 : -10);
  floor.clear(owner);
  pile.sync();
  assert.equal(meshes.filter(mesh => mesh.visible).length, 0);
  assert.equal(pile.pageCounts().active, 0);
  assert.equal(floor.counts().active, 0);
  floor.dispose();
});

test('로딩에서 파편의 경계를 잡고, 카메라가 서 있어도 안개나 파편이 바뀌면 다시 고른다', () => {
  const meshes = [], pile = makeBatches({ draw: m => meshes.push(m) });
  const box = new BoxGeometry(), mat = new MeshStandardMaterial(), owner = { scraps: [], points: [] };
  let calls = 0;
  const floor = pile.rubblePool(1024, bounds => { calls++; return reach(bounds); });
  pile.reserve(box, mat, 48, true, false, 1024);
  pile.preparePages(4);
  pile.finishPreparation();
  assert.ok(box.boundingSphere, '첫 붕괴 때 경계 구를 만들면 늦다');
  const part = new Object3D();
  for (let i = 0; i < 120; i++) {
    part.position.set(i % 12 + 2, 0, i < 100 ? -10 : 170);
    floor.put(owner, box, mat, part);
  }
  pile.sync();
  const mesh = meshes.find(m => m.visible && m.layers.isEnabled(unitLayer));
  const check = (view, count) => {
    calls = 0;
    assert.equal(visible(mesh, view), count > 0);
    assert.equal(mesh.count, count);
  };
  check(near, 100);
  check(near, 100);
  assert.ok(calls <= 5);
  end = 3;
  check(near, 18);
  end = -10;
  check(near, 0);
  end = 900;
  check(near, 100);
  check(area(0, 1, 65, 0, 0, 170), 20);
  check(near, 100);
  floor.erase(owner, 0);
  pile.sync();
  check(near, 99);
  floor.dispose();
});

test('가득 찬 벽 자리는 먼 건물부터 빌리고, 다가가면 같은 윗선을 돌려놓는다', () => {
  const east = i => (i + 1) * 94;
  const items = Array.from({ length: 96 }, (_, i) => {
    const x = east(i), a = house('큰집' + i, x, 0);
    a.ring = [[x - 36, -36], [x + 36, -36], [x + 36, 36], [x - 36, 36], [x - 36, -36]];
    return a;
  });
  const row = site.open('먼도시', items).houses;
  site.tank.position.x = site.tank.position.z = 0;
  for (const b of row) fall(b);
  assert.ok(field.groundParts.wallCounts);
  const full = field.groundParts.wallCounts();
  assert.equal(full.active, full.size);
  const far = row.at(-1);
  const shape = () => far.rubbleMesh.userData.cuts.map(s => [...s.geometry.attributes.position.array.subarray(s.geometry.drawRange.start * 3, (s.geometry.drawRange.start + s.geometry.drawRange.count) * 3)]);
  const built = shape(), pieces = far.rubbleMesh.userData.scraps.length;
  assert.ok(pieces > 0);
  const held = far.rubbleMesh.userData;
  fall(buildings[0]);
  // 벽만 빼고 기둥과 보를 남기지 않는다. 한 채의 것은 함께 빠진다.
  assert.equal(far.rubbleMesh, null);
  assert.equal(held.cuts.length, 0);
  assert.equal(held.scraps.filter(Boolean).length, 0);
  assert.ok(count(buildings[0]) > 0);
  assert.equal(field.groundParts.wallCounts().overflow, 0);
  site.tank.position.x = far.x;
  site.step(4);
  assert.ok(far.rubbleMesh.userData.cuts.length > 0);
  assert.equal(far.rubbleMesh.userData.scraps.length, pieces);
  assert.deepEqual(shape(), built);
  site.tank.position.x = 0;
  assert.equal(field.groundParts.wallCounts().overflow, 0);
  assert.equal(field.groundParts.counts().overflow, 0);
});

test('전투를 닫으면 화면과 그림자의 버퍼를 해제하고 건물의 벽 목록도 비운다', async () => {
  const { T } = site, { blank } = await import('./battle/cut.js');
  const { ruinWalls, wallIndices } = await import('./battle/ruin-walls.js');
  const root = new T.Group();
  root.draw = object => root.add(object);
  const pile = makeBatches(root);
  const face = new T.MeshBasicMaterial(), shape = blank('wall', wallIndices / 2), depth = new T.BufferGeometry();
  shape.boundingSphere = depth.boundingSphere = new T.Sphere();
  let released = 0;
  for (const g of [shape, depth]) {
    g.setIndex(new T.BufferAttribute(new Uint32Array(wallIndices), 1));
    g.addEventListener('dispose', () => released++);
  }
  const bank = pile.prepareWalls(() => ruinWalls(new T.Mesh(shape, [face]), new T.Mesh(depth, face), reach,
    () => ({ bounds: new T.Box3(), ball: new T.Sphere() })));
  const floor = pile.rubblePool(10, reach, bank);
  assert.equal(root.children.length, 2);
  assert.ok(root.children.every(m => m.visible && visible(m, near) && m.geometry.drawRange.count === 3));
  pile.finishPreparation();
  const owner = { cuts: [] }, source = { count: 12, first: 0, position: new Float32Array(36), normal: new Float32Array(36), rim: new Float32Array(36), uv: new Float32Array(24) };
  bank.put(buildings[0], owner, source, face);
  pile.sync();
  assert.equal(owner.cuts.length, 1);
  floor.dispose();
  assert.equal(released, 2);
  assert.equal(owner.cuts.length, 0);
  assert.equal(root.children.length, 0);
  assert.equal(bank.counts().active, 0);
  face.dispose();
});

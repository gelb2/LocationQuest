import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { BoxGeometry, BufferAttribute, Group, InstancedMesh, Mesh, MeshBasicMaterial } from 'three';
import { cameraOcclusion } from './world-real/occlusion.js';
import { battleWork } from './battle/work.js';
import { bindPiece, clipEach, cutCounts, eachPiece, giveBack, mountPieces, piece, soup, spare, stockPieces } from './battle/cut.js';

function triangle(count = 3) {
  const position = new Float32Array(count * 3);
  position[3] = position[7] = 1;
  return { count, position, normal: new Float32Array(count * 3).fill(1), uv: new Float32Array(count * 2) };
}

test('절단 조각은 이전 건물의 가림 번호를 새 번호로 덮고 일반 지도의 번호는 건드리지 않는다', () => {
  const material = new MeshBasicMaterial(), cover = cameraOcclusion(material), tile = {};
  const original = new Mesh(new BoxGeometry(), material);
  const ids = new BufferAttribute(new Uint16Array(original.geometry.attributes.position.count).fill(37), 1);
  original.geometry.setAttribute('coverOwner', ids);
  cover.add(original, true, tile, 'old');
  assert.ok(ids.array.every(x => x === 37));
  stockPieces();
  const mesh = piece(triangle(), material), owners = mesh.geometry.attributes.coverOwner, { start } = mesh.geometry.drawRange;
  cover.add(mesh, true, tile, 'first');
  const first = owners.array[start];
  assert.ok(first > 0);
  giveBack(mesh);
  const again = piece(triangle(), material);
  assert.ok(again === mesh);
  cover.add(again, true, tile, 'second');
  assert.equal(again.geometry.attributes.coverOwner, owners);
  assert.notEqual(owners.array[start], first);
  assert.ok(owners.array.subarray(start, start + 3).every(x => x === tile.coverOwners.get('second')));
  giveBack(again);
  cover.release(tile);
  cover.dispose();
});

test('건물과 교량의 절단 조각은 재사용 중에도 층의 위치와 가시성을 따르고 장면 등록 수가 일정하다', () => {
  stockPieces();
  const root = new Group(), tier = new Group(), material = new MeshBasicMaterial();
  let close;
  mountPieces(root, { defer: cleanup => { close = cleanup; } }, material);
  const initial = root.children.length;
  const data = triangle(3603);
  const mesh = piece(data, material, [1, 2, 3]);
  bindPiece(mesh, tier);
  tier.position.set(5, 3, 7);
  root.updateMatrixWorld();
  assert.deepEqual(mesh.matrixWorld.elements.slice(12, 15), [5, 3, 7]);
  assert.equal(mesh.parent.visible, true);
  tier.visible = false;
  root.updateMatrixWorld();
  assert.equal(mesh.parent.visible, false);
  assert.deepEqual(mesh.geometry.boundingBox.min.toArray(), [-1, -2, -3]);
  assert.equal(mesh.geometry.drawRange.count, 3603);
  const { normal } = mesh.geometry.attributes;
  assert.equal(normal.array[mesh.geometry.drawRange.start * normal.itemSize + 1], 127);
  giveBack(tier);
  assert.equal(tier.userData.cuts.length, 0);
  const custom = triangle();
  custom.finish = new Float32Array([.1, .2, .3, .4, .5, .6, .7, .8, .9]);
  const special = piece(custom, material);
  assert.deepEqual(special.geometry.attributes.finish.array.slice(special.geometry.drawRange.start * 3, special.geometry.drawRange.start * 3 + 9), custom.finish);
  giveBack(special);
  const count = cutCounts().filter(bin => bin.kind === 'plain').reduce((sum, bin) => sum + bin.size, 0);
  const old = new Group(), next = new Group();
  const first = piece(triangle(), material);
  bindPiece(first, old);
  for (let i = 1; i <= count; i++) bindPiece(piece(triangle(), material), next);
  assert.equal(old.userData.cuts.length, 0);
  assert.equal(first, next.userData.cuts.at(-1));
  giveBack(old);
  assert.equal(first.parent.visible, true);
  assert.equal(root.children.length, initial);
  assert.equal(cutCounts().reduce((n, bin) => n + bin.overflow, 0), 1);
  giveBack(next);
  assert.equal(spare().length, initial);
  close();
  assert.equal(root.children.length, 0);
});

test('파괴 계산이 읽는 정점·법선·벽면·색상은 기본 장면을 만든 뒤 읽은 값과 같다', async () => {
  const { addBatch, GeometryBatch, PaintedBatch } = await import('./world-real/geometry.js');
  const { cutCollector, soup } = await import('./battle/cut.js');
  const material = new MeshBasicMaterial(), group = new Group(), cut = cutCollector();
  assert.equal(addBatch(cut, new GeometryBatch(), material), undefined);
  for (const batch of [new GeometryBatch(), new GeometryBatch({ textured: false }), new PaintedBatch()]) {
    (batch.in ? batch.in(0x788199) : batch).triangle([1, 2, 3], [7, 1, -4], [-1, 3.4, 6]);
    const original = addBatch(group, batch, material, { cast: true });
    const source = addBatch(cut, batch, material, { cast: true });
    assert.equal(source.geometry, undefined);
    assert.equal(source.castShadow, original.castShadow);
    assert.deepEqual(soup(source, [11.5, -2, 9]), soup(original, [11.5, -2, 9]));
  }
  assert.equal(group.children.length, 3);
  assert.equal(cut.children.length, 3);
});

test('장면에 고정한 균열은 원래 층을 따라가며 고갈 후 이전 건물에 되돌아가지 않는다', async () => {
  const { wallCracks } = await import('./battle/wall-damage.js');
  const mark = new Mesh(new BoxGeometry(), new MeshBasicMaterial()), root = new Group();
  const house = key => ({ key, tiers: [{ grp: new Group() }] });
  const first = house('a'), second = house('b'), drawn = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 1), cracks = wallCracks([mark], drawn);
  let close;
  cracks.mount(root, { defer: cleanup => { close = cleanup; } });
  first.tiers[0].grp.position.set(3, 4, 5);
  cracks.take(first, 0).position.set(1, 1, 1);
  root.updateMatrixWorld(true);
  assert.deepEqual(mark.matrixWorld.elements.slice(12, 15), [4, 5, 6]);
  cracks.leave(first);
  assert.equal(mark.visible, false);
  cracks.take(second, 0).position.set(0, 0, 0);
  cracks.open(first);
  root.updateMatrixWorld(true);
  assert.equal(drawn.parent, root);
  assert.equal(cracks.counts().overflow, 1);
  assert.deepEqual(mark.matrixWorld.elements.slice(12, 15), [0, 0, 0]);
  close();
  assert.equal(root.children.length, 0);
});

test('고가 두 조각을 다시 쓰며 표시 한도와 관계없이 원래 지지면과 중심을 지킨다', async () => {
  const { wireStrips } = await import('./battle/strips.js');
  const root = new Group(), material = new MeshBasicMaterial();
  const strips = wireStrips({ mats: { deck: material, bridge: material, darkMetal: material, laneYellow: material, laneWhite: material } });
  let close;
  stockPieces();
  mountPieces(root, { defer: cleanup => { close = cleanup; } }, material);
  const rows = [0, 16, 32].map(z => ({ l: [-5, z], r: [5, z], y: 7, left: 0, right: 0 }));
  const b = { low: 0, high: 32, deckY: 7, bridge: { strip: { id: 'deck', kind: 'viaduct', from: 0 }, rows, marks: [0, 16, 32] } };
  strips.halve(b);
  const [first, second] = b.halves, center = first.center.slice(), ring = structuredClone(first.ring);
  assert.deepEqual(first.grp.position.toArray(), [0, 7, 8]);
  assert.deepEqual(second.grp.position.toArray(), [0, 7, 24]);
  assert.ok(first.grp.userData.cuts.length > 0);
  root.updateMatrixWorld();
  const before = first.grp.userData.cuts[0].matrixWorld.elements.slice(12, 15);
  assert.deepEqual(before, [0, 7, 8]);
  const others = Array.from({ length: strips.counts().size - 1 }, () => ({}));
  for (const owner of others) strips.take(owner);
  assert.equal(first.grp, null);
  assert.deepEqual(first.center, center);
  assert.deepEqual(first.ring, ring);
  strips.discard(first);
  assert.equal(strips.counts().active, strips.counts().size);
  strips.discard(second);
  strips.discard(others);
  assert.equal(strips.counts().active, 0);
  assert.ok(cutCounts().every(bin => bin.active === 0));
  close();
});

test('떼어 둔 건물은 화면과 표적에서 빠지고 원래 층·가림·충돌 윤곽을 회복한다', async () => {
  const { clearModel, restoreModel } = await import('./battle/models.js');
  const { Raycaster, Vector3 } = await import('three');
  const group = new Group(), model = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  model.userData.house = 1;
  model.layers.enable(6);
  const other = model.clone(), hidden = model.clone();
  hidden.visible = false;
  other.userData.house = 2;
  group.add(other, model, hidden);
  const b = { tile: { group, offset: [0, 0] }, item: { id: 1 }, ring: [[1, 2], [2, 3]] };
  const ray = new Raycaster(new Vector3(0, 0, 2), new Vector3(0, 0, -1));
  ray.layers.enableAll();
  const before = ray.intersectObject(model).length, mask = model.layers.mask;
  assert.ok(before);
  clearModel(b, () => 0);
  clearModel(b, () => 0);
  assert.equal(b.stood.length, 2);
  assert.equal(model.visible, false);
  assert.equal(other.visible, true);
  assert.equal(ray.intersectObject(model).length, 0);
  assert.deepEqual(group.children, [other, model, hidden]);
  restoreModel(b);
  assert.equal(model.layers.mask, mask);
  assert.equal(model.visible, true);
  assert.equal(hidden.visible, false);
  assert.equal(ray.intersectObject(model).length, before);
  assert.deepEqual(b.ring, [[1, 2], [2, 3]]);
});

test('강 위 도로교 절단은 투명 접지 그림자를 건너뛰고 원래 난간·연석·상판과 같은 정점을 쓴다', async () => {
  const { assembleBridges } = await import('./world-real/bridges.js');
  const { cutCollector, soup } = await import('./battle/cut.js');
  const deck = { id: 'river', source: 'bridges', widthM: 10, deckY: 7, crossesWater: true, holes: [],
    ring: [[0, 0], [10, 0], [10, 35], [0, 35], [0, 0]] };
  const group = new Group(), cut = cutCollector(), material = new MeshBasicMaterial();
  const mats = { deck: material, bridge: material, span: material, footway: material, darkMetal: material };
  const original = Math.random;
  let calls = 0;
  Math.random = () => { calls++; return .28; };
  try {
    assembleBridges(group, [deck], [], mats);
    const expected = calls;
    calls = 0;
    assembleBridges(cut, [deck], [], mats);
    assert.equal(calls, expected);
  } finally { Math.random = original; }
  const sources = group.children.filter(mesh => !mesh.material.transparent);
  assert.ok(group.children.some(mesh => mesh.material.transparent));
  assert.ok(sources.some(mesh => mesh.isInstancedMesh));
  assert.equal(cut.children.length, sources.length);
  for (const [i, mesh] of sources.entries()) {
    assert.equal(cut.children[i].isObject3D, undefined);
    assert.deepEqual(soup(cut.children[i], [5, 0, -11]), soup(mesh, [5, 0, -11]));
  }
});

test('같은 골조에 가림 번호와 기울기 벡터를 다시 빌려도 먼저 맞은 건물의 상태가 보존된다', async () => {
  const { reserveCover } = await import('./world-real/occlusion.js');
  const { borrowLean, returnLean, setLean, upright, wallDamage } = await import('./battle/wall-damage.js');
  const { Vector3 } = await import('three');
  const box = reserveCover(new BoxGeometry()), material = new MeshBasicMaterial(), cover = cameraOcclusion(material);
  const core = new Mesh(box, material), owners = box.attributes.coverOwner, tile = {};
  cover.add(core, true, tile, 'old');
  cover.add(core, true, tile, 'new');
  assert.equal(box.attributes.coverOwner, owners);
  assert.ok(owners.array.every(value => value === tile.coverOwners.get('new')));
  assert.equal(owners.updateRanges[0].count, box.attributes.position.count);
  const walls = wallDamage(), work = new Vector3();
  const first = { key: 'a', state: 'intact', maxHp: 20, hp: 5, leanAxis: upright };
  const other = { key: 'b', leanAxis: upright };
  setLean(first, 3, 0, 4);
  assert.deepEqual(upright.toArray(), [1, 0, 0]);
  borrowLean(first, work);
  assert.equal(first.leanAxis, work);
  returnLean(first);
  walls.leave(first);
  borrowLean(other, work);
  assert.deepEqual(other.leanAxis.toArray(), [1, 0, 0]);
  setLean(other, 0, 0, -1);
  returnLean(other);
  const restored = { key: 'a', leanAxis: upright };
  assert.ok(walls.open(restored));
  borrowLean(restored, work);
  assert.deepEqual(restored.leanAxis.toArray(), [3 * .2, 0, 4 * .2]);
  cover.release(tile);
  cover.dispose();
});

test('제작기 벽을 자른 조각은 마감 번호와 색의 성분 수를 원래 벽에서 이어받는다', () => {
  stockPieces();
  const geometry = new T.BufferGeometry(), set = (name, size, value) => geometry.setAttribute(name, new T.Float32BufferAttribute(Array.from({ length: 3 * size }, (_, i) => value(i)), size));
  set('position', 3, i => [0, 0, 0, 4, 0, 0, 0, 4, 0][i]); set('normal', 3, i => i % 3 === 2 ? 1 : 0); set('uv', 2, () => 0); set('color', 3, () => .5); set('slot', 4, i => [7, .25, .5, 3][i % 4]);
  const material = new T.MeshStandardMaterial(), work = battleWork(), mark = work.mark(), made = [];
  clipEach(soup({ geometry, material }, undefined, undefined, work), [[1, 0, 0, 1]], work, part => eachPiece(part, material, [0, 0, 0], mesh => made.push(mesh)));
  work.rewind(mark);
  assert.equal(made.length, 1);
  const { attributes, drawRange } = made[0].geometry;
  assert.equal(attributes.color.itemSize, 3);
  for (let i = 0; i < drawRange.count; i++) assert.deepEqual([0, 1, 2, 3].map(c => attributes.slot.getComponent(drawRange.start + i, c)), [7, .25, .5, 3]);
});

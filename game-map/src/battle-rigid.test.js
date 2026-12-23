import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { admitRigid, rigidScene, rigidSet, shareGeometries } from './battle/rigid.js';
import { castLayer, castManyLayer, unitLayer } from './battle/host.js';

const camera = () => { const eye = new T.PerspectiveCamera(60, 1, .1, 500); eye.position.set(0, 0, 20); eye.layers.enable(unitLayer); eye.updateMatrixWorld(); return eye; };
const shape = size => { const box = new T.BoxGeometry(size, size, size); box.computeBoundingSphere(); return box; };
function part(geometry, material, x = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.layers.set(unitLayer); mesh.position.x = x; mesh.updateMatrixWorld();
  return mesh;
}

test('이어 붙인 도형은 제 구간의 같은 삼각형을 가리킨다', () => {
  const list = [shape(1), shape(2), shape(3)], before = list.map(({ index, attributes: { position } }) => Array.from(index.array, i => [position.getX(i), position.getY(i), position.getZ(i)]));
  const [share] = shareGeometries(list);
  list.forEach((geometry, i) => {
    const { start, count } = geometry.drawRange, { index, attributes: { position } } = geometry;
    assert.equal(geometry.userData.rigid, share);
    assert.deepEqual(Array.from(index.array.subarray(start, start + count), at => [position.getX(at), position.getY(at), position.getZ(at)]), before[i]);
  });
});

test('짜임이 다른 도형은 따로 잇고 하나뿐이면 그대로 둔다', () => {
  const bare = shape(1); bare.deleteAttribute('uv');
  const list = [shape(1), shape(1), bare];
  assert.equal(shareGeometries(list).length, 1);
  assert.equal(bare.userData.rigid, undefined);
});

test('같은 재질의 부품은 한 묶음이 되고 자리는 부품마다 다르다', () => {
  const list = [shape(1), shape(2)], [share] = shareGeometries(list), paint = new T.MeshStandardMaterial(), other = new T.MeshStandardMaterial();
  admitRigid(paint);
  const set = rigidSet(4, [unitLayer]), group = new T.Group();
  group.add(part(list[0], paint, 1), part(list[1], paint, -2), part(list[0], other, 0));
  set.gather([group], camera());
  assert.equal(set.packed.length, 1);
  assert.equal(set.single.length, 1);
  const [batch] = set.packed;
  assert.equal(batch._multiDrawCount, 2);
  assert.deepEqual([...batch._multiDrawStarts.slice(0, 2)], [0, 36 * share.index.array.BYTES_PER_ELEMENT]);
  assert.deepEqual([12, 28].map(at => batch._matricesTexture.image.data[at]), [1, -2]);
});

test('숨긴 것, 화면 밖, 뒤집힌 것, 투명한 것을 가린다', () => {
  const list = [shape(1), shape(2)]; shareGeometries(list);
  const paint = new T.MeshStandardMaterial(); admitRigid(paint);
  assert.equal(admitRigid(new T.MeshStandardMaterial({ transparent: true })), undefined);
  const set = rigidSet(4, [unitLayer]), hidden = new T.Group(), away = part(list[0], paint, 900), mirrored = part(list[0], paint);
  hidden.visible = false; hidden.add(part(list[0], paint));
  mirrored.scale.x = -1; mirrored.updateMatrixWorld();
  set.gather([hidden, away, mirrored], camera());
  assert.equal(set.packed.length, 0);
  assert.deepEqual(set.single, [mirrored]);
});

test('예순네 개를 넘으면 묶음을 하나 더 쓰고, 묶음이 모자라면 제 메시로 그린다', () => {
  const list = [shape(1), shape(2)]; shareGeometries(list);
  const paint = new T.MeshStandardMaterial(); admitRigid(paint);
  const meshes = Array.from({ length: 200 }, (_, i) => part(list[i % 2], paint, i % 5)), set = rigidSet(2, [unitLayer]);
  set.gather(meshes, camera());
  assert.deepEqual(set.packed.map(batch => batch._multiDrawCount), [64, 64]);
  assert.equal(set.single.length, 72);
  assert.deepEqual(set.packed[0]._matricesTexture.updateRanges, [{ start: 0, count: 1024 }, { start: 1024, count: 1024 }]);
  set.gather(meshes.slice(0, 3), camera());
  assert.deepEqual(set.counts(), { batches: 1, parts: 3, single: 0, many: 0 });
});

test('재질이 둘인 잔해는 재질마다 제 구간을 그린다', () => {
  const list = [shape(1), shape(2)];
  for (const geometry of list) { geometry.clearGroups(); geometry.addGroup(0, 12, 0); geometry.addGroup(12, 24, 1); }
  shareGeometries(list);
  const paints = [new T.MeshStandardMaterial(), new T.MeshStandardMaterial()]; paints.forEach(admitRigid);
  const set = rigidSet(4, [unitLayer]);
  set.gather([part(list[1], paints)], camera());
  assert.deepEqual(set.packed.map(batch => [batch._multiDrawStarts[0] / 2, batch._multiDrawCounts[0]]), [[36, 12], [48, 24]]);
});

test('그림자는 재질을 가리지 않고 묶고 인스턴스 메시를 따로 담는다', () => {
  const list = [shape(1), shape(2)]; shareGeometries(list);
  const set = rigidSet(4, [castLayer, castManyLayer], { depth: true }), a = part(list[0], new T.MeshBasicMaterial()), b = part(list[1], new T.MeshStandardMaterial()), many = new T.InstancedMesh(shape(1), new T.MeshStandardMaterial(), 1);
  a.layers.enable(castLayer); b.layers.enable(castLayer); many.layers.set(castManyLayer);
  set.gather([a, b, many], camera());
  assert.equal(set.packed.length, 1);
  assert.deepEqual(set.many, [many]);
});

test('그리는 동안만 목록을 바꾸고 전투 층을 보지 않는 그림에는 전투 물체를 주지 않는다', () => {
  const list = [shape(1), shape(2)]; shareGeometries(list);
  const paint = new T.MeshStandardMaterial(); admitRigid(paint);
  const scene = new T.Scene(), battle = new T.Group(), eye = camera(), mirror = camera(); mirror.layers.disable(unitLayer);
  scene.add(battle); battle.add(part(list[0], paint), part(list[1], paint));
  const real = battle.children, rigid = rigidScene(scene, battle);
  scene.onBeforeRender(null, scene, eye);
  assert.equal(battle.children.length, 1);
  assert.ok(battle.children[0].isBatchedMesh);
  assert.equal(rigid.children(), real);
  scene.onAfterRender(null, scene, eye);
  assert.equal(battle.children, real);
  scene.onBeforeRender(null, scene, mirror);
  assert.equal(battle.children.length, 0);
  scene.onAfterRender(null, scene, mirror);
  assert.equal(battle.children, real);
  scene.onBeforeRender(null, scene, eye);
  rigid.restore();
  assert.equal(battle.children, real);
});

// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해) · [가려진 면을 칠하지 않는다](../../design/RENDERING-STRATEGY-CANON.md#가려진-면을-칠하지-않는다)
// cover.skip 을 켜면 옅어질 수 없는 자리의 절단 조각과 남은 벽만 버리는 명령이 없는 쌍둥이로 간다. 보내는 삼각형은 켜나 끄나 같다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, BoxGeometry, BufferAttribute, BufferGeometry, Frustum, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Sphere, Vector3 } from 'three';
import { parting, ruinWalls, wallIndices } from './battle/ruin-walls.js';
import { openCoverSkip } from './cheat/gate/cover-skip.js';
import { clashes, switchOf } from './cheat/parts/kinds.js';
import { solidOf } from './world-real/cover-split.js';
import { cameraOcclusion } from './world-real/occlusion.js';

function yard(t) {
  const facade = new MeshStandardMaterial(), cover = cameraOcclusion(new MeshStandardMaterial(), new Set([facade])), camera = new PerspectiveCamera(), sent = [], counts = { n: 0 }, info = { render: { frame: 1 } };
  const renderer = { info, renderBufferDirect(_camera, _from, _geometry, material) { sent.push({ material, color: material.colorWrite, depth: material.depthWrite }); } }, plain = renderer.renderBufferDirect;
  camera.position.set(0, 3, 0); camera.lookAt(10, 0, 0); camera.updateMatrixWorld(true);
  const skip = openCoverSkip({ renderer, count: () => counts.n++ });
  t.after(() => { skip.close(); assert.equal(renderer.renderBufferDirect, plain); assert.deepEqual([parting.touches, parting.solid], [undefined, undefined]); });
  const piece = (x, material = facade) => {
    const mesh = new Mesh(new BoxGeometry(2, 6, 2), material);
    mesh.geometry.userData.cutSlot = true;
    mesh.position.x = x; mesh.updateMatrixWorld();
    return mesh;
  };
  const send = (mesh, material = mesh.material, from = {}, group = null) => { const at = sent.length; renderer.renderBufferDirect(camera, from, mesh.geometry, material, mesh, group); return sent.slice(at); };
  /** 카메라에서 `aim` 까지의 시선을 새로 적는다. */
  let clock = 0;
  const look = (aim = new Vector3(10, 0, 0)) => { cover.frame(camera, aim, clock += 10, aim, () => []); info.render.frame++; };
  return { facade, cover, camera, skip, piece, send, look, counts };
}

test('켜면 시선에서 떨어진 조각만 쌍둥이로 보내고, 시선에 걸친 조각과 그림자는 원래 재질이다. 끄면 모두 원래 재질이다', t => {
  const { facade, skip, piece, send, look, counts } = yard(t), near = piece(5), away = piece(300), whole = piece(300);
  delete whole.geometry.userData.cutSlot;
  look();
  assert.equal(skip.has(), true);
  assert.equal(send(away)[0].material === facade, true);
  const back = skip.start();
  assert.deepEqual([near, away, whole].map(mesh => send(mesh)[0].material === facade), [true, false, true]);
  assert.equal(send(away)[0].material === solidOf(facade), true);
  assert.equal(counts.n, 2);
  assert.equal(send(away, facade, null)[0].material === facade, true, '그림자');
  // 시선이 옮겨 가면 같은 조각이 원래 재질로 돌아온다.
  look(new Vector3(400, 0, 0));
  assert.equal(send(away)[0].material === facade, true);
  back();
  look();
  assert.equal(send(away)[0].material === facade, true);
});
test('쌍둥이가 없는 재질의 조각은 건드리지 않는다', t => {
  const { skip, piece, send, look } = yard(t), clear = new MeshStandardMaterial({ transparent: true }), mesh = piece(300, clear);
  look(); skip.start()();
  const back = skip.start();
  assert.equal(send(mesh)[0].material === clear, true);
  back();
});
test('켜기 전에 색도 깊이도 적지 않고 한 번만 그려 셰이더를 엮는다', t => {
  const { facade, skip, piece, send, look } = yard(t), mesh = piece(300);
  look(); skip.ready();
  const first = send(mesh), again = send(mesh);
  assert.deepEqual(first.map(({ material, color, depth }) => [material === facade, color, depth]), [[false, false, false], [true, true, true]]);
  assert.equal(again.length, 1);
  assert.deepEqual([solidOf(facade).colorWrite, solidOf(facade).depthWrite], [true, true]);
});

function rubble(t) {
  const at = yard(t), shape = new BufferGeometry(), depth = new BufferGeometry(), n = wallIndices / 2;
  for (const [name, size, Kind] of [['position', 3, Float32Array], ['normal', 4, Int8Array], ['uv', 2, Float32Array], ['rim', 3, Float32Array], ['skin', 4, Uint8Array], ['tint', 4, Uint8Array], ['trim', 4, Uint8Array], ['coverOwner', 1, Uint16Array]]) shape.setAttribute(name, new BufferAttribute(new Kind(n * size), size));
  shape.boundingSphere = depth.boundingSphere = new Sphere();
  for (const geometry of [shape, depth]) geometry.setIndex(new BufferAttribute(new Uint32Array(wallIndices), 1));
  const other = new MeshStandardMaterial(); at.cover.prepare([other]);
  const bank = ruinWalls(new Mesh(shape, [at.facade, other]), new Mesh(depth, at.facade), () => true, () => ({ bounds: new Box3(), ball: new Sphere() }));
  const stand = (x, material) => {
    // 창 한 칸의 두 삼각형 넷. 윗점이 -1e4 가 아니면 모두 그린다.
    const owner = { cuts: [] }, position = new Float32Array(36);
    for (let i = 0; i < 12; i++) { position[i * 3] = x; position[i * 3 + 1] = i % 3; position[i * 3 + 2] = i % 2 * 2.4; }
    bank.put({ x, baseY: 0, z: 0, tile: {}, id: 'b' + x }, owner, { count: 12, first: 0, position, normal: new Float32Array(48), rim: new Float32Array(36), uv: new Float32Array(24) }, material);
    return owner;
  };
  bank.opened();
  const frustum = new Frustum(), wide = new Matrix4().makeOrthographic(-1000, 1000, 1000, -1000, -1000, 1000);
  frustum.setFromProjectionMatrix(wide);
  /** 화면에 보낼 묶음: 재질과 삼각형. */
  const drawn = () => { bank.front.intersectsFrustum(frustum); return shape.groups.map(({ materialIndex, start, count }) => ({ material: bank.front.material[materialIndex], corners: [...shape.index.array.subarray(start, start + count)] })); };
  return { ...at, bank, stand, other, drawn };
}
test('땅에 남은 벽은 칸마다 갈라, 시선에 걸친 칸만 원래 재질의 묶음에 남는다', t => {
  const { facade, other, bank, stand, drawn, skip, look, send, counts } = rubble(t);
  stand(5, facade); stand(300, facade); stand(320, other);
  look();
  const before = drawn(), all = list => list.flatMap(({ corners }) => corners).toSorted((a, b) => a - b);
  assert.deepEqual(before.map(({ material }) => material === facade ? 'a' : material === other ? 'b' : '?'), ['a', 'b']);
  const back = skip.start(), after = drawn();
  assert.deepEqual(after.map(({ material }) => [facade, solidOf(facade), solidOf(other)].indexOf(material)), [0, 1, 2]);
  assert.deepEqual(all(after), all(before), '보내는 삼각형은 같다');
  assert.equal(after[0].corners.length, before[0].corners.length / 2);
  for (const { material } of after) assert.equal(send(bank.front, material, {}, {})[0].material === material, true);
  assert.equal(counts.n, 2);
  // 바뀐 것이 없는 장에는 색인을 다시 쓰지 않는다.
  const { version } = bank.front.geometry.index;
  drawn();
  assert.equal(bank.front.geometry.index.version, version);
  // 시선이 옮겨 가면 다시 가르고, 끄면 처음의 묶음과 같다.
  look(new Vector3(400, 0, 0));
  assert.deepEqual(drawn().map(({ material }) => material === facade || material === other), [true, true]);
  look(); drawn(); back();
  assert.deepEqual(drawn().map(({ corners }) => corners), before.map(({ corners }) => corners));
});
test('목록에 있고 가림이나 남은 벽을 통째로 끄는 스위치와는 함께 켤 수 없다', () => {
  assert.deepEqual(switchOf('cover.skip').acts, ['coverSkip']);
  for (const other of ['3', '9', '9.ruins']) assert.equal(clashes([other, 'cover.skip']).length, 1, other);
});

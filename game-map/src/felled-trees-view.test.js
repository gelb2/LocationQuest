// 정본: [나무 수와 비용](../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Color, Frustum, Matrix4, MeshStandardMaterial, PerspectiveCamera, Quaternion, ShaderLib, Sphere, Texture, Vector3 } from 'three';

globalThis.location = { search: '?battle&seed=3' };
globalThis.matchMedia = () => ({ matches: true });
const { felledView } = await import('./battle/felled-trees-view.js');
const { scene } = await import('./battle/scene.js');
const { drawRules } = await import('./shared/draw-rules.js');
const { felledPicture, treeMode } = await import('./world-real/vegetation.js');
const { skeletons } = await import('./world-real/tree-model.js');
const { sceneLifetime } = await import('./webgl-resources.js');
delete globalThis.location;
const { felledTree: rule } = drawRules({ battle: true, touch: true }), edge = rule.lod.m[0];

function random(seed) { return () => (seed = seed * 16807 % 2147483647) / 2147483647; }
const up = new Vector3(0, 1, 0);
/** 사방으로 쓰러진 나무들. 전투와 같은 값을 갖는다(battle/felled-trees.js). */
function felledIn(count, wide, seed = 3) {
  const next = random(seed);
  return Array.from({ length: count }, () => {
    const x = (next() - .5) * wide, z = (next() - .5) * wide, height = 8 + next() * 5, spread = 3 + next() * 2, lean = next() * 6.28;
    const turn = new Quaternion().setFromAxisAngle(new Vector3(Math.sin(lean), 0, Math.cos(lean)), 1.46).multiply(new Quaternion().setFromAxisAngle(up, next() * 6));
    const at = new Matrix4().compose(new Vector3(x, 20, z), turn, new Vector3(spread, height, spread)).toArray(new Float32Array(16));
    return { x, y: 20, z, height, spread, kind: Math.floor(next() * 6), at, color: new Color(next(), next(), next()), kept: true, near: false, fade: 0, time: undefined };
  });
}
function open(t, most = 480) {
  const lifetime = sceneLifetime(), before = new Set(scene.children), box = new BoxGeometry(), some = () => skeletons.map(() => new MeshStandardMaterial());
  const view = felledView(lifetime, { most, room: 96 }), own = scene.children.filter(mesh => !before.has(mesh)), kit = { models: skeletons.map(() => ({ wood: box, leaves: box })), barks: some(), leaves: some(), felled: new MeshStandardMaterial() };
  t.after(() => { lifetime.close(); assert.deepEqual(scene.children.filter(mesh => !before.has(mesh)), []); });
  view.plant(kit);
  const named = name => own.filter(mesh => mesh.name === name);
  return { view, trunks: named('Felled tree trunks'), crowns: named('Felled tree crowns'), card: named('Impostor felledTree')[0] };
}
function eyeAt(x, y, z, yaw, pitch = .2) {
  const camera = new PerspectiveCamera(44, 1440 / 663, .8, 4000);
  camera.rotation.order = 'YXZ'; camera.position.set(x, y, z); camera.rotation.set(-pitch, yaw, 0); camera.updateMatrixWorld();
  return camera;
}
const sent = (mesh, camera) => { mesh.onBeforeRender(null, null, camera); const { count } = mesh; mesh.onAfterRender(); return count; };
/** 메시에 담긴 나무와 그 몫, 자리 번호. */
const held = (list, mesh) => Array.from({ length: mesh.count }, (_, i) => [list.find(({ at }) => at[12] === mesh.instanceMatrix.array[i * 16 + 12] && at[14] === mesh.instanceMatrix.array[i * 16 + 14]), mesh.geometry.attributes.lodDither.array[i], i]);

test('화면에 드는 쓰러진 나무는 모형과 임포스터의 몫을 더해 늘 하나다', t => {
  const { view, trunks, crowns, card } = open(t), trees = felledIn(300, 260), centre = new Vector3(), sight = new Frustum(), color = new Color();
  let mixed = 0;
  view.moved();
  for (let turn = 0; turn < 200; turn++) {
    const camera = eyeAt(turn - 100, 34, Math.sin(turn / 20) * 30, turn / 30), models = new Map(), cards = new Map();
    view.show(trees, camera, turn / 30);
    sight.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    trunks.forEach((mesh, kind) => {
      assert.equal(mesh.count, crowns[kind].count);
      for (const [tree, cover, slot] of held(trees, mesh)) {
        assert.equal(tree.kind, kind);
        models.set(tree, cover);
        color.fromArray(crowns[kind].instanceColor.array, slot * 3);
        assert.ok(Math.abs(color.r - tree.color.r) + Math.abs(color.g - tree.color.g) + Math.abs(color.b - tree.color.b) < 1e-6);
      }
    });
    for (const [tree, cover, slot] of held(trees, card)) { cards.set(tree, cover); assert.equal(card.geometry.attributes.treeKind.array[slot], tree.kind); }
    for (const tree of trees) {
      centre.set(tree.at[12] + tree.at[4] / 2, tree.at[13] + tree.at[5] / 2, tree.at[14] + tree.at[6] / 2);
      const away = centre.distanceTo(camera.position), drawn = models.has(tree) || cards.has(tree);
      if (away < rule.end.m && sight.containsPoint(centre)) assert.ok(drawn, `${away.toFixed()}m 나무가 빠졌다`);
      if (!drawn) continue;
      // 모형은 1 + 몫, 임포스터는 -1 - 몫을 적어 화면의 같은 점을 서로 반대로 고른다.
      const share = models.has(tree) ? models.get(tree) - 1 : 0;
      assert.ok(Math.abs(share - (cards.has(tree) ? -1 - cards.get(tree) : 1)) < 1e-6, `모형의 몫 ${share}`);
      if (share > 0 && share < 1) mixed++;
      for (const [mesh, has] of [[trunks[tree.kind], models], [card, cards]]) if (has.has(tree)) {
        assert.ok(mesh.boundingSphere.center.distanceTo(centre) + tree.height * .53 + tree.spread * 1.14 <= mesh.boundingSphere.radius + 1e-6, '묶음의 경계가 나무를 감싼다');
      }
    }
    for (const mesh of [...trunks, ...crowns, card]) { assert.equal(mesh.frustumCulled, true); if (mesh.count) assert.equal(sent(mesh, camera), mesh.count); }
  }
  assert.ok(mixed > 20, `바뀌는 중인 나무 ${mixed}`);
});

test('카메라와 나무가 그대로이면 다시 올리지 않고, 끝 밖의 나무는 담지 않는다', t => {
  const { view, trunks, card } = open(t), trees = felledIn(40, 60), camera = eyeAt(0, 40, 160, 0);
  view.moved();
  view.show(trees, camera, 0);
  assert.equal(card.count, 40);
  const { version } = card.instanceMatrix;
  for (let i = 1; i < 9; i++) view.show(trees, camera, i);
  assert.equal(card.instanceMatrix.version, version);
  view.show(trees, eyeAt(0, 40, 30, 0, .6), 10);
  view.show(trees, eyeAt(0, 40, 30, 0, .6), 11);
  assert.ok(trunks.some(({ count }) => count) && edge < 60);
  view.show(trees, eyeAt(0, 40, rule.end.m + 60, 0), 12);
  assert.equal(card.count, 0);
  assert.equal(card.visible, false);
});

test('탐색에서는 두 벌로 모두 담아 셰이더가 거리로 가르고, 멀리서는 모형을 보내지 않는다', t => {
  const { view, trunks, card } = open(t), trees = felledIn(60, 40);
  view.moved();
  view.show(trees);
  assert.equal(card.count, 60);
  assert.equal(trunks.reduce((sum, { count }) => sum + count, 0), 60);
  assert.ok(trunks.flatMap(mesh => held(trees, mesh)).every(([, cover]) => cover === 0) && held(trees, card).every(([, cover]) => cover === -1));
  const near = eyeAt(0, 30, 30, 0), away = eyeAt(0, 30, 200, 0);
  for (const mesh of trunks) { assert.equal(sent(mesh, near), mesh.count); assert.equal(sent(mesh, away), 0); }
  assert.equal(sent(card, away), 60);
  // 로딩에서 한 번 그려 보는 카메라에는 그대로 보낸다.
  away.userData.flightPreparation = true;
  assert.equal(sent(trunks[0], away), trunks[0].count);
});

test('임포스터의 재질은 선 나무의 그림과 따로 엮고, 줄기의 방향으로 눕힌다', () => {
  const material = felledPicture(new Texture()), { vertexShader, fragmentShader } = ShaderLib.standard, shader = { vertexShader, fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader);
  assert.equal(material.customProgramCacheKey(), 'felled-tree-pictures|instance-dither');
  for (const source of [shader.vertexShader, shader.fragmentShader]) {
    assert.equal(source.match(/varying vec2 treeAlong;/g)?.length, 1);
    assert.doesNotMatch(source, /undefined|\[object|NaN/);
  }
  assert.match(shader.vertexShader, /attribute float lodDither;/);
  assert.doesNotMatch(shader.vertexShader, /#include <project_vertex>/);
  assert.match(shader.fragmentShader, /dome = vec2\(treeAlong\.y, -treeAlong\.x\) \* dome\.x \+ treeAlong \* dome\.y;/);
  assert.equal(shader.uniforms.treeTankLOD, treeMode);
});

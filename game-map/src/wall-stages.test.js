import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { chooseSpans, spanSender } from './world-real/part-spans.js';
import { openStages, stageAt, stageHold } from './world-real/stage-pick.js';
import { sameStages, stagesOf, staged, withStages } from './world-real/stage-paint.js';
import { patchMaterial } from './world-real/lod.js';
import { drawRules, pixelScale } from './shared/draw-rules.js';
import { detailLayer } from './world-real/detail-range/names.js';
import { resetRing, setRing } from './world-real/stand-ring.js';

const height = 663;
function eye() {
  const camera = new THREE.PerspectiveCamera(44, 1440 / height, .5, 5000);
  camera.updateMatrixWorld(true);
  return camera;
}
const camera = eye(), scale = pixelScale(camera, height), battle = { battle: true, touch: true }, one = () => ({ count: 1 });
const frame = () => openStages(camera, height, battle);
const { wall } = drawRules(battle), lod = scale / wall.edges[0].px, picture = scale / wall.edges[1].px;

test('벽은 1m가 19.5화소보다 작으면 LOD, 13.7화소보다 작으면 임포스터로 그린다', () => {
  assert.ok(Math.abs(lod - 42) < .2 && Math.abs(picture - 60) < .2);
  for (const [metres, level] of [[5, 0], [lod - 1, 0], [lod + 1, 1], [picture - 1, 1], [picture + 1, 2], [900, 2]]) {
    frame(0);
    assert.equal(stageAt(one(), wall, 0, metres, camera, scale, 64), level, `${metres}m`);
  }
});

test('자리를 넘은 칸은 여유를 지나면 그 장에 바로 바뀌고, 여유 안에서는 바뀌지 않는다', () => {
  const spans = one(), at = metres => { frame(); return stageAt(spans, wall, 0, metres, camera, scale, 64); };
  assert.deepEqual([picture - 2, picture + 2, picture * 1.1, picture + 2, picture - 2].map(at), [1, 1, 2, 2, 2], '나갈 때와 돌아올 때의 여유');
  assert.equal(at(lod * .8), 0);
});

test('앞 장에 없던 칸과 다른 카메라의 그림은 섞지 않고 바로 고른다', () => {
  const spans = one(), other = eye();
  frame(10);
  assert.equal(stageAt(spans, wall, 0, 20, camera, scale, 64), 0);
  assert.equal(stageAt(spans, wall, 0, 200, other, scale, 64), 2);
  frame(10.02); frame(10.04);
  assert.equal(stageAt(spans, wall, 0, 200, camera, scale, 64), 2);
  stageHold.level = 0;
  try { assert.equal(stageAt(spans, wall, 0, 200, camera, scale, 64), 0); } finally { stageHold.level = undefined; }
});

const text = { vertexShader: 'void main() {}', fragmentShader: 'void main() {\n#include <alphatest_fragment>\n}' };
function painted() {
  const source = staged(new THREE.MeshStandardMaterial({ color: '#808080' }), 'wall', (shader, stage) => { shader.fragmentShader = `// far ${stage}\n#include <alphatest_fragment>`; });
  patchMaterial(source, 'reach', shader => { shader.fragmentShader += '\n// reach'; });
  patchMaterial(source, 'battle-cover', shader => { shader.fragmentShader += '\n// cover discard;'; });
  return source;
}
const written = material => { const shader = { uniforms: {}, ...text }; material.onBeforeCompile(shader); return shader; };

test('머무는 단계의 재질에는 버리는 명령이 없고, 옅어지는 칸의 재질에만 있다', () => {
  const source = painted(), set = stagesOf(source);
  for (const level of [1, 2]) {
    const whole = written(set.pick(level, false)).fragmentShader;
    assert.match(whole, new RegExp(`far ${level}`));
    assert.match(whole, /reach/);
    assert.doesNotMatch(whole, /discard/);
    assert.match(written(set.pick(level, true)).fragmentShader, /cover discard/);
  }
  assert.doesNotMatch(written(source).fragmentShader, /far/, '가까운 재질은 그대로다');
});

test('멀어진 단계의 셰이더는 글이 같으면 하나고, 단계의 색은 원본을 따라간다', () => {
  const source = painted(), set = stagesOf(source), keys = set.all().map(own => own.customProgramCacheKey());
  assert.deepEqual([keys.length, new Set(keys).size], [5, 4]);
  assert.equal(set.pick(2, true).customProgramCacheKey(), set.edge.customProgramCacheKey(), '옅어지는 임포스터와 원에 걸친 임포스터만 함께 쓴다');
  assert.equal(set.all().at(-1), set.edge);
  const alike = painted(), plain = new THREE.MeshStandardMaterial();
  alike.normalMap = alike.roughnessMap = new THREE.Texture();
  assert.deepEqual(stagesOf(alike).all().map(own => own.customProgramCacheKey()), keys, '가까운 재질이 달라도 멀어진 글이 같다');
  const wide = shade => (shader, stage) => { shader.fragmentShader = `#undef USE_ROUGHNESSMAP\n// far ${stage} ${shade}`; };
  const near = staged(new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture(), map: new THREE.Texture() }), 'roof', wide(1)), other2 = staged(plain, 'roof', wide(2));
  assert.notEqual(stagesOf(near).pick(1, false).customProgramCacheKey(), stagesOf(other2).pick(1, false).customProgramCacheKey(), '적는 함수의 글이 같아도 적은 글이 다르면 갈린다');
  stagesOf(near).refresh(1);
  assert.deepEqual([stagesOf(near).pick(1, false).normalMap, stagesOf(near).pick(1, false).map, near.normalMap === null], [null, near.map, false], '멀어진 글이 읽지 않는 그림만 뺀다');
  const other = new THREE.MeshStandardMaterial();
  other.onBeforeCompile = () => 'other';
  assert.notEqual(staged(other, 'roof', () => {}).customProgramCacheKey(), staged(new THREE.MeshStandardMaterial(), 'roof', () => {}).customProgramCacheKey());
  source.color.set('#ff0000');
  source.emissiveIntensity = .4;
  set.refresh(7);
  assert.equal(set.pick(2, false).color.getHexString(), 'ff0000');
  assert.equal(set.pick(1, true).emissiveIntensity, .4);
  assert.deepEqual([set.pick(2, false).name, set.pick(2, true).name, set.edge.name, set.pick(1, false).name], ['Impostor wall', 'Impostor wall', 'Impostor wall', source.name], '장면 검사는 이 이름으로 임포스터를 센다');
  const twin = new THREE.MeshStandardMaterial();
  sameStages(twin, source);
  assert.equal(stagesOf(twin), set);
  assert.equal(stagesOf(new THREE.MeshStandardMaterial()), undefined);
  const mesh = { material: source, userData: {} }, held = [];
  withStages(mesh, () => held.push(mesh.material));
  assert.deepEqual(held.map(({ uuid }) => uuid), set.all().map(({ uuid }) => uuid));
  assert.equal(mesh.material, source);
});

/** 칸 셋(10m, 50m, 300m 앞)이 있는 벽 하나를 `spanSender` 로 보낸다. */
function sent(material) {
  const calls = [], gl = { getExtension: () => null, drawElements: (mode, count, type, offset) => calls.push([current, offset / 2, count]), drawArrays() {} };
  let current;
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, getRenderTarget: () => ({ height }), getDrawingBufferSize: v => v.set(1440, height),
    renderBufferDirect(camera, scene, geometry, own) { current = own; gl.drawElements(4, 9, 5123, 0); } };
  const geometry = new THREE.BufferGeometry(), steps = 16, places = [10, 50, 300];
  geometry.userData.spans = { count: 3, start: new Int32Array([0, 30, 60]), sizes: new Int32Array(3 * steps).fill(30), indexBytes: 2, beyond: true,
    boxes: new Float64Array(places.flatMap(z => [-2, -2, -z - 4, 2, 2, -z])) };
  const mesh = new THREE.Mesh(geometry, material), sender = spanSender(renderer);
  sender.hang(mesh);
  return { mesh, sender, draw(from = camera) { calls.length = 0; mesh.onBeforeRender(renderer, undefined, from); renderer.renderBufferDirect(from, undefined, geometry, mesh.material, mesh); mesh.onAfterRender(); return calls.map(([own, start, count]) => [own.uuid, start, count]); } };
}

test('한 메시의 칸을 거리마다 제 단계의 재질로 한 번씩 보내고, 단계가 없는 재질은 한 번에 보낸다', () => {
  const material = painted(), wallMesh = sent(material), set = stagesOf(material);
  frame(20);
  assert.deepEqual(wallMesh.draw(), [[material.uuid, 0, 30], [set.pick(1, true).uuid, 30, 30], [set.pick(2, true).uuid, 60, 30]], '쌍둥이로 나누지 않은 벽은 멀어도 옅어질 수 있다');
  const twin = new THREE.MeshStandardMaterial();
  sameStages(twin, material);
  wallMesh.mesh.material = twin;
  assert.deepEqual(wallMesh.draw(), [[twin.uuid, 0, 30], [set.pick(1, false).uuid, 30, 30], [set.pick(2, false).uuid, 60, 30]]);
  wallMesh.mesh.material = material;
  const shadow = new THREE.OrthographicCamera(-50, 50, 50, -50, .1, 1000);
  shadow.updateMatrixWorld(true);
  assert.deepEqual(wallMesh.draw(shadow), [[material.uuid, 0, 90]]);
  const plain = new THREE.MeshStandardMaterial();
  assert.deepEqual(sent(plain).draw(), [[plain.uuid, 0, 90]]);
});

test('단계의 목록을 합치면 단계 없이 고른 것과 같다', () => {
  const { mesh } = sent(painted()), { spans } = mesh.geometry.userData, lists = Array.from({ length: 4 }, () => ({ starts: new Int32Array(8), counts: new Int32Array(8) }));
  frame(30);
  chooseSpans(spans, mesh.matrixWorld, camera, height, lists[0].starts, lists[0].counts, undefined, 0, undefined, 0, { rule: wall, lists });
  assert.equal(spans.total, 90);
  assert.deepEqual(lists.slice(0, 3).map(list => list.total), [30, 30, 30]);
});

test('칸으로 나누지 않은 전용 모형은 통째로 한 단계고 한 번만 보낸다', () => {
  const material = staged(new THREE.MeshStandardMaterial(), 'landmark', () => {}), geometry = new THREE.BoxGeometry(20, 40, 20), mesh = new THREE.Mesh(geometry, material), drawn = [];
  geometry.computeBoundingSphere();
  const gl = { getExtension: () => null, drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, getRenderTarget: () => ({ height }), getDrawingBufferSize: v => v, renderBufferDirect: (_, scene, shape, own) => drawn.push(own.uuid) };
  spanSender(renderer, () => true).attach(mesh);
  const set = stagesOf(material), at = (seconds, z) => { drawn.length = 0; mesh.position.z = -z; mesh.updateMatrixWorld(true); frame(seconds); mesh.onBeforeRender(renderer, undefined, camera); renderer.renderBufferDirect(camera, undefined, geometry, material, mesh); mesh.onAfterRender(); return [...drawn]; };
  const { edges } = drawRules(battle).landmark, near = scale * 40 / edges[0].px, far = scale * 40 / edges[1].px, { radius } = geometry.boundingSphere;
  assert.deepEqual(at(40, near + radius - 5), [material.uuid]);
  assert.deepEqual(at(40.02, far + radius - 5), [set.pick(1, false).uuid]);
  frame(41);
  assert.deepEqual(at(41.1, far * 1.2 + radius), [set.pick(2, false).uuid], '한 장을 건너뛰면 바로 고른다');
});

test('조각의 벽과 땅은 원 밖의 칸을 보내지 않고, 원에 걸친 칸만 화소를 버리는 재질로 보낸다', t => {
  t.after(() => { resetRing(); camera.layers.disable(detailLayer); });
  const material = painted(), plain = new THREE.MeshStandardMaterial(), wallMesh = sent(material), land = sent(plain), set = stagesOf(material), ids = list => list.map(([, start]) => start);
  wallMesh.mesh.userData.ringed = land.mesh.userData.ringed = true;
  resetRing(); setRing(camera, 302, 560, 1); frame(60);
  assert.deepEqual(ids(wallMesh.draw()), [0, 30, 60], '먼 것을 그리지 않는 물의 거울은 원으로 자르지 않는다');
  camera.layers.enable(detailLayer);
  assert.deepEqual(wallMesh.draw().at(-1), [set.edge.uuid, 60, 30]);
  assert.match(written(set.edge).fragmentShader, /ringAway[\s\S]*discard/);
  const [near, rim] = land.draw();
  assert.deepEqual([near[0], near[1], near[2], rim[1]], [plain.uuid, 0, 60, 60], '단계가 없는 땅도 걸친 칸만 갈린다');
  assert.notEqual(rim[0], plain.uuid);
  resetRing(); setRing(camera, 299, 560, 2);
  assert.deepEqual([ids(wallMesh.draw()), ids(land.draw())], [[0, 30], [0]]);
  wallMesh.mesh.userData.ringed = false;
  assert.deepEqual(ids(wallMesh.draw()), [0, 30, 60], '다리와 전용 모형은 원 밖에도 선다');
});

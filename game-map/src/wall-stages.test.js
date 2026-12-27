import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { chooseSpans, spanSender } from './world-real/part-spans.js';
import { openStages, stageAt, stageHold } from './world-real/stage-pick.js';
import { sameStages, stagesOf, staged, withStages } from './world-real/stage-paint.js';
import { solidOf } from './world-real/cover-split.js';
import { patchMaterial } from './world-real/lod.js';
import { drawRules, fadeSeconds, pixelScale } from './shared/draw-rules.js';

const height = 663;
function eye() {
  const camera = new THREE.PerspectiveCamera(44, 1440 / height, .5, 5000);
  camera.updateMatrixWorld(true);
  return camera;
}
const camera = eye(), scale = pixelScale(camera, height), battle = { battle: true, touch: true }, one = () => ({ count: 1 });
const frame = seconds => openStages(camera, height, seconds, battle);
const { wall } = drawRules(battle), lod = scale / wall.edges[0].px, picture = scale / wall.edges[1].px;

test('벽은 1m가 19.5화소보다 작으면 LOD, 13.7화소보다 작으면 임포스터로 그린다', () => {
  assert.ok(Math.abs(lod - 42) < .2 && Math.abs(picture - 60) < .2);
  for (const [metres, level] of [[5, 0], [lod - 1, 0], [lod + 1, 1], [picture - 1, 1], [picture + 1, 2], [900, 2]]) {
    frame(0);
    assert.equal(stageAt(one(), wall, 0, metres, camera, scale, 64), level, `${metres}m`);
  }
});

test('자리를 넘은 칸은 다음 0.25초에 두 단계를 함께 그리고, 여유 안에서는 바뀌지 않는다', () => {
  const spans = one(), at = (seconds, metres) => { frame(seconds); return stageAt(spans, wall, 0, metres, camera, scale, 64); };
  assert.equal(at(0, picture - 2), 1);
  assert.equal(at(.02, picture + 2), 1, '여유 안');
  assert.equal(at(.04, picture * 1.1), 1, '다음 창을 기다린다');
  assert.equal(at(fadeSeconds + .01, picture * 1.1), 1 + 2 * 4 + 16, 'LOD 가 나가고 임포스터가 들어온다');
  assert.equal(at(fadeSeconds * 2 - .01, picture * 1.1), 25);
  assert.equal(at(fadeSeconds * 2 + .01, picture * 1.1), 2);
  assert.equal(at(fadeSeconds * 2 + .03, picture - 2), 2, '돌아올 때의 여유');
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

test('머무는 단계의 재질에는 버리는 명령이 없고, 넘어가는 단계와 옅어지는 칸의 재질에만 있다', () => {
  const source = painted(), set = stagesOf(source);
  for (const level of [1, 2]) {
    const whole = written(set.pick(level, 0, false)).fragmentShader;
    assert.match(whole, new RegExp(`far ${level}`));
    assert.match(whole, /reach/);
    assert.doesNotMatch(whole, /discard/);
    assert.match(written(set.pick(level, 0, true)).fragmentShader, /cover discard/);
  }
  for (const way of [1, 2]) for (const level of [0, 1, 2]) {
    const shader = written(set.pick(level, way, false));
    assert.match(shader.fragmentShader, /stageShare < 1\. \? screenDither\(\) >= stageShare/);
    assert.equal(/far/.test(shader.fragmentShader), level > 0);
  }
  assert.doesNotMatch(written(source).fragmentShader, /far|stageShare/, '가까운 재질은 그대로다');
});

test('셰이더의 열쇠는 단계와 감싸기 전의 글로 갈리고, 단계의 색은 원본을 따라간다', () => {
  const source = painted(), set = stagesOf(source), keys = set.all().map(own => own.customProgramCacheKey());
  assert.equal(new Set(keys).size, 5);
  assert.equal(set.pick(2, 1).customProgramCacheKey(), set.pick(2, 2).customProgramCacheKey());
  const other = new THREE.MeshStandardMaterial();
  other.onBeforeCompile = () => 'other';
  assert.notEqual(staged(other, 'roof', () => {}).customProgramCacheKey(), staged(new THREE.MeshStandardMaterial(), 'roof', () => {}).customProgramCacheKey());
  source.color.set('#ff0000');
  source.emissiveIntensity = .4;
  set.refresh(7);
  assert.equal(set.pick(2, 0).color.getHexString(), 'ff0000');
  assert.equal(set.pick(1, 1).emissiveIntensity, .4);
  const twin = new THREE.MeshStandardMaterial();
  sameStages(twin, source);
  assert.equal(stagesOf(twin), set);
  assert.equal(stagesOf(new THREE.MeshStandardMaterial()), undefined);
  const mesh = { material: source }, held = [];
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
  assert.deepEqual(wallMesh.draw(), [[material.uuid, 0, 30], [set.pick(1, 0, true).uuid, 30, 30], [set.pick(2, 0, true).uuid, 60, 30]], '쌍둥이로 나누지 않은 벽은 멀어도 옅어질 수 있다');
  const twin = new THREE.MeshStandardMaterial();
  sameStages(twin, material);
  wallMesh.mesh.material = twin;
  assert.deepEqual(wallMesh.draw(), [[twin.uuid, 0, 30], [set.pick(1, 0, false).uuid, 30, 30], [set.pick(2, 0, false).uuid, 60, 30]]);
  wallMesh.mesh.material = material;
  const shadow = new THREE.OrthographicCamera(-50, 50, 50, -50, .1, 1000);
  shadow.updateMatrixWorld(true);
  assert.deepEqual(wallMesh.draw(shadow), [[material.uuid, 0, 90]]);
  const plain = new THREE.MeshStandardMaterial();
  assert.deepEqual(sent(plain).draw(), [[plain.uuid, 0, 90]]);
});

test('무너지는 건물의 조각은 옅어질 수 있는 곳에 걸쳤을 때만 화소를 버리는 재질로 보낸다', () => {
  const calls = [], material = new THREE.MeshStandardMaterial({ color: '#123456' });
  material.customProgramCacheKey = () => 'wall|battle-cover';
  const gl = { getExtension: () => null, drawElements() {}, drawArrays() {} }, region = { touches: (x0, y0, z0, x1) => x1 > 10 };
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, renderBufferDirect: (...sent) => calls.push(sent[3]) };
  spanSender(renderer, undefined, region);
  const geometry = new THREE.BoxGeometry(2, 2, 2), piece = new THREE.Mesh(geometry, material), scene = new THREE.Scene();
  geometry.userData.cutSlot = true;
  geometry.computeBoundingSphere();
  const paint = (x, drawn = scene, group) => { piece.position.x = x; piece.updateMatrixWorld(true); renderer.renderBufferDirect(camera, drawn, geometry, material, piece, group); return calls.pop(); };
  const solid = solidOf(material);
  frame(20);
  assert.equal(paint(0), solid);
  assert.equal(paint(20), material);
  assert.equal(paint(0, null), material, '그림자는 깊이 재질을 그대로 쓴다');
  material.color.set('#654321');
  frame(20);
  assert.equal(paint(0).color.getHexString(), '654321', '원본의 색을 장마다 따라간다');
  geometry.userData.cutSlot = false;
  assert.equal(paint(0), material, '조각이 아닌 것은 cover-split.js 가 가른다');
  assert.equal(paint(20, scene, { stage: 0, plain: true }), solid, '남은 벽은 묶음에 적힌 대로 보낸다');
  assert.equal(paint(0, scene, { stage: 0, plain: false }), material);
  const wall = painted(), set = stagesOf(wall), group = (stage, plain) => { renderer.renderBufferDirect(camera, scene, geometry, wall, piece, { stage, plain }); return calls.pop(); };
  assert.equal(group(1, true), set.pick(1, 0, false));
  assert.equal(group(1, false), set.pick(1, 0, true));
  assert.equal(group(4, false), set.pick(1, 1));
});

test('단계의 목록을 합치면 단계 없이 고른 것과 같다', () => {
  const { mesh } = sent(painted()), { spans } = mesh.geometry.userData, lists = Array.from({ length: 9 }, () => ({ starts: new Int32Array(8), counts: new Int32Array(8) }));
  frame(30);
  chooseSpans(spans, mesh.matrixWorld, camera, height, lists[0].starts, lists[0].counts, undefined, 0, undefined, 0, { rule: wall, lists });
  assert.equal(spans.total, 90);
  assert.deepEqual(lists.slice(0, 3).map(list => list.total), [30, 30, 30]);
});

test('칸으로 나누지 않은 전용 모형은 통째로 한 단계다. 넘어가는 0.25초만 두 번 보낸다', () => {
  const material = staged(new THREE.MeshStandardMaterial(), 'landmark', () => {}), geometry = new THREE.BoxGeometry(20, 40, 20), mesh = new THREE.Mesh(geometry, material), drawn = [];
  geometry.computeBoundingSphere();
  const gl = { getExtension: () => null, drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, getRenderTarget: () => ({ height }), getDrawingBufferSize: v => v, renderBufferDirect: (_, scene, shape, own) => drawn.push(own.uuid) };
  spanSender(renderer, () => true).attach(mesh);
  const set = stagesOf(material), at = (seconds, z) => { drawn.length = 0; mesh.position.z = -z; mesh.updateMatrixWorld(true); frame(seconds); mesh.onBeforeRender(renderer, undefined, camera); renderer.renderBufferDirect(camera, undefined, geometry, material, mesh); mesh.onAfterRender(); return [...drawn]; };
  const { edges } = drawRules(battle).landmark, near = scale * 40 / edges[0].px, far = scale * 40 / edges[1].px, { radius } = geometry.boundingSphere;
  assert.deepEqual(at(40, near + radius - 5), [material.uuid]);
  assert.deepEqual(at(40.02, far + radius - 5), [material.uuid], '다음 창을 기다린다');
  assert.deepEqual(at(40.27, far + radius - 5), [set.pick(0, 1).uuid, set.pick(1, 2).uuid]);
  assert.deepEqual(at(40.52, far + radius - 5), [set.pick(1, 0, false).uuid]);
  frame(41);
  assert.deepEqual(at(41.1, far * 1.2 + radius), [set.pick(2, 0, false).uuid], '한 장을 건너뛰면 바로 고른다');
});

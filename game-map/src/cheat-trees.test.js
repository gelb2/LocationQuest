// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { openFarProps, propFold } from './cheat/gate/far-props.js';
import { openRepaint, tankAt } from './cheat/gate/repaint.js';
import { treeCard, treeFar, treeFold, treeHalf } from './cheat/gate/tree-acts.js';
import { clashes } from './cheat/parts/kinds.js';
import { detailLayer } from './world-real/detail-range/names.js';
import { squareSteps } from './world-real/detail-range/squares.js';
import { spanSender } from './world-real/part-spans.js';
import { drain } from './world-real/steps.js';

const paper = new Proxy({}, { get: (_, key) => key === 'getImageData' ? (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) };
const { makeTrees } = await import('./world-real/vegetation.js');

/** 게임이 심은 나무의 메시. 그림을 굽는 그리개는 부르기만 받는다. */
function planted() {
  const gl = { getExtension: () => null, drawElements() {}, drawArrays() {} };
  const renderer = new Proxy({ shadowMap: {}, toneMapping: 0, autoClear: true, info: { update() {} }, getContext: () => gl, getDrawingBufferSize: size => size.set(1440, 663) }, { get: (own, key) => own[key] ?? (() => null), set: (own, key, value) => { own[key] = value; return true; } }), group = new THREE.Group();
  const trees = makeTrees(group, renderer, [0, 1].map(i => ({ x: i * 90, y: 0, z: 0, spread: 4, height: 9, turn: 0, variant: i, tint: '#fff' })));
  const of = name => group.children.find(mesh => mesh.name === name);
  return { trees, far: of('Distant trees'), leaves: of('Near trees'), trunk: of('Near tree trunks') };
}
const compiled = material => { const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader }; material.onBeforeCompile(shader, {}); return shader; };
const main = text => text.slice(text.indexOf('void main()')), lastLines = text => main(text).trimEnd().split('\n').slice(-3).join('\n');
const { trees, far, leaves, trunk } = planted();

test('모형으로 바뀐 나무의 그림은 게임이 화소를 모두 버리는 값에서만 접는다', () => {
  const own = compiled(far.material), next = treeFold.vertex(own.vertexShader);
  // 게임의 화소 셰이더: 옅기가 음수이고 -옅기-1 보다 점묘가 작으면 버린다. 점묘는 1보다 작으므로 -2면 모두 버린다.
  assert.ok(own.fragmentShader.includes('if (lodCover < 0. && screenDither() < -lodCover - 1.) discard;'));
  assert.ok(own.fragmentShader.indexOf('texture2D(treePictures') < own.fragmentShader.indexOf('screenDither() < -lodCover'), '버리기 전에 그림을 읽는다');
  assert.ok(lastLines(next).includes('if (lodCover <= -2.) gl_Position = vec4(2., 2., 2., 1.);'));
  assert.equal(next.replace('if (lodCover <= -2.) gl_Position = vec4(2., 2., 2., 1.);\n', ''), own.vertexShader);
  assert.equal(treeFold.vertex('void main() {}'), undefined);
  // 전차에서 0m와 90m의 두 그루. 모형이 자리를 다 넘겨받으면 게임이 꼭 -2를 적는다.
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 5, 20); camera.updateMatrixWorld();
  for (let time = 0; time < 4; time += .1) trees.update(camera, time, new THREE.Vector3(0, 0, time / 10), time);
  assert.deepEqual([...far.geometry.attributes.lodDither.array], [-2, -2, -2, -2, -1, -1, -1, -1]);
});
test('절반 거리에서는 모형을 접고 그 자리의 그림을 모두 보인다', () => {
  const picture = treeHalf.vertex(compiled(far.material).vertexShader), models = [leaves, trunk].map(mesh => treeHalf.vertex(compiled(mesh.material).vertexShader));
  assert.match(lastLines(picture), /cheatTank\.xz\) >= (?:21\.0|28\.5)\) lodCover = -1\.;/);
  for (const text of models) { assert.match(lastLines(text), /cheatTank\.xz\) >= (?:21\.0|28\.5)\) gl_Position = /); assert.equal(text.split('uniform vec3 cheatTank;').length, 2); }
  assert.match(lastLines(treeCard.vertex(compiled(far.material).vertexShader)), />= 0\.0\) lodCover = -1\.;/);
  // 게임은 모형이 다 나타난 나무의 그림을 접는다. 모형을 보내지 않는 자리에서는 펴야 나무가 사라지지 않는다.
  assert.match(main(treeCard.vertex(compiled(far.material).vertexShader)), /lodDither <= -2\. && distance\(.*cheatTank\.xz\) < 0\.0\) gl_Position/);
  // 접는 일과 함께 켜면 옅기를 고친 뒤에 접는다.
  const both = treeFold.vertex(picture);
  assert.ok(both.indexOf('lodCover = -1.;') < both.indexOf('lodCover <= -2.'));
});
test('먼 나무의 그림은 네 번 대신 한 번 읽고, 가까운 나무는 게임의 식을 그대로 쓴다', () => {
  const own = compiled(far.material), text = treeFar.edit(own.fragmentShader), vertex = treeFar.vertex(own.vertexShader);
  const [, one] = /if \(treeFlat > \.5\) crownPicture = ([^;]+);/.exec(text);
  assert.equal(one.split('texture2D(').length - 1, 1);
  assert.equal(one, 'texture2D(treePictures, vec2((column + treeUv.x) / 8., (band + floor(treeUv.z) + treeUv.y) / 18.))');
  assert.equal(text.replace(/if \(treeFlat > \.5\) .*;\n {2}else /, '').replace('varying float treeFlat;\n', ''), own.fragmentShader);
  assert.ok(vertex.startsWith('varying float treeFlat;') && lastLines(vertex).includes('treeUv.zw = '));
  assert.equal(treeFar.edit(own.fragmentShader.replace('/ 18.', '/ 18.5')), undefined);
});

/** 보낸 메시와 재질을 남기는 그리개. */
function stage(t) {
  const sent = [], counts = {}, acts = new Set(), scene = new THREE.Scene(), renderBufferDirect = (_camera, _from, _geometry, material, object) => { sent.push({ material, object }); }, renderer = { renderBufferDirect, info: { render: { frame: 1 } } };
  const paint = openRepaint({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; } }, { treeHalf, treeCard, treeFar, treeFold, propHalf: propFold(() => 'props') });
  t.after(() => paint.close());
  return { paint, counts, turn(...names) { acts.clear(); for (const name of names) acts.add(name); paint.changed(); renderer.info.render.frame++; }, send(object, material = object.material, from = scene) { renderer.renderBufferDirect({}, from, object.geometry, material, object, null); return sent.splice(0); } };
}
test('스위치마다 제 메시만 고치고, 한 장으로 그릴 때는 모형을 보내지 않는다. 그림자와 끈 뒤에는 처음과 같다', t => {
  const at = stage(t), changed = () => [far, leaves, trunk].map(mesh => { const [one] = at.send(mesh); return one ? one.material !== mesh.material : 'none'; });
  assert.deepEqual(changed(), [false, false, false]);
  for (const [name, wanted] of [['treeFold', [true, false, false]], ['treeFar', [true, false, false]], ['treeHalf', [true, true, true]], ['treeCard', [true, 'none', 'none']]]) { at.turn(name); assert.deepEqual(changed(), wanted, name); assert.ok(at.counts[name] > 0); }
  assert.equal(at.send(leaves, new THREE.MeshDepthMaterial(), null).length, 1, '그림자 지도에는 모형도 그대로 간다');
  assert.equal(at.send(far, far.customDepthMaterial, null)[0].material === far.customDepthMaterial, true);
  at.turn();
  assert.deepEqual(changed(), [false, false, false]);
  assert.deepEqual(['treeFold', 'treeFar', 'treeHalf', 'treeCard'].map(name => at.paint.has(name)), [true, true, true, true]);
});
test('치트가 한 색으로 칠하는 재질은 고치지 않아 나무 스위치가 없는 것이 되지 않는다', t => {
  const at = stage(t), plain = new THREE.MeshBasicMaterial({ name: 'lq-cheat plain' });
  at.turn('treeHalf');
  assert.equal(at.send(far, plain)[0].material === plain, true);
  assert.equal(at.paint.has('treeHalf'), true);
});
test('같은 일을 하는 나무 스위치는 함께 켤 수 없다', () => {
  assert.equal(clashes(['trees.half', 'trees.card']).length, 1);
  assert.equal(clashes(['trees.fold', 'trees.card']).length, 1);
  assert.equal(clashes(['trees.fold', 'trees.half', 'trees.far', 'props.half']).length, 0);
});

/** 20m마다 삼각형 둘을 놓은 소품을 60m 칸으로 나눠, 게임의 보내는 함수로 그린다. */
function posts(t) {
  const at = new Float32Array(41 * 18);
  for (let i = 0; i < 41; i++) for (let k = 0; k < 6; k++) at.set([i * 20 - 400 + k % 3, k & 1, k > 2 ? 1 : 0], (i * 6 + k) * 3);
  const source = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)), new THREE.MeshStandardMaterial()), camera = new THREE.OrthographicCamera(-500, 500, 500, -500, 0, 100), scene = new THREE.Scene(), out = [];
  source.name = 'Street posts'; source.layers.set(detailLayer);
  const [mesh] = drain(squareSteps(source, true)); scene.add(mesh); camera.position.y = 50; camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); scene.updateMatrixWorld();
  const gl = { getExtension: () => ({ multiDrawElementsWEBGL(_mode, sizes, _a, _type, starts, _b, n) { for (let i = 0; i < n; i++) out.push([starts[i], sizes[i]]); } }), drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {}, render: { frame: 1 } }, properties: { get: () => ({ __version: 0 }) }, getRenderTarget: () => null, getDrawingBufferSize: size => size.set(800, 600), renderBufferDirect() { gl.drawElements(4, 0, 5125, 0); } };
  const sender = spanSender(renderer); sender.attach(scene);
  const acts = new Set(), counts = {}, props = openFarProps({ renderer, acts, count: (name, n) => { counts[name] = (counts[name] ?? 0) + n; }, sorting: { ofMap: () => 'props' } });
  t.after(() => { props.close(); sender.close(); });
  /** 그린 꼭짓점들의 x 자리. */
  function draw(material = mesh.material, from = scene) {
    out.length = 0;
    mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, material, null);
    renderer.renderBufferDirect(camera, from, mesh.geometry, material, mesh, null);
    mesh.onAfterRender();
    const unit = mesh.geometry.userData.spans.indexBytes, corners = mesh.geometry.index.array;
    return out.flatMap(([start, size]) => Array.from(corners.subarray(start / unit, start / unit + size), corner => at[corner * 3])).sort((a, b) => a - b);
  }
  return { mesh, props, acts, counts, draw };
}
test('합친 소품은 112m보다 먼 칸만 보내지 않고, 게임의 잠은 그대로 둔다', t => {
  const at = posts(t), { asleep, boxes, count } = at.mesh.geometry.userData.spans, all = at.draw(), before = asleep.slice();
  assert.equal(all.length, 41 * 6);
  at.acts.add('propHalf'); at.props.changed();
  for (const x of [0, 100, 101]) {
    tankAt.value.set(x, 0, 0); at.props.frame();
    const now = at.draw(), near = Array.from({ length: count }, (_, i) => i * 6).filter(b => Math.max(boxes[b] - x, 0, x - boxes[b + 3]) < 110);
    assert.ok(now.length < all.length && now.every(spot => Math.abs(spot - x) < 112 + 62), `전차가 ${x}m`);
    for (const b of near) assert.ok(now.includes(boxes[b]), `${boxes[b]}m에서 시작하는 칸`);
    assert.deepEqual(asleep, before);
  }
  assert.ok(at.counts.propHalf > 0);
  assert.equal(at.draw(new THREE.MeshDepthMaterial(), null).length, all.length, '그림자는 그대로다');
  at.acts.clear(); at.props.changed();
  assert.deepEqual(at.draw(), all);
  tankAt.value.set(0, 0, 0);
});
test('여럿 세운 소품은 꼭짓점에서 접고, 벽 물건과 멀리 보이는 명소, 지붕은 건드리지 않는다', () => {
  const { takes, vertex } = propFold(({ name }) => name), box = (name, more) => { const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 1); mesh.name = name; mesh.layers.set(detailLayer); Object.assign(mesh.userData, more); return mesh; };
  assert.deepEqual([box('props'), box('cars', { range: [0, 120] }), box('props', { reserved: true }), box('props', { range: [190, 1e5] }), box('roofs')].map(mesh => takes(mesh.material, mesh)), [true, true, false, false, false]);
  const plain = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); plain.name = 'props'; plain.layers.set(detailLayer);
  assert.equal(takes(plain.material, plain), false);
  for (const { vertexShader } of [THREE.ShaderLib.standard, THREE.ShaderLib.basic]) assert.match(main(vertex(vertexShader)).trimEnd(), /#ifdef USE_INSTANCING\n {2}if \(distance\(.+cheatTank\.xz\) >= 112\.0\) gl_Position = vec4\(2\., 2\., 2\., 1\.\);\n#endif\n}$/);
});

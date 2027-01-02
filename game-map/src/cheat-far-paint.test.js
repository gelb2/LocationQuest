// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { cuts } from './cheat/gate/cut-acts.js';
import { fineGround } from './cheat/gate/far-ground.js';
import { farGlass, farWalls } from './cheat/gate/far-walls.js';
import { openRepaint, rewrite } from './cheat/gate/repaint.js';
import { liftPow } from './cheat/gate/wall-pow.js';
import { switchOf } from './cheat/parts/kinds.js';
import { composeTerrain } from './world-real/terrain-shader.js';

// 창 그림은 캔버스에 그리므로 빈 캔버스를 둔다. 셰이더의 글은 게임의 것 그대로다.
const paper = { scale() {}, fillRect() {}, getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) };
const { mergedSkinMaterial } = await import('./world-real/factory/facade-skin.js');
const wall = () => mergedSkinMaterial({ ids: ['a', 'b'], colorArray: null, dataArray: null, mean: [] }, new THREE.Texture());
function land(bank = false, more = {}) {
  const material = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), normalMap: new THREE.Texture() }), value = { value: null }, plan = { relief: value, reliefArea: value, texture: value, area: value, paved: value, plan: value, planTexel: value };
  return composeTerrain(material, plan, new THREE.Texture(), {}, { wet: value, bank, far: plan, ...more }), material;
}
const compiled = material => { const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader }; material.onBeforeCompile(shader, {}); return shader; };

/** 먼 화소가 지나가지 않는 묶음(`if (… < 1.) {`)을 덜어 낸 글. */
function farOnly(text) {
  for (let from; (from = text.search(/if \([^{};]*\b(?:wallFar|wallFlat|far) < 1\.\) \{/)) >= 0;) {
    let end = text.indexOf('{', from) + 1;
    for (let depth = 1; depth; end++) depth += { '{': 1, '}': -1 }[text[end]] ?? 0;
    text = text.slice(0, from) + text.slice(end);
  }
  return text;
}
/** 몫이 1로 굳은 셰이더에서 컴파일러가 지우는 묶음과 줄(`if (… plain < 1.)`)을 덜어 낸 글. */
function nearOnly(text) {
  assert.ok(text.includes('const float plain = 1.;'));
  for (let from; (from = text.search(/if \([^{};]*\bplain < 1\.\)/)) >= 0;) {
    const head = text.indexOf('< 1.)', from) + 5, line = text.indexOf(';', head) + 1, brace = text.indexOf('{', head);
    let end = line;
    if (brace >= 0 && brace < line) { end = brace + 1; for (let depth = 1; depth; end++) depth += { '{': 1, '}': -1 }[text[end]] ?? 0; }
    text = text.slice(0, from) + text.slice(end);
  }
  return text;
}
const main = text => text.slice(text.indexOf('void main()')), reads = (text, of = 'texture2D|textureGrad|planned') => (main(text).match(new RegExp(`\\b(?:${of})\\(`, 'g')) ?? []).length;

test('먼 벽은 화소마다 그림을 아홉 번 읽던 것이 세 번이 된다', () => {
  const own = compiled(wall()).fragmentShader, next = farWalls.edit(own);
  assert.deepEqual([reads(own), reads(next), reads(farOnly(next))], [9, 9, 3], '가까운 화소의 읽기는 그대로다');
  assert.equal(own.match(/discard/g)?.length, next.match(/discard/g)?.length);
});
test('먼 칸의 땅은 결과 잔디, 요철, 보도블록을 읽지 않고 길의 자리와 땅 사진은 그대로 읽는다', () => {
  for (const waterCut of [false, true]) {
    const own = compiled(land(false, { waterCut })).fragmentShader, far = nearOnly(compiled(land(false, { waterCut, plain: true })).fragmentShader);
    assert.equal(reads(own) - reads(far) >= 7, true);
    // 길의 윤곽을 선명히 하는 줄은 먼 칸의 읽기를 늘리지 않는다. 10 은 develop 의 값이다.
    assert.equal(reads(far), 10);
    for (const kept of ['terrainRelief', 'farControl', 'farPaved', 'farPlan', 'meters / 134.', 'textureGrad(map,']) assert.ok(main(far).includes(kept), kept);
    for (const gone of ['textureGrad(terrainDetail, grainAt', 'textureGrad(turfColor', 'textureGrad(turfRoughness', 'turfNormal,', 'normalMap, bumpAt']) assert.ok(!main(far).includes(gone), gone);
    assert.deepEqual(own.match(/\bdiscard\b/g), far.match(/\bdiscard\b/g), '버리는 화소는 같다');
  }
});
test('되돌리는 스위치는 가까운 칸과 먼 칸, 물가 모두 거리의 몫을 0으로 둔다', () => {
  for (const [bank, plain] of [[false, false], [false, true], [true, false]]) {
    const own = compiled(land(bank, { plain })).fragmentShader, next = fineGround.edit(own);
    assert.match(next, /float plain = 0\.;/);
    assert.equal(next.replace('float plain = 0.;', ''), own.replace(/float plain = [^;]+;/, ''));
  }
  assert.equal(fineGround.edit('void main() {}'), undefined);
});
test('먼 창은 비친 하늘을 한 번 덜 읽고, 화면에 나오는 다른 빛은 건드리지 않는다', () => {
  const next = farGlass.edit(compiled(wall()).fragmentShader), chunk = THREE.ShaderChunk.lights_fragment_maps;
  assert.equal(next.split('farRadiance(').length, 3, '정한 곳 하나와 부르는 곳 하나');
  assert.equal(next.includes('#include <lights_fragment_maps>'), false);
  const call = /farRadiance\( geometryViewDir, geometryNormal, material\.roughness, iblIrradiance, .+\) \);/.exec(next)[0];
  assert.ok(next.includes(chunk.replace('getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', () => call.replace(/^/, ''))));
});
test('글이 달라진 판에서는 아무것도 고치지 않는다', () => {
  assert.equal(farWalls.edit('void main() {}'), undefined);
  assert.equal(rewrite('a a', [['a', 'b']]), undefined);
});
test('같은 벽과 땅을 고치는 다른 스위치와 함께 켜도 저마다 제 글을 찾는다', () => {
  const text = compiled(wall()), both = farGlass.edit(farWalls.edit(text.fragmentShader)), lifted = { ...text, fragmentShader: both };
  assert.ok(both);
  assert.equal(liftPow(lifted), true);
  const ground = compiled(land()).fragmentShader, cut = cuts.cutEdge[1];
  assert.notEqual(cut(fineGround.edit(ground)), fineGround.edit(ground));
});

/** 재질은 크고 서로 이어져 있어 통째로 견주지 않고 같은 물건인지만 본다. */
const same = (list, wanted) => assert.deepEqual(list.map((each, i) => each === wanted[i]), wanted.map(() => true));
/** 보낸 재질을 남기는 그리개. 처음 보는 재질은 진짜처럼 셰이더 글을 엮는다. */
function stage(t) {
  const sent = [], counts = {}, acts = new Set(), texts = new Map(), scene = new THREE.Scene(), info = { render: { frame: 1 } };
  const renderBufferDirect = (_camera, _from, _geometry, material) => { if (!texts.has(material)) texts.set(material, compiled(material)); sent.push({ material, color: material.colorWrite, depth: material.depthWrite }); };
  const renderer = { renderBufferDirect, info };
  const paint = openRepaint({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; } }, { wallFar: farWalls, wallGlass: farGlass, groundFine: fineGround });
  t.after(() => paint.close());
  return { renderer, renderBufferDirect, paint, counts, texts, turn(...names) { acts.clear(); for (const name of names) acts.add(name); paint.changed(); info.render.frame++; }, send(material, from = scene) { renderer.renderBufferDirect({}, from, {}, material, {}, null); return sent.splice(0); } };
}
test('켜면 벽과 땅만 고친 재질로 보내고, 그림자와 다른 재질은 그대로 보낸다. 끄면 원래 재질이다', t => {
  const at = stage(t), house = wall(), ground = land(), plain = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  same([house, ground].map(each => at.send(each)[0].material), [house, ground]);
  at.turn('wallFar', 'groundFine');
  house.emissiveIntensity = .7;
  const [[{ material: farHouse }], [{ material: farLand }]] = [house, ground].map(each => at.send(each));
  assert.ok(at.texts.get(farHouse).fragmentShader.includes('wallFlat') && at.texts.get(farLand).fragmentShader.includes('float plain = 0.;'));
  same([farHouse.emissiveIntensity, farHouse.side, farLand.map, farLand.normalMap], [.7, house.side, ground.map, ground.normalMap]);
  assert.deepEqual(at.counts, { wallFar: 1, groundFine: 1 });
  same([plain, depth].map(each => at.send(each)[0].material), [plain, depth]);
  same([at.send(house, null)[0].material], [house]);
  at.turn('wallFar', 'wallGlass');
  const [{ material: two }] = at.send(house);
  assert.ok(['wallFlat', 'farRadiance'].every(word => at.texts.get(two).fragmentShader.includes(word)));
  same([at.send(ground)[0].material], [ground]);
  at.turn();
  same([house, ground].map(each => at.send(each)[0].material), [house, ground]);
  assert.equal(at.texts.get(house).fragmentShader, compiled(wall()).fragmentShader, '원래 재질의 글은 그대로다');
});
test('켜기 전에 하나씩과 모두 켠 것을 색도 깊이도 적지 않고 한 번씩 엮는다', t => {
  const at = stage(t), house = wall();
  at.paint.ready(new Set(['wallFar', 'wallGlass']));
  const first = at.send(house);
  assert.deepEqual(first.map(({ color, depth }) => [color, depth]), [[false, false], [false, false], [false, false], [true, true]]);
  same([first.at(-1).material], [house]);
  assert.equal(at.send(house).length, 1);
  at.turn('wallFar', 'wallGlass');
  const [{ material, color, depth }] = at.send(house);
  assert.deepEqual([material === first[2].material, color, depth, at.texts.size], [true, true, true, 4], '켤 때 새로 엮지 않는다');
});
test('재질을 지우면 고친 재질도 지우고, 닫으면 보내는 함수를 되돌린다', t => {
  const at = stage(t), house = wall();
  let gone = 0;
  at.turn('wallFar');
  at.send(house)[0].material.addEventListener('dispose', () => gone++);
  house.dispose();
  assert.equal(gone, 1);
  at.send(house)[0].material.addEventListener('dispose', () => gone++);
  at.paint.close();
  assert.deepEqual([gone, at.renderer.renderBufferDirect === at.renderBufferDirect], [2, true]);
  assert.deepEqual(['walls.far', 'walls.glass', 'ground.fine'].map(id => switchOf(id).acts), [['wallFar'], ['wallGlass'], ['groundFine']]);
});

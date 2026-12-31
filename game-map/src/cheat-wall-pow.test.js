import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { liftPow } from './cheat/gate/wall-pow.js';
import { switchOf } from './cheat/parts/kinds.js';

// 창 그림은 캔버스에 그리므로 빈 캔버스를 둔다. 셰이더의 글은 게임의 것 그대로다.
const paper = { scale() {}, fillRect() {}, getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => paper }) };
const { mergedSkinMaterial } = await import('./world-real/factory/facade-skin.js');
const wall = () => mergedSkinMaterial({ ids: ['a', 'b'], colorArray: null, dataArray: null, mean: [] }, new THREE.Texture());
const compiled = material => { const { vertexShader, fragmentShader } = THREE.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader }; material.onBeforeCompile(shader, {}); return shader; };

/** 보낸 재질을 남기는 그리개. 처음 보는 재질은 진짜처럼 셰이더 글을 엮는다. */
function stage() {
  const sent = [], counts = {}, acts = new Set(), texts = new Map(), scene = new THREE.Scene();
  const renderBufferDirect = (_camera, _from, _geometry, material) => { if (!texts.has(material)) texts.set(material, compiled(material)); sent.push({ material, color: material.colorWrite, depth: material.depthWrite }); };
  const renderer = { renderBufferDirect, render() {} };
  const lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene });
  const turn = (...names) => { acts.clear(); for (const name of names) acts.add(name); lean.changed(); };
  const send = (material, from = scene) => { renderer.renderBufferDirect({}, from, {}, material, {}, null); return sent.splice(0); };
  return { renderer, renderBufferDirect, lean, turn, send, texts, counts };
}

test('거듭제곱 여섯 번이 꼭짓점으로 옮겨 가고, 그 밖의 글은 한 글자도 다르지 않다', () => {
  const own = compiled(wall()), next = { ...own }, pows = text => (text.match(/pow\(v?(?:tint|trim)\.rgb \/ 255\., vec3\(2\.2\)\)/gi) ?? []).length;
  assert.deepEqual([pows(own.vertexShader), pows(own.fragmentShader)], [0, 2]);
  assert.equal(liftPow(next), true);
  assert.deepEqual([pows(next.vertexShader), pows(next.fragmentShader)], [2, 0]);
  assert.equal(next.fragmentShader.replace('? groundWall[groundKind - 1] : vTint.rgb;', '? groundWall[groundKind - 1] : pow(vTint.rgb / 255., vec3(2.2));').replace('mix(wallCol, vTrim.rgb, .45)', 'mix(wallCol, pow(vTrim.rgb / 255., vec3(2.2)), .45)'), own.fragmentShader);
  assert.match(next.vertexShader, /tint\.a\); vTrim = vec4\(.+, trim\.a\);/);
  assert.equal(next.vertexShader.match(/\bvarying\b/g).length, own.vertexShader.match(/\bvarying\b/g).length);
});
test('글이 달라진 판에서는 아무것도 고치지 않는다', () => {
  const own = compiled(wall()), other = { ...own, fragmentShader: own.fragmentShader + '\nvec3 more = vTint.rgb;' }, kept = { ...other };
  assert.equal(liftPow(other), false);
  assert.deepEqual(other, kept);
});
test('켜면 벽만 고친 재질로 보내고, 그림자와 다른 재질은 그대로 보낸다. 끄면 원래 재질이다', () => {
  const { turn, send, texts, counts } = stage(), own = wall(), plain = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  assert.equal(send(own)[0].material, own);
  turn('wallPow');
  own.emissiveIntensity = .7;
  const [{ material: twin, color, depth: writes }] = send(own);
  assert.notEqual(twin, own);
  assert.deepEqual([texts.get(twin).fragmentShader.includes('pow(vTint'), color, writes, twin.emissiveIntensity, twin.side, twin.map === own.map, counts.wallPow], [false, true, true, .7, own.side, true, 1]);
  assert.notEqual(twin.customProgramCacheKey(), own.customProgramCacheKey());
  assert.equal(send(plain)[0].material, plain);
  assert.equal(send(depth)[0].material, depth);
  assert.equal(send(own, null)[0].material, own);
  assert.equal(send(own)[0].material, twin, '재질마다 하나');
  turn();
  assert.deepEqual([send(own)[0].material === own, counts.wallPow], [true, 2]);
});
test('켜기 전에 한 번 엮을 때는 색도 깊이도 적지 않고, 켜면 모두 적는다', () => {
  const { lean, turn, send, counts } = stage(), own = wall();
  lean.ready(new Set(['wallPow']));
  const [warm, real] = send(own);
  assert.deepEqual([warm.color, warm.depth, real.material === own, real.color, counts.wallPow], [false, false, true, true, undefined]);
  assert.equal(send(own).length, 1);
  turn('wallPow');
  const [{ material, color, depth }] = send(own);
  assert.deepEqual([material === warm.material, color, depth], [true, true, true]);
});
test('재질을 지우면 쌍둥이도 지우고, 닫으면 보내는 함수를 되돌린다', () => {
  const { lean, turn, send, renderer, renderBufferDirect } = stage(), own = wall();
  let gone = 0;
  turn('wallPow');
  send(own)[0].material.addEventListener('dispose', () => gone++);
  own.dispose();
  assert.equal(gone, 1);
  send(own)[0].material.addEventListener('dispose', () => gone++);
  lean.close();
  assert.deepEqual([gone, renderer.renderBufferDirect === renderBufferDirect, switchOf('wall.pow').acts], [2, true, ['wallPow']]);
});

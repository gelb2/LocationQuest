import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { apartLevels, halveShader } from './cheat/gate/glow-mips.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { passOf, switchOf } from './cheat/parts/kinds.js';
import { makeFilm } from './world-real/film.js';

/** 진짜 화면 처리를 그림 그리개만 바꿔 돌린다. `log` 는 그린 차례의 재질과 그림, 그때 드라이버에 밉맵을 맡겼는지다. */
function stage(size = [1200, 800]) {
  const log = [], counts = {}, acts = new Set();
  let target = null;
  const renderer = {
    autoClear: true, extensions: { has: () => true }, getDrawingBufferSize: to => to.set(...size), getRenderTarget: () => target, setRenderTarget: next => { target = next; }, clear() {},
    render: from => { if (from.isMesh) log.push({ name: passOf(from.material) ?? from.material.name, material: from.material, target, size: target && [target.width, target.height], source: from.material.uniforms.source?.value, blending: from.material.blending, auto: Boolean(target?.texture.generateMipmaps && target.texture.mipmapsAutoUpdate) }); },
  };
  const plain = renderer.render, sun = new THREE.DirectionalLight(), camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene(), aim = new THREE.Vector3(0, 0, -30);
  sun.shadow.map = { depthTexture: null };
  const film = makeFilm(renderer, { sun, detail: null, river: null, riverArea: new THREE.Vector4() });
  film.resize(true);
  const lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene });
  const turn = (...names) => { acts.clear(); for (const name of names) acts.add(name); lean.changed(); };
  const frame = (more = {}) => { Object.assign(camera.userData, { mapAerial: false, mapShare: undefined }, more); film.render(scene, camera, 1, aim); return log.splice(0); };
  return { renderer, plain, film, size, lean, turn, frame, counts };
}
const names = drawn => drawn.map(({ name }) => name);

test('켜면 밉맵을 맡기지 않고 세 단계만 절반씩 직접 그려 마지막 셰이더에 준다', () => {
  const { turn, frame, counts } = stage(), before = frame();
  assert.deepEqual([names(before), before[1].auto], [['air', 'bloom', 'finish'], true]);
  turn('glowMips');
  const on = frame(), [, bloom, ...rest] = on, last = rest.pop();
  assert.deepEqual([names(on), bloom.auto], [['air', 'bloom', 'lq-cheat halve', 'lq-cheat halve', 'lq-cheat halve', 'lq-cheat glowMips'], false]);
  assert.deepEqual(rest.map(({ size }) => size), [[150, 100], [75, 50], [37, 25]], '밉맵과 같은 크기(내림)');
  assert.ok(rest.every(({ target }) => !target.texture.generateMipmaps && !target.depthBuffer && target.texture.type === bloom.target.texture.type));
  const { uniforms } = last.material;
  assert.deepEqual(['glow', 'glowHalf1', 'glowHalf2', 'glowHalf3'].map(name => uniforms[name].value), [bloom.target.texture, ...rest.map(({ target }) => target.texture)]);
  for (const [name, box] of Object.entries(before.at(-1).material.uniforms)) assert.equal(uniforms[name], box, name + ' 의 칸을 함께 쓴다');
  assert.equal(counts.glowMips, 1);
});
test('마지막 셰이더는 번짐을 읽는 곳만 바뀌고 읽는 횟수와 자리는 같다', () => {
  const { frame } = stage(), own = frame().at(-1).material.fragmentShader, next = apartLevels(own), spots = text => [...text.matchAll(/textureLod\((\w+), (.+), (?:0\.|float\(level\))\)\.rgb/g)].map(([, name, at]) => [name, at]);
  assert.equal(spots(own).length, 1);
  assert.deepEqual(spots(next).map(([name]) => name), ['glow', 'glowHalf1', 'glowHalf2', 'glowHalf3']);
  assert.ok(spots(next).every(([, at]) => at === spots(own)[0][1]));
  assert.equal(next.match(/for \(int i = 0; i < 4; i\+\+\) spread/g).length, 4, '단계마다 네 번');
  assert.match(next, /uniform sampler2D picture, air, mirror, glow, glowHalf1, glowHalf2, glowHalf3;/);
  assert.equal(apartLevels('다른 글'), '다른 글');
  // 첫 그림의 묵은 단계를 읽지 않는다.
  assert.match(halveShader, /textureLod\(source, at, 0\.\)/);
});
test('끄거나 닫으면 밉맵을 다시 맡기고 원래 재질로 그린다', () => {
  const { turn, frame, lean, renderer, plain } = stage(), before = frame();
  turn('glowMips'); frame(); turn();
  const off = frame();
  assert.deepEqual([names(off), off[1].auto, off.at(-1).material], [names(before), true, before.at(-1).material]);
  turn('glowMips'); frame(); lean.close();
  assert.equal(renderer.render, plain);
  const closed = frame();
  assert.deepEqual([names(closed), closed[1].auto], [names(before), true]);
});
test('화면의 크기가 바뀌거나 두 모습을 섞는 장도 따른다', () => {
  const { turn, frame, size, film } = stage();
  turn('glowMips'); frame();
  size[0] = 1600; film.resize(true);
  assert.deepEqual(frame()[2].size, [200, 100]);
  const mixed = frame({ mapAerial: true, mapShare: .3 }).filter(({ name }) => name === 'lq-cheat glowMips');
  assert.deepEqual(mixed.map(({ blending }) => blending), [THREE.NormalBlending, THREE.CustomBlending]);
});
test('켜기 전에 한 번 그려 엮고, 그 장의 마지막은 원래 재질이 덮는다', () => {
  const { lean, turn, frame, counts } = stage();
  lean.ready(new Set(['glowMips']));
  const first = frame();
  assert.deepEqual([names(first), first[1].auto], [['air', 'bloom', 'lq-cheat glowMips', 'finish'], true]);
  assert.deepEqual([names(frame()), counts], [['air', 'bloom', 'finish'], {}]);
  turn('glowMips');
  assert.equal(frame().at(-1).material, first[2].material, '엮어 둔 재질');
});
test('게임이 밉맵을 맡기지 않게 바뀐 판에서는 하는 일이 없고 없다고 답한다', () => {
  const { lean, turn, frame, counts } = stage(), { target } = frame()[1];
  target.texture.generateMipmaps = false;
  assert.equal(lean.has('glowMips'), true);
  turn('glowMips');
  assert.deepEqual([names(frame()).filter(name => name === 'lq-cheat halve'), counts, lean.has('glowMips')], [[], {}, false]);
  assert.deepEqual(switchOf('glow.mips').acts, ['glowMips']);
});

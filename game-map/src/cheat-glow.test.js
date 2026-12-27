import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { glowCuts, joinShader, openGlowActs } from './cheat/gate/glow-acts.js';
import { passOf } from './cheat/parts/kinds.js';
import { makeFilm } from './world-real/film.js';

/** 진짜 화면 처리를 그림 그리개만 바꿔 돌린다. `log` 는 그린 차례의 단계, 재질, 그림이다. */
function stage() {
  const log = [], counts = {}, acts = new Set(), size = [1200, 800];
  let target = null;
  const renderer = {
    autoClear: true, extensions: { has: () => true }, getDrawingBufferSize: to => to.set(...size), getRenderTarget: () => target, setRenderTarget: next => { target = next; }, clear() {},
    render: (from, _camera) => { if (from.isMesh) log.push({ pass: passOf(from.material), material: from.material, target, blending: from.material.blending, glow: from.material.uniforms.glow?.value }); },
  };
  const sun = new THREE.DirectionalLight(), camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene(), aim = new THREE.Vector3(0, 0, -30);
  sun.shadow.map = { depthTexture: null };
  const film = makeFilm(renderer, { sun, detail: null, river: null, riverArea: new THREE.Vector4() });
  film.resize(true);
  const { render } = renderer, glow = openGlowActs(renderer, acts, name => { counts[name] = (counts[name] ?? 0) + 1; });
  const frame = (more = {}) => { Object.assign(camera.userData, { mapAerial: false, mapShare: undefined }, more); film.render(scene, camera, 1, aim); return log.splice(0); };
  return { renderer, render, glow, counts, acts, size, film, frame, target: () => target };
}
const names = drawn => drawn.map(({ pass, material }) => pass ?? material.name);
/** 글에 적힌 읽기의 수. 되풀이(`for`)는 바깥부터 곱한다. */
function reads(text, picture) {
  let depth = 0, sum = 0;
  const loops = [];
  for (const line of text.split('\n')) {
    const [, times] = line.match(/for \(int \w+ = 0; \w+ < (\d+)/) ?? [], found = [...line.matchAll(new RegExp(`(?:texture2D|textureLod)\\(${picture}\\b`, 'g'))].length;
    sum += found * loops.reduce((all, { n }) => all * n, 1) * (times ? +times : 1);
    const before = depth;
    depth += line.split('{').length - line.split('}').length;
    if (times && depth > before) loops.push({ n: +times, at: before });
    while (loops.length && depth <= loops.at(-1).at) loops.pop();
  }
  return sum;
}

test('마지막 셰이더가 화소마다 읽는 횟수와 번짐을 빼거나 합친 뒤의 횟수', () => {
  const { frame } = stage(), own = frame().at(-1).material.fragmentShader, each = text => ['picture', 'depthMap', 'air', 'mirror', 'glow'].map(name => reads(text, name));
  // picture 는 가장자리 다듬기의 함수 안에 한 줄(부르는 곳은 아홉)과 그림 자체 한 번이다.
  assert.deepEqual(each(own), [2, 1, 4, 4, 16]);
  assert.equal(own.match(/\btame\(uv/g).length, 9);
  assert.deepEqual(each(glowCuts.glowGone(own)), [2, 1, 4, 4, 0]);
  assert.deepEqual(each(glowCuts.glowJoined(own)), [2, 1, 4, 4, 1]);
  assert.equal(reads(joinShader, 'levels'), 16);
  // 뺀 자리 말고는 한 글자도 다르지 않다.
  const mark = 'scene += texture2D(glow, at).rgb * glowAmount;', [head, tail] = glowCuts.glowJoined(own).split(mark);
  assert.equal(glowCuts.glowGone(own), head + tail);
  assert.ok(own.startsWith(head) && own.endsWith(tail) && own.length - head.length - tail.length < 500);
});
test('읽기만 빼면 앞의 단계는 그대로 돌고 마지막 재질만 바뀐다. 끄면 원래대로다', () => {
  const { acts, counts, frame, glow, renderer, render } = stage(), before = frame(), own = before.at(-1).material, { uniforms, defines, version, blending } = own;
  assert.deepEqual(names(before), ['air', 'bloom', 'finish']);
  acts.add('glowGone');
  const on = frame(), last = on.at(-1);
  assert.deepEqual(names(on), ['air', 'bloom', 'lq-cheat glowGone']);
  assert.deepEqual([last.material.uniforms === uniforms, last.material.defines === defines, last.material.toneMapped, last.target, counts.glowGone], [true, true, true, null, 1]);
  acts.clear();
  assert.equal(frame().at(-1).material, own);
  acts.add('glowGone'); glow.close(); acts.clear();
  assert.equal(renderer.render, render);
  assert.deepEqual([own.uniforms === uniforms, own.defines === defines, own.version, own.blending], [true, true, version, blending]);
});
test('합치면 번짐 뒤에 같은 크기의 그림에 한 번 더 그리고, 마지막 재질은 그 그림을 읽는다', () => {
  const { acts, frame, size, film, target } = stage(), own = frame().at(-1);
  acts.add('glowJoined');
  const [, bloom, join, last] = frame();
  assert.deepEqual([bloom.pass, join.material.name, last.material.name], ['bloom', 'lq-cheat join', 'lq-cheat glowJoined']);
  assert.deepEqual([join.target.width, join.target.height, join.target.texture.type, join.target.depthBuffer], [300, 200, bloom.target.texture.type, false]);
  assert.deepEqual([join.material.uniforms.levels.value === bloom.target.texture, last.glow === join.target.texture, own.material.uniforms.glow.value === bloom.target.texture, target()], [true, true, true, null]);
  for (const [name, box] of Object.entries(own.material.uniforms)) if (name !== 'glow') assert.equal(last.material.uniforms[name], box, name);
  size[0] = 1600; film.resize(true);
  const again = frame();
  assert.deepEqual([again[2].target === join.target, again[2].target.width], [true, 400]);
  acts.clear();
  assert.deepEqual(names(frame()), ['air', 'bloom', 'finish']);
});
test('두 모습을 섞는 장도 섞는 값을 그대로 따른다', () => {
  const { acts, frame } = stage();
  for (const name of ['glowGone', 'glowJoined']) {
    acts.clear(); acts.add(name);
    const drawn = frame({ mapAerial: true, mapShare: .3 }).filter(({ material }) => material.name === 'lq-cheat ' + name);
    assert.deepEqual(drawn.map(({ blending }) => blending), [THREE.NormalBlending, THREE.CustomBlending]);
    assert.equal(drawn[1].material.blendAlpha, .3);
    assert.equal(frame().at(-1).blending, THREE.NormalBlending);
  }
});
test('켜기 전에 한 번 그려 엮고, 그 장의 마지막은 원래 재질이 덮는다', () => {
  const { glow, acts, counts, frame } = stage();
  glow.ready(new Set(['glowGone', 'glowJoined', 'shadow']));
  const first = frame();
  assert.deepEqual(names(first), ['air', 'bloom', 'lq-cheat join', 'lq-cheat glowGone', 'lq-cheat glowJoined', 'finish']);
  assert.deepEqual([names(frame()), counts], [['air', 'bloom', 'finish'], {}]);
  for (const [name, at] of [['glowGone', 3], ['glowJoined', 4]]) { acts.clear(); acts.add(name); assert.equal(frame().at(-1).material, first[at].material, '엮어 둔 재질'); }
});
test('번짐을 만드는 단계를 끄지 않는 한 다른 화면 처리는 그대로다', () => {
  const { frame, acts } = stage();
  acts.add('air'); acts.add('bloom');
  assert.deepEqual(names(frame()), ['air', 'bloom', 'finish'], '다른 일은 이 파일이 다루지 않는다');
});

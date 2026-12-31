import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { glowCuts, meanShader, openGlowActs } from './cheat/gate/glow-acts.js';
import { passOf } from './cheat/parts/kinds.js';
import { makeFilm } from './world-real/film.js';

/** 진짜 화면 처리를 그림 그리개만 바꿔 돌린다. `log` 는 그린 차례의 단계, 재질, 그림이다. */
function stage() {
  const log = [], counts = {}, acts = new Set(), size = [1200, 800];
  let target = null;
  const renderer = {
    autoClear: true, extensions: { has: () => true }, getDrawingBufferSize: to => to.set(...size), getRenderTarget: () => target, setRenderTarget: next => { target = next; }, clear() {},
    render: (from, _camera) => { if (from.isMesh) log.push({ pass: passOf(from.material), material: from.material, target, blending: from.material.blending, clear: renderer.autoClear, auto: target?.texture.mipmapsAutoUpdate, source: from.material.uniforms.source?.value, glow: from.material.uniforms.glow?.value }); },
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
  // picture 는 가장자리 다듬기의 함수 안에 한 줄(부르는 곳은 여덟)과 그림 자체 한 번이다.
  assert.deepEqual(each(own), [2, 1, 4, 4, 16]);
  assert.equal(own.match(/\btame\(uv/g).length, 8);
  assert.deepEqual(each(glowCuts.glowGone(own)), [2, 1, 4, 4, 0]);
  assert.deepEqual(each(glowCuts.glowJoined(own)), [2, 1, 4, 4, 4]);
  assert.equal(reads(meanShader, 'source'), 4);
  // 바꾼 자리 말고는 한 글자도 다르지 않다.
  const [head, tail, ...more] = own.split(/vec3 spread = vec3\(0\.\);[^]*?scene \+= spread \* glowAmount \* \.25;/);
  assert.deepEqual([glowCuts.glowGone(own), more.length], [head + tail, 0]);
  assert.ok(glowCuts.glowJoined(own).startsWith(head) && glowCuts.glowJoined(own).endsWith(tail));
  // 첫 그림에는 게임이 만들어 둔 밉맵의 자리가 남아 있어 단계를 0으로 정해 읽는다.
  for (const text of [meanShader, glowCuts.glowJoined(own)]) assert.match(text, /textureLod\((?:source|glow), at \+ .+, 0\.\)\.rgb/);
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
test('합치면 밉맵을 맡기지 않고 반씩 세 번 줄인 뒤, 거꾸로 세 번 키우며 게임의 1/4 그림에 더한다', () => {
  const { acts, frame, size, film, target, renderer } = stage(), before = frame(), own = before.at(-1), glow = before[1].target;
  assert.equal(before[1].auto, true);
  acts.add('glowJoined');
  const drawn = frame(), [, bloom, ...rest] = drawn, last = rest.pop();
  assert.deepEqual(names(drawn), ['air', 'bloom', 'lq-cheat halve', 'lq-cheat halve', 'lq-cheat halve', 'lq-cheat rise', 'lq-cheat rise', 'lq-cheat rise', 'lq-cheat glowJoined']);
  assert.deepEqual(rest.map(({ target: { width, height } }) => [width, height]), [[150, 100], [75, 50], [37, 25], [75, 50], [150, 100], [300, 200]]);
  const steps = [glow, ...rest.slice(0, 3).map(({ target }) => target)];
  assert.deepEqual([bloom.target === glow, new Set(steps).size, last.glow === glow.texture, target()], [true, 4, true, null]);
  assert.ok(rest.every(({ target, source }, i) => source === steps[i < 3 ? i : 6 - i].texture && target === steps[i < 3 ? i + 1 : 5 - i]), '앞에서 그린 것을 읽고 제 그림을 읽지 않는다');
  // 줄일 때는 비우고 그리고, 키울 때는 비우지 않고 더한다.
  assert.deepEqual(rest.map(({ clear }) => clear), [true, true, true, false, false, false]);
  for (const { material: { blending, blendSrc, blendDst } } of rest.slice(3)) assert.deepEqual([blending, blendSrc, blendDst], [THREE.CustomBlending, THREE.OneFactor, THREE.OneFactor]);
  for (const half of steps.slice(1)) assert.deepEqual([half.texture.type, half.texture.generateMipmaps, half.texture.minFilter, half.depthBuffer], [glow.texture.type, false, THREE.LinearFilter, false]);
  assert.ok(drawn.filter(({ target }) => target === glow).every(({ auto }) => !auto));
  assert.deepEqual([renderer.autoClear, glow.texture.mipmapsAutoUpdate, last.material.uniforms === own.material.uniforms], [true, true, true]);
  size[0] = 1600; film.resize(true);
  const again = frame();
  assert.deepEqual([again[2].target === steps[1], again.slice(2, 8).map(({ target }) => target.width)], [true, [200, 100, 50, 100, 200, 400]]);
  acts.clear();
  const off = frame();
  assert.deepEqual([names(off), off[1].auto, off.at(-1).material], [['air', 'bloom', 'finish'], true, own.material]);
});
test('닫으면 스위치가 만든 그림과 재질을 모두 버리고 게임의 것은 그대로 둔다', () => {
  const { acts, frame, glow } = stage(), game = frame(), gone = new Set();
  acts.add('glowJoined');
  const mine = [...new Set(frame().filter(({ material }) => material.name.startsWith('lq-cheat')).flatMap(({ material, target }) => target ? [material, target] : [material]))].filter(part => !game.some(({ target }) => target === part));
  for (const part of [...mine, ...game.flatMap(({ material, target }) => target ? [material, target] : [material])]) part.addEventListener('dispose', () => gone.add(part));
  assert.equal(mine.length, 6, '재질 셋과 그림 셋');
  glow.close();
  assert.deepEqual([gone.size, mine.every(part => gone.has(part))], [6, true]);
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
  // 키우며 더하는 마지막 패스는 게임의 그림을 바꾸므로 준비할 때는 그리지 않는다.
  assert.deepEqual(names(first), ['air', 'bloom', ...Array(3).fill('lq-cheat halve'), ...Array(2).fill('lq-cheat rise'), 'lq-cheat glowGone', 'lq-cheat glowJoined', 'finish']);
  assert.deepEqual([first[1].auto, first.filter(({ target }) => target === first[1].target).length], [true, 1]);
  assert.deepEqual([names(frame()), counts], [['air', 'bloom', 'finish'], {}]);
  for (const [name, at] of [['glowGone', 7], ['glowJoined', 8]]) { acts.clear(); acts.add(name); assert.equal(frame().at(-1).material, first[at].material, '엮어 둔 재질'); }
});
test('번짐을 만드는 단계를 끄지 않는 한 다른 화면 처리는 그대로다', () => {
  const { frame, acts } = stage();
  acts.add('air'); acts.add('bloom');
  assert.deepEqual(names(frame()), ['air', 'bloom', 'finish'], '다른 일은 이 파일이 다루지 않는다');
});

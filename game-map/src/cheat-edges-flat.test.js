import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { flatEdges, flatRange, flatStep } from './cheat/gate/edges-flat.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { passOf, switchOf } from './cheat/parts/kinds.js';
import { makeFilm } from './world-real/film.js';

/** 진짜 화면 처리를 그림 그리개만 바꿔 돌린다. `edges` 는 MSAA 없이 셰이더로 가장자리를 다듬는 화면이다. */
function stage(edges) {
  const log = [], counts = {}, acts = new Set();
  let target = null;
  const renderer = { autoClear: true, extensions: { has: () => true }, getDrawingBufferSize: to => to.set(1200, 800), getRenderTarget: () => target, setRenderTarget: next => { target = next; }, clear() {}, render: from => { if (from.isMesh && !target) log.push(from.material); } };
  const sun = new THREE.DirectionalLight(), camera = new THREE.PerspectiveCamera(), scene = new THREE.Scene(), aim = new THREE.Vector3(0, 0, -30);
  sun.shadow.map = { depthTexture: null };
  const film = makeFilm(renderer, { sun, detail: null, river: null, riverArea: new THREE.Vector4() });
  film.resize(true);
  const lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene });
  const turn = (...names) => { acts.clear(); for (const name of names) acts.add(name); lean.changed(); };
  const frame = () => { film.render(scene, camera, 1, aim); return log.splice(0).at(-1); };
  const own = frame();
  assert.equal(passOf(own), 'finish');
  if (edges) own.defines.EDGES = 1; else delete own.defines.EDGES;
  return { own, turn, frame, counts };
}

test('가운데는 읽어 둔 화소를 쓰고, 뒤의 네 번은 평평하지 않은 화소에서만 읽는다', () => {
  const { own } = stage(true), next = flatEdges(own.fragmentShader), body = next.slice(next.indexOf('vec3 smoothEdges'), next.indexOf('#endif', next.indexOf('vec3 smoothEdges')));
  const [before, after] = body.split(/if \(all\(lessThan.+\n/), reads = text => text.match(/\btame\(uv/g).length;
  assert.deepEqual([own.fragmentShader.match(/\btame\(uv/g).length, reads(before), reads(after)], [8, 4, 4]);
  assert.match(body, /lessThan\(abs\(way\), texel \* 0\.125\)/);
  assert.match(next, /smoothEdges\(at, 1\. \/ vec2\(textureSize\(picture, 0\)\), color\.rgb\);/);
});
test('이전 smoothEdges와 필요한 구문이 하나라도 달라진 셰이더는 그대로 쓴다', () => {
  const { own: { fragmentShader } } = stage(true);
  const signature = 'vec3 smoothEdges(vec2 uv, vec2 texel, vec3 mid) {';
  const center = '    mid = mid / (1. + max(mid.r, max(mid.g, mid.b)));\n';
  const call = 'smoothEdges(at, 1. / vec2(textureSize(picture, 0)), color.rgb);';
  const old = fragmentShader.replace(signature, 'vec3 smoothEdges(vec2 uv, vec2 texel) {')
    .replace(center, '').replace('m = dot(mid, eyes);', 'm = dot(tame(uv), eyes);')
    .replace(call, 'smoothEdges(at, 1. / vec2(textureSize(picture, 0)));');
  assert.notEqual(old, fragmentShader);
  assert.equal(flatEdges(old), old);

  for (const anchor of [signature, center, call, 'vec3 color = texture2D(picture, uv).rgb;', '-6., 6.) * texel;']) {
    assert.ok(fragmentShader.includes(anchor), anchor);
    const changed = fragmentShader.replace(anchor, '');
    assert.equal(flatEdges(changed), changed, anchor);
  }
});
test('켜면 고친 재질로 그리고 끄면 원래 재질이다. MSAA 로 그리는 화면에서는 세지 않는다', () => {
  const { own, turn, frame, counts } = stage(true);
  turn('edgesFlat');
  const twin = frame();
  assert.deepEqual([twin.name, twin.defines.EDGES, twin.fragmentShader, counts], ['lq-cheat edgesFlat', 1, flatEdges(own.fragmentShader), { edgesFlat: 1 }]);
  turn();
  assert.deepEqual([frame() === own, counts.edgesFlat], [true, 1]);
  const smooth = stage(false);
  smooth.turn('edgesFlat'); smooth.frame();
  assert.deepEqual(smooth.counts, {});
  assert.deepEqual(switchOf('edges.flat').acts, ['edgesFlat']);
});
test('번짐 스위치와 함께 켜면 고친 곳을 모두 담은 재질 하나로 그린다', () => {
  const { own, turn, frame, counts } = stage(true);
  turn('glowMips', 'edgesFlat');
  const twin = frame();
  assert.match(twin.fragmentShader, /glowHalf3/);
  assert.match(twin.fragmentShader, /vec3 mid\)/);
  assert.deepEqual(counts, { glowMips: 1, edgesFlat: 1 });
  turn('edgesFlat');
  assert.doesNotMatch(frame().fragmentShader, /glowHalf3/);
  turn();
  assert.equal(frame(), own);
});

// 셰이더의 셈을 그대로 옮겨 색이 얼마나 다른지 잰다. `at(x, y)` 는 가운데가 (0, 0)인 눌린 색이다.
const eyes = [.299, .587, .114], light = color => color.reduce((sum, v, i) => sum + v * eyes[i], 0), mix = (list, weights) => [0, 1, 2].map(i => list.reduce((sum, color, n) => sum + color[i] * weights[n], 0));
function read(at, x, y) {
  const left = Math.floor(x), top = Math.floor(y), u = x - left, v = y - top;
  return mix([at(left, top), at(left + 1, top), at(left, top + 1), at(left + 1, top + 1)], [(1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v]);
}
function smooth(at) {
  const mid = at(0, 0), [nw, se, m, ne, sw] = [at(-1, -1), at(1, 1), mid, at(1, -1), at(-1, 1)].map(light);
  let way = [sw + se - nw - ne, nw + sw - ne - se];
  const low = Math.min(nw, se, m, ne, sw), high = Math.max(nw, se, m, ne, sw), under = Math.min(...way.map(Math.abs)) + Math.max((nw + ne + sw + se) * .03, .008);
  way = way.map(v => Math.max(-6, Math.min(6, v / under)));
  const pair = far => [read(at, -way[0] * far, -way[1] * far), read(at, way[0] * far, way[1] * far)], near = mix(pair(1 / 6), [.5, .5]), wide = mix([near, ...pair(.5)], [.5, .25, .25]), l = light(wide);
  return { mid, full: l < low || l > high ? near : wide, flat: way.every(v => Math.abs(v) < flatStep) && high - low < flatRange };
}
test('평평하다고 본 화소의 색 차이는 옆 화소와의 차이의 8.2% 안이고, 둘레가 1/32 안이면 색 한 단계보다 작다', () => {
  let seed = 7, flats = 0, worst = 0, calm = 0;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 40000; n++) {
    const base = [random(), random(), random()].map(v => v * .9), rough = 10 ** (-4 + 3 * random()), lone = random() < .3 ? random() : 0;
    const cells = Array.from({ length: 49 }, (_, i) => base.map(v => Math.min(1, Math.max(0, v + rough * (random() - .5) + (i % 2 && lone && random() < .2 ? lone : 0)))));
    const at = (x, y) => cells[(y + 3) * 7 + x + 3], { mid, full, flat } = smooth(at);
    if (!flat) continue;
    flats++;
    const around = [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => at(x, y))), contrast = Math.max(...around.flatMap(color => color.map((v, i) => Math.abs(v - mid[i])))), off = Math.max(...full.map((v, i) => Math.abs(v - mid[i])));
    worst = Math.max(worst, off / Math.max(contrast, 1e-9));
    if (contrast < 1 / 32) calm = Math.max(calm, off);
  }
  assert.ok(flats > 1000, String(flats));
  assert.ok(worst <= .082, String(worst));
  assert.ok(calm < 1 / 255, String(calm));
});

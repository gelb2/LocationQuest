// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
// ground.dry 를 켜면 물 없는 칸의 땅만 버리는 명령이 없는 쌍둥이로 간다. 켜나 끄나 보내는 삼각형이 같고, 앞 셰이더가 버렸을 화소는 쌍둥이에 하나도 없어야 한다.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { farGround } from './cheat/gate/far-ground.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { openRepaint } from './cheat/gate/repaint.js';
import { wetCells, wetReach } from './cheat/gate/wet-cells.js';
import { clashes, overlaps, switchOf } from './cheat/parts/kinds.js';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { containsAt } from './mapped/polygon-coverage.js';
import { limitReach } from './world-real/draw-reach.js';
import { groundOf } from './world-real/materials.js';
import { cellSpans, spanSender } from './world-real/part-spans.js';
import { groundIn } from './world-real/shell-geometry.js';
import { tileShapes } from './world-real/tile-shapes.js';

const half = 480, picture = new THREE.Texture(), box = value => ({ value });
const plan = () => ({ texture: box(picture), area: box(new THREE.Vector4()), paved: box(picture), plan: box(picture), planTexel: box(1) });
const slotOf = () => ({ ground: groundOf({ groundOptions: { map: picture, normalMap: picture }, detail: picture, turf: { map: picture, normalMap: picture, roughnessMap: picture }, wet: box(0) }, plan(), plan()) });
const closed = ring => [...ring, ring[0]], river = { ring: closed([[-500, -420], [500, 330], [500, 400], [-500, -350]]), holes: [] };
/** 12m 칸의 평평한 조각. */
function flat() {
  const position = [], index = [];
  for (let x = -half; x < half; x += 12) for (let z = -half; z < half; z += 12) { const at = position.length / 3; position.push(x, 0, z, x, 0, z + 12, x + 12, 0, z + 12, x + 12, 0, z); index.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3)), many = position.length / 3;
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  const spans = cellSpans(geometry);
  return { spans, arrays: { position: geometry.attributes.position.array, normal: new Float32Array(many * 3), uv: new Float32Array(many * 2), color: new Float32Array(many * 3), index: geometry.index.array } };
}
/** 게임이 땅을 붙이는 차례 그대로 만든 조각 하나. */
function tileOf(water) {
  const slot = slotOf(), { arrays, spans } = flat(), mesh = groundIn(slot, arrays, spans);
  limitReach(new THREE.Group().add(mesh));
  return { slot, data: { surface: { water } } };
}
const discards = text => text.split('\n').filter(line => /\bdiscard;/.test(line)).length;
const eye = new THREE.PerspectiveCamera(44, 1440 / 663, 1, 2000);
eye.position.set(0, 60, 620); eye.lookAt(0, 0, 0); eye.updateMatrixWorld();

/** 구간을 고르는 게임의 코드(part-spans.js)와 치트를 이은 그리개. 보낸 재질과 삼각형을 남긴다. */
function stage(tiles, far = false) {
  const sent = [], texts = new Map(), counts = {}, acts = new Set(), scene = new THREE.Scene(), known = new WeakMap();
  const multi = { multiDrawElementsWEBGL(_mode, sizes, _a, _type, starts, _b, drawn) { for (let i = 0; i < drawn; i++) for (let k = 0; k < sizes[i]; k += 3) sent.at(-1).triangles.push(starts[i] / 4 + k); } };
  const gl = { getExtension: () => multi, drawElements() { throw new Error('구간 없이 그렸다'); }, drawArrays() {} };
  const renderer = { info: { update() {}, render: {} }, getContext: () => gl, getRenderTarget: () => ({ height: 663 }), properties: { get: material => { if (!known.has(material)) known.set(material, {}); return known.get(material); } },
    renderBufferDirect(_camera, _from, geometry, material) {
      const key = material.customProgramCacheKey();
      if (!texts.has(key)) { const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; material.onBeforeCompile(shader, renderer); texts.set(key, shader); }
      known.set(material, { __version: material.version });
      sent.push({ key, material, color: material.colorWrite, depth: material.depthWrite, triangles: [] });
      gl.drawElements(4, geometry.index.count, 5125, 0);
    } };
  const { renderBufferDirect } = renderer, sender = spanSender(renderer), base = renderer.renderBufferDirect;
  for (const { slot } of tiles) sender.attach(slot.groundMesh);
  const lean = openLeanActs({ renderer, battle: {}, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => scene, tiles: () => tiles });
  // 먼 땅의 식을 바꾸는 스위치(ground.far)는 이 스위치보다 나중에 열려 바깥에서 끼어든다(gate/switches.js).
  const kit = { renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; } }, paint = far && openRepaint(kit, { groundFar: farGround });
  return {
    lean, paint, counts, texts, renderer, base, renderBufferDirect,
    turn(...names) { acts.clear(); for (const name of names) acts.add(name); lean.changed(); paint?.changed?.(); },
    /** three.js 가 메시 하나를 그리는 차례. */
    draw({ slot: { groundMesh: mesh } }, from = scene) {
      mesh.onBeforeRender(renderer, from, eye, mesh.geometry, mesh.material, null);
      renderer.renderBufferDirect(eye, from, mesh.geometry, mesh.material, mesh, null);
      mesh.onAfterRender(renderer, from, eye, mesh.geometry, mesh.material, null);
      return sent.splice(0);
    },
  };
}
const order = list => list.flatMap(({ triangles }) => triangles).sort((a, b) => a - b);

test('물이 지나는 조각: 쌍둥이와 원래 재질이 나눠 그린 삼각형을 합치면 끈 때와 같고, 쌍둥이에는 게임의 버리는 명령이 없다', () => {
  const tile = tileOf([river]), { turn, draw, counts, texts, lean } = stage([tile]), own = tile.slot.ground.terrain, { spans } = tile.slot.groundMesh.geometry.userData;
  const [off, ...none] = draw(tile);
  assert.deepEqual([none.length, off.material === own, off.triangles.length > 0, counts], [0, true, true, {}]);
  assert.equal(lean.has('groundDry'), true);
  turn('groundDry');
  const both = draw(tile), [dry, wet] = both, wetTable = wetCells(spans, [river]), cellOf = at => { let i = 0; while (i + 1 < spans.count && spans.start[i + 1] <= at) i++; return i; };
  assert.deepEqual([both.length, wet.material === own, dry.color, dry.depth, counts.groundDry], [2, true, true, true, 1]);
  assert.deepEqual(order(both), order([off]), '빠지거나 겹치는 삼각형이 없다');
  assert.ok(dry.triangles.every(at => !wetTable[cellOf(at)]) && wet.triangles.every(at => wetTable[cellOf(at)]) && dry.triangles.length > wet.triangles.length);
  const [before, after] = [own.customProgramCacheKey(), dry.key].map(key => texts.get(key));
  const stock = discards(THREE.ShaderLib.standard.fragmentShader);
  assert.deepEqual([before, after].map(({ fragmentShader }) => discards(fragmentShader) - stock), [2, 0]);
  assert.deepEqual([after.vertexShader, after.fragmentShader], [before.vertexShader, before.fragmentShader.replace(/\bif \([^;{}]*\) discard;/g, '')], '버리는 명령 말고는 글이 같다');
  // 조각마다, 시각마다 바뀌는 값은 같은 상자다. 엮을 때 한 번 정하는 네 그림만 상자가 다르고 가리키는 그림은 같다.
  assert.deepEqual(Object.keys(before.uniforms).filter(name => before.uniforms[name] !== after.uniforms[name]), ['terrainDetail', 'turfColor', 'turfNormal', 'turfRoughness']);
  for (const [name, { value }] of Object.entries(before.uniforms)) assert.equal(after.uniforms[name].value, value, name);
  turn();
  const [again, ...rest] = draw(tile);
  assert.deepEqual([rest.length, again.material === own, again.triangles, spans.asleep, counts.groundDry], [0, true, off.triangles, undefined, 1]);
});
test('물이 없는 조각은 드로우콜 하나 그대로 쌍둥이로만 간다', () => {
  const tile = tileOf([]), { turn, draw, counts } = stage([tile]), [off] = draw(tile);
  turn('groundDry');
  const [dry, ...none] = draw(tile);
  assert.deepEqual([none.length, dry.material === off.material, dry.triangles, counts.groundDry], [0, false, off.triangles, 1]);
});
test('켜기 전에 미리 엮으면 켠 뒤에 새 셰이더가 없고, 새로 온 조각도 같은 셰이더를 쓴다', () => {
  const tiles = [tileOf([]), tileOf([river])], late = tileOf([river]), { lean, turn, draw, texts } = stage([...tiles, late]);
  for (const tile of tiles) draw(tile);
  lean.ready(new Set(['groundDry']));
  for (const tile of tiles) {
    const [warm, shown, ...none] = draw(tile);
    assert.deepEqual([none.length, warm.color, warm.depth, shown.material === tile.slot.ground.terrain, shown.color, shown.depth, warm.triangles], [0, false, false, true, true, true, shown.triangles]);
    assert.equal(draw(tile).length, 1, '한 번만 엮는다');
  }
  const { size } = texts;
  turn('groundDry');
  for (const tile of [...tiles, late]) for (const { color, depth } of draw(tile)) assert.deepEqual([color, depth], [true, true]);
  assert.deepEqual([size, texts.size], [2, 2]);
});
test('게임이 이미 칸을 나눠 그리는 판과 그림자, 물가의 재질은 건드리지 않는다', () => {
  const tile = tileOf([river]), { ground, groundMesh } = tile.slot, key = ground.terrain.customProgramCacheKey;
  ground.terrain.customProgramCacheKey = () => key() + '|inside';
  const { lean, turn, draw, counts } = stage([tile]);
  assert.equal(lean.has('groundDry'), false);
  turn('groundDry');
  assert.deepEqual([draw(tile).map(({ material }) => material), counts], [[ground.terrain], {}]);
  groundMesh.material = ground.wetBank;
  assert.equal(draw(tile)[0].material, ground.wetBank);
  const other = tileOf([river]), second = stage([other]);
  second.turn('groundDry');
  assert.equal(second.draw(other, null)[0].material, other.slot.ground.terrain, '그림자');
});
test('먼 땅의 식을 바꾸는 ground.far 와 함께 켜면 두 고침이 모두 들고, 미리 엮은 뒤에는 새 셰이더가 없다', () => {
  const tile = tileOf([river]), { lean, paint, turn, draw, counts, texts } = stage([tile], true), [off] = draw(tile);
  for (const each of [lean, paint]) each.ready(new Set(['groundDry', 'groundFar']));
  draw(tile);
  const { size } = texts;
  turn('groundDry', 'groundFar');
  const both = draw(tile), [dry, wet] = both.map(({ key }) => texts.get(key).fragmentShader), stock = discards(THREE.ShaderLib.standard.fragmentShader);
  assert.deepEqual([both.length, both.map(({ color, depth }) => color && depth), order(both), texts.size], [2, [true, true], order([off]), size]);
  assert.deepEqual([dry, wet].map(text => [discards(text) - stock, text.includes('float groundFar')]), [[0, true], [2, true]]);
  assert.ok(counts.groundDry > 0 && counts.groundFar > 0);
  turn('groundDry');
  assert.ok(draw(tile).every(({ key }) => !texts.get(key).fragmentShader.includes('float groundFar')));
  assert.equal(texts.size, size);
  paint.close(); lean.close();
});
test('닫으면 그리개가 처음 것으로 돌아오고, 조각의 재질을 지우면 쌍둥이도 지운다', () => {
  const [one, two] = [tileOf([river]), tileOf([])], { lean, turn, draw, renderer, base } = stage([one, two]);
  turn('groundDry');
  let gone = 0;
  for (const tile of [one, two]) draw(tile)[0].material.addEventListener('dispose', () => gone++);
  one.slot.ground.terrain.dispose();
  assert.equal(gone, 1);
  turn(); lean.close();
  assert.deepEqual([gone, renderer.renderBufferDirect === base], [2, true]);
});
test('땅을 빼거나 땅의 버리는 명령을 다루는 항목과는 함께 켜지 않는다', () => {
  assert.deepEqual(switchOf('ground.dry').acts, ['groundDry']);
  for (const other of ['10', '10.ground', 'cheap.ground', '10.edge', '10.bare']) assert.equal(clashes([switchOf(other).id, 'ground.dry']).length, 1, other);
  assert.deepEqual(overlaps(['ground.dry', '1', '2', '3', '4', '5', '6', '7', '8', '9', '11', '12', '13', '10.bank', 'sky.last']).flat().filter(id => id === 'ground.dry'), []);
});

const cities = { 서울: '../public/cities/seoul/tiles/', 광주: '../public/tiles/' };
for (const [city, id, place] of [['서울', '-12_-1', '을지로와 청계천'], ['서울', '-17_3', '여의도 물가와 한강 다리'], ['서울', '-27_4', '이웃 조각의 물이 변까지 온 자리'], ['광주', '16_11', '광주의 하천']]) test(`${city} ${id} ${place}: 마른 칸은 물에서 떨어져 있고 땅의 꼭짓점은 모두 평면도 안이다`, () => {
  const root = new URL(cities[city], import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', root)));
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(layer => {
    const file = new URL(`${id}/${layer}-${index.tiles[id].layers[layer][0].slice(0, 12)}.json`, root), packed = new URL(file.href + '.gz');
    return [layer, JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(file))];
  }))), { water } = data.surface, { ground: { position }, groundSpans } = tileShapes(data, [], false, undefined, true), { count, boxes } = groundSpans, wet = wetCells(groundSpans, water);
  for (let i = 0; i < position.length; i += 3) assert.ok(Math.abs(position[i]) <= half && Math.abs(position[i + 2]) <= half);
  // 물 그림을 읽는 자리는 물에서 2.8m 안이다. 그보다 넓은 4m 둘레에 물의 꼭짓점이 없고 테두리가 물 밖인지 본다.
  const reach = 4, edges = water.flatMap(item => [item.ring, ...item.holes]).flat();
  assert.ok(reach < wetReach && wet.includes(0) && wet.includes(1));
  for (let i = 0, b = 0; i < count; i++, b += 6) if (!wet[i]) {
    const west = boxes[b] - reach, north = boxes[b + 2] - reach, east = boxes[b + 3] + reach, south = boxes[b + 5] + reach;
    assert.ok(!edges.some(([x, z]) => x >= west && x <= east && z >= north && z <= south), `${i}번 칸 옆에 물의 꼭짓점이 있다`);
    for (let x = west; x <= east; x += 4) for (const z of [north, south]) assert.ok(!water.some(item => containsAt(item, x, z)), `${i}번 칸이 물에 닿는다`);
    for (let z = north; z <= south; z += 4) for (const x of [west, east]) assert.ok(!water.some(item => containsAt(item, x, z)), `${i}번 칸이 물에 닿는다`);
  }
});

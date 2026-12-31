// 정본: [묶음과 단계](../../design/RENDERING-STRATEGY-CANON.md#묶음과-단계)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { enroll, erase, putBack } from './battle/ruin-merged.js';
import { mapBuffers } from './mapped/buffer-pool.js';
import { keepOnGpuOnly } from './webgl-resources.js';
import { squareSteps } from './world-real/detail-range.js';
import { spanSender } from './world-real/part-spans.js';
import { steps } from './world-real/span-ranks.js';
import { drain } from './world-real/steps.js';

const triangles = 2400, each = 60, houses = triangles / each;

/** 버퍼에 적은 것을 기억하는 작은 GPU와 렌더러. 되읽는 함수가 없어 되읽으면 시험이 멈춘다. */
function smallGpu(multi = true) {
  const bound = {}, memory = new Map(), writes = [];
  const gl = { ELEMENT_ARRAY_BUFFER: 2, ELEMENT_ARRAY_BUFFER_BINDING: 2, COPY_WRITE_BUFFER: 4, drawElements() {}, drawArrays() {},
    getExtension: name => name === 'WEBGL_multi_draw' && multi ? {} : null,
    getParameter: target => bound[target], bindBuffer(target, buffer) { bound[target] = buffer; },
    bufferSubData(target, to, from, at, count) {
      assert.equal(target, gl.COPY_WRITE_BUFFER);
      assert.ok(count > 0, '길이 0은 배열의 끝까지 적는다');
      const start = to / from.BYTES_PER_ELEMENT;
      writes.push({ start, count });
      memory.get(bound[target]).set(from.subarray(at, at + count), start);
    } };
  /** three.js 가 색인을 처음 올리는 차례. 올린 뒤 VAO 의 색인 버퍼는 묶인 채다. */
  const land = index => { const buffer = {}; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffer); memory.set(buffer, index.array.slice()); index.onUploadCallback(); return () => memory.get(buffer); };
  const { attach } = spanSender({ getContext: () => gl, info: { update() {} } });
  /** 조각이 장면에 드는 차례(tile-world.js 의 join): 구간을 붙이고, 페이지의 배열을 놓기로 하고, 올린다. */
  const join = ({ part, index }) => { attach(part); keepOnGpuOnly(part); return land(index); };
  return { gl, bound, writes, land, attach, join };
}

/** 여러 채의 크고 작은 장식이 칸마다 섞인 메시. */
function trims({ name = 'Shop trims', owned = true, before } = {}) {
  const at = new Float32Array(triangles * 9);
  for (let i = 0; i < triangles; i++) {
    const lot = i >> 3, x = lot * 37 % 170 + i % 8 * 3, z = lot * 53 % 110, s = .01 * 1.5 ** (lot % 14);
    at.set([x, 1, z, x + s, 1, z, x, 1 + s, z], i * 9);
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3));
  if (owned) geometry.userData.owners = Array.from({ length: houses }, (_, i) => [i, i * each * 3, each * 3]);
  if (before) geometry.attributes.position.onBlank = before;
  const [part] = drain(squareSteps(Object.assign(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), { name }), true));
  const { index, attributes: { position }, userData: { spans } } = part.geometry, tile = {};
  if (owned) enroll(tile, part);
  return { part, tile, index, position, spans, first: { index: index.array.slice(), sizes: spans.sizes.slice() } };
}

/** 칸마다, 단계마다 처음 차례에서 `gone` 의 것만 뺀 색인이 앞에 있는지 본다. 뺀 것은 칸의 뒤에 그대로 있다.
 * `joined` 면 칸 전체를 보내던 단계는 뺀 것까지 처음 길이로 보낸다. */
function agree({ spans, first }, array, gone, joined = false) {
  const fell = v => gone.has(Math.floor(v / 3 / each));
  for (let i = 0; i < spans.count; i++) {
    const from = spans.start[i], cell = first.index.subarray(from, from + first.sizes[i * steps]), alive = cell.filter(v => !fell(v));
    for (let level = 0; level < steps; level++) {
      const was = first.sizes[i * steps + level], want = cell.subarray(0, was).filter(v => !fell(v));
      assert.equal(spans.sizes[i * steps + level], joined && was === cell.length ? was : want.length, `칸 ${i} 단계 ${level}`);
      assert.deepEqual(array.slice(from, from + want.length), want, `칸 ${i} 단계 ${level}`);
    }
    assert.deepEqual(array.slice(from + alive.length, from + cell.length), cell.filter(fell));
  }
}
const all = () => true;
const same = ({ spans, first }, array) => { assert.deepEqual(array, first.index); assert.deepEqual(spans.sizes, first.sizes); };

test('무너진 장식은 16단계 모두에서 빠지고 되돌리면 색인과 길이가 처음과 같다', () => {
  const { gl, bound, writes, join } = smallGpu(), set = trims(), { tile, index, spans } = set, saved = [];
  assert.ok(spans.count > 3);
  assert.ok(new Set(set.first.sizes.subarray(0, steps)).size > 5, '한 칸에 여러 단계가 섞여 있다');
  const sent = join(set), drawn = bound[gl.ELEMENT_ARRAY_BUFFER], { version } = index;
  assert.equal(index.array, null);
  const gone = new Set();
  for (const id of [7, 8, 0, houses - 1, 20]) {
    const was = sent().slice();
    writes.length = 0;
    erase(tile, id, all, saved);
    gone.add(id);
    agree(set, sent(), gone);
    for (let i = 0; i < was.length; i++) if (was[i] !== sent()[i]) assert.ok(writes.some(({ start, count }) => i >= start && i < start + count));
    assert.ok(writes.length <= spans.count);
  }
  assert.equal(spans.sizes.reduce((sum, size, i) => i % steps ? sum : sum + size, 0), (triangles - gone.size * each) * 3);
  // 같은 것을 또 지우거나 빈 구간을 알려도 적지 않는다.
  writes.length = 0;
  set.position.onBlank(7 * each * 9, each * 9, true);
  set.position.onBlank(3 * each * 9, 0, true);
  assert.equal(writes.length, 0);
  // 지운 차례와 다르게 되돌린다.
  putBack(saved.splice(1, 2)); gone.delete(8); gone.delete(0);
  agree(set, sent(), gone);
  putBack(saved);
  same(set, sent());
  assert.deepEqual([bound[gl.COPY_WRITE_BUFFER], bound[gl.ELEMENT_ARRAY_BUFFER], index.version, index.array], [null, drawn, version, null]);
});

test('모두 지우면 보내는 길이가 0이고, 되돌리면 처음과 같다', () => {
  const { join } = smallGpu(), set = trims(), sent = join(set), saved = [];
  for (let id = 0; id < houses; id++) erase(set.tile, id, all, saved);
  assert.ok(set.spans.sizes.every(size => size === 0));
  putBack(saved);
  same(set, sent());
});

test('붙이기 전과 올리기 전에 지운 것은 페이지의 색인에서 빼고, 올린 뒤에도 이어서 되돌린다', () => {
  const { writes, attach, land } = smallGpu(), set = trims({ name: 'Building trims' }), { part, tile, index } = set, saved = [];
  erase(tile, 3, all, saved);
  agree(set, index.array, new Set([3]), true);
  attach(part);
  agree(set, index.array, new Set([3]));
  erase(tile, 9, all, saved);
  agree(set, index.array, new Set([3, 9]));
  assert.equal(writes.length, 0);
  assert.ok(index.updateRanges.length > 0);
  keepOnGpuOnly(part);
  const sent = land(index);
  erase(tile, 4, all, saved);
  agree(set, sent(), new Set([3, 9, 4]));
  putBack(saved);
  same(set, sent());
});

test('색인을 페이지에 남긴 지도는 배열을 고쳐 다시 올린다', () => {
  const { writes, attach } = smallGpu(), set = trims(), { part, index, tile } = set, saved = [], { version } = index;
  attach(part);
  erase(tile, 5, all, saved);
  agree(set, index.array, new Set([5]));
  assert.ok(index.version > version);
  putBack(saved);
  same(set, index.array);
  assert.equal(writes.length, 0);
});

test('한 명령에 구간을 하나씩 보내는 기기에서도 명령이 늘지 않는다', () => {
  const set = trims(), { spans, first, tile } = set, sent = smallGpu(false).join(set), saved = [], gone = new Set();
  const commands = (sizes, level) => { let many = 0, end = -1; for (let i = 0; i < spans.count; i++) { const size = sizes[i * steps + level]; if (!size) continue; if (spans.start[i] !== end) many++; end = spans.start[i] + size; } return many; };
  const total = (sizes, level) => sizes.reduce((sum, size, i) => i % steps === level ? sum + size : sum, 0);
  for (let id = 0; id < houses; id += 3) { erase(tile, id, all, saved); gone.add(id); }
  agree(set, sent(), gone, true);
  let less = 0;
  for (let level = 0; level < steps; level++) {
    assert.ok(commands(spans.sizes, level) <= commands(first.sizes, level), `단계 ${level}`);
    less += total(first.sizes, level) - total(spans.sizes, level);
  }
  assert.ok(less > 0, '이어 붙지 않던 단계에서는 빠진다');
  putBack(saved);
  same(set, sent());
});

test('두 지도의 같은 장식은 저마다 처음 붙은 그래픽 연결에만 적는다', () => {
  const one = smallGpu(), two = smallGpu(false), a = trims(), b = trims(), saved = [], late = [];
  const onOne = one.join(a), onTwo = two.join(b);
  // 다른 지도에 다시 붙여도 처음 연결을 쓴다.
  two.attach(a.part);
  erase(a.tile, 6, all, saved);
  agree(a, onOne(), new Set([6]));
  same(b, onTwo());
  assert.equal(two.writes.length, 0);
  one.writes.length = 0;
  erase(b.tile, 11, all, late);
  agree(b, onTwo(), new Set([11]), true);
  agree(a, onOne(), new Set([6]));
  assert.equal(one.writes.length, 0);
  // 앞 지도를 닫은 뒤의 되돌리기는 어느 쪽에도 적지 않는다.
  a.part.geometry.dispose();
  two.writes.length = 0;
  putBack(saved);
  assert.deepEqual([one.writes.length, two.writes.length], [0, 0]);
  putBack(late);
  same(b, onTwo());
});

test('연결 없이 색인을 놓은 메시는 칸을 통째로 보내 되돌린 장식이 빠지지 않는다', () => {
  const { writes, land } = smallGpu(), set = trims(), { part, tile, index, spans, first } = set, saved = [];
  erase(tile, 1, all, saved);
  keepOnGpuOnly(part);
  land(index);
  putBack(saved);
  assert.equal(writes.length, 0);
  for (let i = 0; i < spans.sizes.length; i++) assert.ok(spans.sizes[i] === first.sizes[i] || spans.sizes[i] === first.sizes[i - i % steps]);
  for (let i = 0; i < spans.count; i++) assert.equal(spans.sizes[i * steps], first.sizes[i * steps]);
});

test('닫은 조각을 늦게 되돌려도 GPU에 적지 않고, 돌려준 배열을 쓰는 다음 조각도 그대로다', () => {
  mapBuffers.clear();
  const { writes, join } = smallGpu(), set = trims(), { part, tile } = set, saved = [];
  join(set);
  const next = trims();
  erase(tile, 2, all, saved);
  same(next, next.index.array);
  part.geometry.dispose();
  writes.length = 0;
  putBack(saved);
  assert.equal(writes.length, 0);
  same(next, next.index.array);
});

test('먼저 듣던 알림도 부르고, 지우고 되돌리는 동안 색인 배열을 새로 잡지 않는다', () => {
  const { join } = smallGpu(), heard = [], set = trims({ before: (...args) => heard.push(args) }), { tile } = set;
  const sent = join(set), names = ['Uint32Array', 'Uint16Array', 'Uint8Array', 'Int32Array'], native = names.map(name => globalThis[name]);
  let made = 0;
  names.forEach((name, i) => { globalThis[name] = class extends native[i] { constructor(...args) { super(...args); made++; } }; });
  try {
    for (let round = 0; round < 5; round++) { const saved = []; erase(tile, round, all, saved); putBack(saved); }
  } finally { names.forEach((name, i) => { globalThis[name] = native[i]; }); }
  assert.equal(made, 0);
  assert.equal(heard.length, 10);
  assert.deepEqual(heard.slice(0, 2), [[0, each * 9, true], [0, each * 9, false]]);
  same(set, sent());
});

test('다른 메시와 주인이 없는 지도는 듣지 않는다', () => {
  for (const options of [{ name: 'Shop glass' }, { owned: false }]) {
    const { position, spans } = trims(options);
    assert.deepEqual([position.onBlank, spans.connect], [undefined, undefined]);
  }
});

test('꼭짓점을 합친 사각 띠 장식도 지우고 되돌리면 색인과 길이가 처음과 같다', () => {
  // 건물마다 사각 판을 6꼭짓점(두 삼각형)으로 내보내어 4꼭짓점으로 합쳐지는 경우.
  const quads = 1200, eachQuads = 30, lotCount = quads / eachQuads, corners = quads * 6;
  const at = new Float32Array(corners * 3), norm = new Int8Array(corners * 4);
  for (let q = 0; q < quads; q++) {
    const lot = Math.floor(q / eachQuads), x = lot * 37 % 170 + q % 8 * 2, z = lot * 53 % 110, s = .05 * 1.4 ** (lot % 10);
    const base = q * 18;
    at.set([x, 1, z, x + s, 1, z, x + s, 1 + s, z, x, 1, z, x + s, 1 + s, z, x, 1 + s, z], base);
    for (let v = 0; v < 6; v++) norm[(q * 6 + v) * 4 + 2] = 127;
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('normal', new THREE.BufferAttribute(norm, 4, true));
  geometry.userData.owners = Array.from({ length: lotCount }, (_, i) => [i, i * eachQuads * 6, eachQuads * 6]);
  const [part] = drain(squareSteps(Object.assign(new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), { name: 'Shop trims' }), true));
  const { index, attributes: { position }, userData: { spans, owners } } = part.geometry, tile = {};
  assert.equal(position.count, quads * 4);
  assert.deepEqual(owners.slice(0, 3), [[0, 0, eachQuads * 4], [1, eachQuads * 4, eachQuads * 4], [2, eachQuads * 8, eachQuads * 4]]);
  enroll(tile, part);
  const firstIndex = index.array.slice(), firstSizes = spans.sizes.slice();
  const { join } = smallGpu(), sent = join({ part, index }), saved = [];
  for (const id of [0, 5, 19, lotCount - 1]) erase(tile, id, all, saved);
  assert.equal(spans.sizes.reduce((sum, size, i) => i % steps ? sum : sum + size, 0), (quads * 2 - 4 * eachQuads * 2) * 3);
  putBack(saved);
  assert.deepEqual(sent(), firstIndex);
  assert.deepEqual(spans.sizes, firstSizes);
});

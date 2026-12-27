// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 부품을 쌓아 만든 모형(parts.js)을 멀리서 대신할 상자들을 모형에서 구한다. 큰 부품부터 하나씩 상자로 바꾸고, 이미 고른 상자 안에 든 것과 가는 것은 뺀다.
import * as THREE from 'three';
import { box } from './boxes.js';

const middle = new THREE.Vector3(), at = new THREE.Vector3(), side = new THREE.Vector3(), low = new THREE.Vector3(), high = new THREE.Vector3(), low2 = new THREE.Vector3(), high2 = new THREE.Vector3();
const upright = new THREE.Matrix4(), turned = new THREE.Matrix4();

/** 부품 하나의 꼭짓점 `from`~`end` 를 축 `basis` 로 잰 테두리. */
function measure(position, from, end, basis, least, most) {
  const m = basis.elements;
  least.setScalar(Infinity); most.setScalar(-Infinity);
  for (let i = from * 3; i < end * 3; i += 3) {
    const x = position[i], y = position[i + 1], z = position[i + 2];
    at.set(x * m[0] + y * m[1] + z * m[2], x * m[4] + y * m[5] + z * m[6], x * m[8] + y * m[9] + z * m[10]);
    least.min(at); most.max(at);
  }
  const w = most.x - least.x, h = most.y - least.y, d = most.z - least.z;
  return w * h + h * d + d * w;
}

/** 가운데에서 가장 먼 점 쪽. 기운 막대와 비스듬히 선 판의 긴 축이다. 그 축에서 `half` m 넘게 벗어난 점이 없으면 가는 막대라 비운다. */
function leaning(position, from, end, half) {
  middle.set(0, 0, 0);
  for (let i = from * 3; i < end * 3; i += 3) { middle.x += position[i]; middle.y += position[i + 1]; middle.z += position[i + 2]; }
  middle.divideScalar(end - from);
  const along = new THREE.Vector3();
  let far = 0;
  for (let i = from * 3; i < end * 3; i += 3) { at.set(position[i], position[i + 1], position[i + 2]).sub(middle); if (at.lengthSq() > far) { far = at.lengthSq(); along.copy(at); } }
  for (let i = from * 3; i < end * 3; i += 3) { at.set(position[i], position[i + 1], position[i + 2]).sub(middle); const run = at.dot(along); if (at.lengthSq() - run * run / far > half * half) return along; }
  return undefined;
}
/** 부품을 가장 꼭 맞게 감싸는 상자를 찾는다: 똑바로 선 것, 바닥에서 돌린 것, 긴 쪽을 따라 기운 것. */
function tight(position, from, end, along) {
  let least = measure(position, from, end, upright, low, high), basis = upright;
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const attempt = () => {
    const area = measure(position, from, end, turned.makeBasis(x, y, z), low2, high2);
    if (area < least * .98) { least = area; basis = turned.clone(); low.copy(low2); high.copy(high2); }
  };
  // 바닥에서 돌린 것은 모서리마다의 방향도 견준다. 정사각형에 가까운 부품은 가장 먼 점이 귀퉁이라 45도 어긋난다.
  const yaw = Math.atan2(along.z, along.x);
  if (Math.hypot(along.x, along.z) > 1e-3) for (const step of [0, 1, -1, .5, -.5]) { const turn = yaw + step * Math.PI / 4; x.set(Math.cos(turn), 0, Math.sin(turn)); y.set(0, 1, 0); z.crossVectors(x, y); attempt(); }
  if (Math.abs(along.y) > 1e-3) { x.copy(along).normalize(); z.crossVectors(x, side.set(0, 1, 0)); if (z.lengthSq() < 1e-6) return { basis, area: least }; z.normalize(); y.crossVectors(z, x); attempt(); }
  return { basis, area: least };
}

/** 부품의 넓이로 섞은 색, 마감, 넓이. */
function looks({ position, color, finish, index }, first, last) {
  const tone = [0, 0, 0], look = [0, 0, 0], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let area = 0;
  for (let i = first; i < last; i += 3) {
    const [p, q, r] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    a.fromArray(position, p); b.fromArray(position, q).sub(a); c.fromArray(position, r).sub(a);
    const size = b.cross(c).length() / 2;
    area += size;
    for (let k = 0; k < 3; k++) { tone[k] += size * (color[p + k] + color[q + k] + color[r + k]) / 3; look[k] += size * finish[p + k]; }
  }
  return { area, tone: tone.map(sum => sum / (area || 1)), look: look.map(sum => sum / (area || 1)) };
}

/** 상자 `inner` 의 여덟 귀퉁이가 모두 `outer` 안에 드는가. */
function inside(inner, outer) {
  for (let corner = 0; corner < 8; corner++) {
    at.set(corner & 1 ? inner.high.x : inner.low.x, corner & 2 ? inner.high.y : inner.low.y, corner & 4 ? inner.high.z : inner.low.z).applyMatrix4(inner.basis);
    for (let axis = 0; axis < 3; axis++) { side.setFromMatrixColumn(outer.basis, axis); const value = at.dot(side); if (value < outer.low.getComponent(axis) - .06 || value > outer.high.getComponent(axis) + .06) return false; }
  }
  return true;
}

/** 부품들 `parts`(Parts 나 다 지은 PartsDraft)를 대신할 상자들. 폭이 `thin` m보다 가는 부품은 빼고 `most` 개까지 고른다. */
export function* solidSteps(parts, { most = 40, thin = .1 } = {}) {
  const { position, color, finish, index } = parts.arrays(), { starts } = parts, found = [], count = position.length / 3;
  let first = 0;
  for (const [i, from] of starts.entries()) {
    if (i % 200 === 199) yield;
    const end = starts[i + 1] ?? count, begin = first;
    while (first < index.length && index[first] < end) first += 3;
    const along = end - from > 2 && leaning(position, from, end, thin / 2);
    if (!along) continue;
    const { basis, area: around } = tight(position, from, end, along), size = high.clone().sub(low), sides = size.toArray().sort((a, b) => b - a);
    if (sides[1] < thin) continue;
    const look = looks({ position, color, finish, index }, begin, first);
    // 둥근 막대와 공은 어느 쪽에서 보아도 평균 폭이 같게 상자를 줄인다. 볼록한 것의 평균 넓이는 겉넓이를 따른다.
    const slim = sides[2] > sides[1] * .3 ? Math.min(1, Math.max(.75, look.area / (2 * around))) : 1;
    found.push({ basis, low: low.clone(), high: high.clone(), size, sides, slim, look, seen: sides[0] * sides[1] });
  }
  found.sort((a, b) => b.seen - a.seen);
  const kept = [];
  for (const each of found) { if (kept.length === most) break; if (!kept.some(outer => inside(each, outer))) kept.push(each); }
  return kept.map(({ basis, low: from, high: to, size, sides, slim, look: { tone, look } }) => {
    const spot = from.clone().add(to).divideScalar(2).applyMatrix4(basis), thinner = size.toArray().map(value => Math.max(.02, value * (value === sides[0] ? 1 : slim)));
    return box(thinner, spot.toArray(), new THREE.Color(...tone), { rough: look[0], metal: look[1], ...basis !== upright && { basis } });
  });
}

/** 넓게 흩어 쌓은 부품들을 가운데가 든 `size` m 칸마다 가른다. 부품은 자르지 않고 자리도 옮기지 않는다. 칸마다 `solidSteps` 에 그대로 넘길 부품들과 도형을 준다. */
export function* cellPartSteps(parts, size) {
  const { index, ...whole } = parts.arrays(), { starts } = parts, count = whole.position.length / 3, cells = new Map();
  let first = 0;
  for (const [i, from] of starts.entries()) {
    if (i % 400 === 399) yield;
    const end = starts[i + 1] ?? count, begin = first;
    while (first < index.length && index[first] < end) first += 3;
    if (end === from) continue;
    let x = 0, z = 0;
    for (let at = from; at < end; at++) { x += whole.position[at * 3]; z += whole.position[at * 3 + 2]; }
    const key = Math.floor(x / (end - from) / size) + ':' + Math.floor(z / (end - from) / size);
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { rows: [], corners: 0, faces: 0 });
    cell.rows.push([from, end, begin, first]);
    cell.corners += end - from; cell.faces += first - begin;
  }
  const made = [];
  for (const { rows, corners, faces } of cells.values()) {
    const arrays = Object.fromEntries(Object.keys(whole).map(name => [name, new Float32Array(corners * 3)])), own = new (corners > 65535 ? Uint32Array : Uint16Array)(faces), firsts = [];
    let at = 0, face = 0;
    for (const [from, end, begin, last] of rows) {
      firsts.push(at);
      for (const [name, array] of Object.entries(arrays)) for (let k = from * 3; k < end * 3; k++) array[at * 3 + k - from * 3] = whole[name][k];
      for (let k = begin; k < last; k++) own[face++] = index[k] - from + at;
      at += end - from;
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, array] of Object.entries(arrays)) geometry.setAttribute(name, new THREE.BufferAttribute(array, 3));
    made.push({ geometry: geometry.setIndex(new THREE.BufferAttribute(own, 1)), starts: firsts, arrays: () => ({ ...arrays, index: own }) });
    yield;
  }
  return made;
}

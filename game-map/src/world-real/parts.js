import * as THREE from 'three';
import { drain } from './steps.js';
import { staged } from './stage-paint.js';
import { farParts } from './wall-far.js';
import { bytes, colorBytes } from './small-attributes.js';

function halves4(values, fill = THREE.DataUtils.toHalfFloat(1)) {
  const count = values.length / 3, out = new Uint16Array(count * 4);
  for (let i = 0; i < count; i++) {
    out[i * 4] = THREE.DataUtils.toHalfFloat(values[i * 3]);
    out[i * 4 + 1] = THREE.DataUtils.toHalfFloat(values[i * 3 + 1]);
    out[i * 4 + 2] = THREE.DataUtils.toHalfFloat(values[i * 3 + 2]);
    out[i * 4 + 3] = fill;
  }
  const attribute = new THREE.Float16BufferAttribute([], 4);
  attribute.array = out;
  attribute.count = count;
  return attribute;
}

// A box whose edges are cut. Each corner has one vertex for each of its three faces, so light rolls over the edges.
const corners = Array.from({ length: 24 }, (_, index) => ({ sign: [1, 2, 4].map(bit => index / 3 & bit ? 1 : -1), axis: index % 3 }));
const boxFaces = (() => {
  const id = (sign, axis) => ((sign[0] > 0) + (sign[1] > 0) * 2 + (sign[2] > 0) * 4) * 3 + axis, faces = [], signs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const put = (axis, value, rest) => { const sign = []; sign[axis] = value; sign[(axis + 1) % 3] = rest[0]; sign[(axis + 2) % 3] = rest[1]; return sign; };
  for (let axis = 0; axis < 3; axis++) {
    for (const value of [-1, 1]) faces.push(signs.map(rest => id(put(axis, value, rest), axis)));
    for (const [p, q] of signs) faces.push([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([run, side]) => id(put(axis, run, [p, q]), (axis + 1 + side) % 3)));
  }
  for (const value of [-1, 1]) for (const rest of signs) faces.push([0, 1, 2].map(axis => id(put(0, value, rest), axis)));
  // Every face turns its front outwards.
  const at = index => new THREE.Vector3(...corners[index].sign.map((sign, axis) => sign * (axis === corners[index].axis ? 1 : .8)));
  return faces.flatMap(face => {
    const [a, b, c] = face.map(at), out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.add(b).add(c)) > 0, ring = out ? face : face.toReversed();
    return ring.slice(2).flatMap((_, step) => [ring[0], ring[step + 1], ring[step + 2]]);
  });
})();
const sharpBoxFaces = [0, 1, 2].flatMap(axis => boxFaces.slice(axis * 36, axis * 36 + 12));

const up = new THREE.Vector3(0, 1, 0), point = new THREE.Vector3(), face = new THREE.Vector3(), turn = new THREE.Quaternion(), place = new THREE.Matrix4(), turned = new THREE.Matrix3(), tones = new Map();
const toneOf = hex => {
  if (!tones.has(hex)) tones.set(hex, new THREE.Color(hex));
  return tones.get(hex);
};

/** 이어 붙이는 칸 하나의 길이. 셋씩 넣으므로 3의 배수다. */
const streamed = 49152;
// Large static facades only append triples and triangle indices. Write the
// final GPU precision directly instead of growing several arrays of doubles.
// 큰 배열로 옮겨 가며 늘리면 공사장 담 한 조각에서 옮기는 일만 18ms라, 같은 크기의 칸을 이어 붙이고 끝에 한 번 옮긴다.
class Stream {
  length = 0;
  full = [];
  used = 0;
  constructor(Type) { this.data = new Type(streamed); }
  push(x, y, z) {
    if (this.used === streamed) { this.full.push(this.data); this.data = new this.data.constructor(streamed); this.used = 0; }
    this.data[this.used++] = x;
    this.length++;
    if (y === undefined) return;
    this.data[this.used++] = y;
    this.data[this.used++] = z;
    this.length += 2;
  }
  take() {
    const whole = new this.data.constructor(this.length);
    this.full.forEach((data, index) => whole.set(data, index * streamed));
    whole.set(this.data.subarray(0, this.used), this.full.length * streamed);
    return whole;
  }
}

const barFrom = new THREE.Vector3(), barAlong = new THREE.Vector3(), barPlace = new THREE.Matrix4(), bars = new Map();
/** 굵기가 고른 막대는 길이만 다르므로 (굵기, 변 수)마다 원기둥 하나를 두고 양 끝의 높이만 고쳐 쓴다. 난간 하나에 원기둥을 새로 빚으면 막대를 옮겨 적는 시간의 다섯 배가 든다.
 * 돌려준 원기둥은 다음 막대에서 다시 쓰므로 곧바로 옮겨 적는다. */
function straightBar(radius, length, sides) {
  const key = radius + '/' + sides;
  let made = bars.get(key);
  if (!made) {
    const { attributes, index } = new THREE.CylinderGeometry(radius, radius, 2, sides).translate(0, 1, 0), at = attributes.position.array;
    bars.set(key, made = { attributes, index, tops: Uint32Array.from(at.keys()).filter(i => i % 3 === 1 && at[i] > 1), feet: Uint32Array.from(at.keys()).filter(i => i % 3 === 1 && at[i] <= 1) });
  }
  const { attributes: { position: { array } }, tops, feet } = made, half = Math.fround(length / 2);
  for (let i = 0; i < tops.length; i++) array[tops[i]] = half + length / 2;
  for (let i = 0; i < feet.length; i++) array[feet[i]] = length / 2 - half;
  return made;
}

const corner = new THREE.Vector3(), edge = new THREE.Vector3(), other = new THREE.Vector3();
/** 삼각형마다 따로 적은 꼭짓점의 방향. BufferGeometry.computeVertexNormals 와 같은 셈이다. */
function flatNormals(positions) {
  const normals = new Float32Array(positions.length), at = i => Math.fround(positions[i]);
  for (let i = 0; i + 8 < positions.length; i += 9) {
    corner.set(at(i + 3), at(i + 4), at(i + 5));
    edge.set(at(i + 6), at(i + 7), at(i + 8)).sub(corner);
    edge.cross(other.set(at(i), at(i + 1), at(i + 2)).sub(corner));
    const x = Math.fround(edge.x), y = Math.fround(edge.y), z = Math.fround(edge.z), share = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
    for (let k = i; k < i + 9; k += 3) { normals[k] = x * share; normals[k + 1] = y * share; normals[k + 2] = z * share; }
  }
  return normals;
}

/** Many small solid parts in one geometry. Each part has its colour, its roughness, how metallic it is and how it shines at night. */
export class Parts {
  position = [];
  normal = [];
  color = [];
  finish = [];
  index = [];
  /** 부품마다의 첫 꼭짓점. 먼 모습을 구할 때 부품을 가른다(detail-range/solids.js). */
  starts = [];
  /** 사람이나 지붕처럼 작은 부품이 모여 하나로 읽히는 것. `from`~`to` 번째 부품이고, 멀리서는 부품 대신 적어 둔 `boxes` 로 선다. `matched` 면 상자의 색을 모형에서 구한다. */
  figures = [];

  static streamed() {
    const parts = new Parts();
    for (const name of ['position', 'normal', 'color', 'finish']) parts[name] = new Stream(Float32Array);
    parts.index = new Stream(Uint32Array);
    return parts;
  }

  /** `move` is a matrix or a place [x, y, z]. */
  add(geometry, move, hex, { rough = .62, metal = 0, glow = 0, flip } = {}) {
    // 적어 두고 나중에 짓는 부품은 모양을 만드는 함수로 준다.
    if (typeof geometry === 'function') geometry = geometry();
    const start = this.position.length / 3, matrix = move?.isMatrix4 ? move : place.makeTranslation(...move ?? [0, 0, 0]), { length } = geometry.attributes.position.array;
    this.starts.push(start);
    this.lay(geometry, 0, length, matrix.elements, turned.getNormalMatrix(matrix).elements, toneOf(hex), rough, metal, glow);
    this.join(geometry, 0, geometry.index?.array.length ?? length / 3, start, matrix.determinant() < 0 !== Boolean(flip));
    return this;
  }

  /** `add` 를 꼭짓점 오천 개마다 쉬며 한다. */
  *addSteps(geometry, matrix, hex, { rough = .62, metal = 0, glow = 0, flip } = {}) {
    const start = this.position.length / 3, { length } = geometry.attributes.position.array, count = geometry.index?.array.length ?? length / 3, turn = turned.getNormalMatrix(matrix).elements.slice(), mirrored = matrix.determinant() < 0 !== Boolean(flip);
    this.starts.push(start);
    for (let from = 0; from < length; from += 15000) { this.lay(geometry, from, Math.min(length, from + 15000), matrix.elements, turn, toneOf(hex), rough, metal, glow); yield; }
    for (let from = 0; from < count; from += 30000) { this.join(geometry, from, Math.min(count, from + 30000), start, mirrored); yield; }
  }

  lay({ attributes }, from, end, m, n, { r, g, b }, rough, metal, glow) {
    const at = attributes.position.array, facing = attributes.normal.array, shade = attributes.color?.array;
    for (let i = from; i < end; i += 3) {
      const x = at[i], y = at[i + 1], z = at[i + 2], u = facing[i], v = facing[i + 1], w = facing[i + 2];
      const nx = n[0] * u + n[3] * v + n[6] * w, ny = n[1] * u + n[4] * v + n[7] * w, nz = n[2] * u + n[5] * v + n[8] * w, size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      this.position.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      this.normal.push(nx / size, ny / size, nz / size);
      // A baked shade (mesh-utils bakeVerticalAO) darkens the part's colour vertex by vertex.
      if (shade) this.color.push(r * shade[i], g * shade[i + 1], b * shade[i + 2]); else this.color.push(r, g, b);
      this.finish.push(rough, metal, glow);
    }
  }

  join(geometry, from, end, start, mirrored) {
    const index = geometry.index?.array, corner = i => start + (index ? index[i] : i);
    for (let i = from; i < end; i += 3) this.index.push(corner(i), corner(i + (mirrored ? 2 : 1)), corner(i + (mirrored ? 1 : 2)));
  }

  /** 이미 빚은 부품을 옮겨 붙인다. */
  copy(from, [x, y, z]) {
    const start = this.position.length / 3;
    for (const { from: first, to, boxes, matched } of from.figures) this.figures.push({ matched, from: this.starts.length + first, to: this.starts.length + to, boxes: boxes.map(each => ({ ...each, at: [each.at[0] + x, each.at[1] + y, each.at[2] + z] })) });
    for (const at of from.starts) this.starts.push(start + at);
    for (let i = 0; i < from.position.length; i += 3) this.position.push(from.position[i] + x, from.position[i + 1] + y, from.position[i + 2] + z);
    for (const name of ['normal', 'color', 'finish']) for (let i = 0; i < from[name].length; i += 3) this[name].push(from[name][i], from[name][i + 1], from[name][i + 2]);
    for (let i = 0; i < from.index.length; i += 3) this.index.push(start + from.index[i], start + from.index[i + 1], start + from.index[i + 2]);
    return this;
  }

  /** A box of [width, height, depth] around a middle point. `soft` is how much of each edge is cut. */
  box(size, middle, hex, { soft = .008, sharp = false, turn: angles, ...finish } = {}) {
    const start = this.position.length / 3;
    const cut = sharp ? 0 : Math.min(soft, size[0] * .3, size[1] * .3, size[2] * .3);
    this.starts.push(start);
    if (angles) turn.setFromEuler(new THREE.Euler(...angles));
    const { r, g, b } = toneOf(hex), rough = finish.rough ?? .62, metal = finish.metal ?? 0, glow = finish.glow ?? 0;
    const x = size[0] / 2, y = size[1] / 2, z = size[2] / 2;
    // The same 24 corners serve every mullion and wall panel. Reuse the vectors
    // instead of allocating an array and a normal for each corner.
    for (let i = 0; i < corners.length; i++) {
      const { sign, axis } = corners[i];
      point.set(sign[0] * (axis === 0 ? x : x - cut), sign[1] * (axis === 1 ? y : y - cut), sign[2] * (axis === 2 ? z : z - cut));
      face.set(0, 0, 0).setComponent(axis, sign[axis]);
      if (angles) { point.applyQuaternion(turn); face.applyQuaternion(turn); }
      this.position.push(point.x + middle[0], point.y + middle[1], point.z + middle[2]);
      this.normal.push(face.x, face.y, face.z);
      this.color.push(r, g, b);
      this.finish.push(rough, metal, glow);
    }
    for (const at of sharp ? sharpBoxFaces : boxFaces) this.index.push(start + at);
    return this;
  }

  /** A round bar between two points. */
  bar(from, to, radius, hex, { sides = 8, end = radius, ...finish } = {}) {
    const a = barFrom.set(...from), along = barAlong.set(...to).sub(a), length = along.length();
    const matrix = barPlace.makeRotationFromQuaternion(turn.setFromUnitVectors(up, along.divideScalar(length))).setPosition(a);
    return this.add(end === radius && length > 0 ? straightBar(radius, length, sides) : new THREE.CylinderGeometry(end, radius, length, sides).translate(0, length / 2, 0), matrix, hex, finish);
  }

  ball([width, height, depth], middle, hex, finish) {
    return this.add(new THREE.SphereGeometry(.5, 9, 7).scale(width, height, depth), middle, hex, finish);
  }

  /** Loose triangles, each with its own flat light. */
  flat(positions, hex, finish) {
    return this.add({ attributes: { position: { array: Float32Array.from(positions) }, normal: { array: flatNormals(positions) } } }, undefined, hex, finish);
  }

  /** A smooth skin over a grid of points. */
  skin(grid, hex, finish) {
    const geometry = new THREE.BufferGeometry(), wide = grid[0].length, index = [];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(grid.flat(2), 3));
    for (let row = 1; row < grid.length; row++) for (let at = 1; at < wide; at++) {
      const [a, b, c, d] = [(row - 1) * wide + at - 1, (row - 1) * wide + at, row * wide + at, row * wide + at - 1];
      index.push(a, b, c, a, c, d);
    }
    geometry.setIndex(index).computeVertexNormals();
    return this.add(geometry, undefined, hex, finish);
  }

  /** 더한 부품을 다시 읽거나 고치는 일. `PartsDraft` 에 적을 때는 앞의 부품을 다 지은 뒤에 한다. 쉬는 함수를 돌려줘도 된다. */
  later(work) {
    const steps = work(this);
    if (steps?.next) drain(steps);
    return this;
  }

  build(options) { return drain(this.buildSteps(options)); }

  /** 지금까지 쌓은 배열들. 이어 붙이는 칸에 쌓은 것은 한 배열로 옮겨 준다. */
  arrays() { return Object.fromEntries(['position', 'normal', 'color', 'finish', 'index'].map(name => [name, this[name].take?.() ?? this[name]])); }

  /** 큰 배열은 하나를 옮길 때마다 쉰다. */
  *buildSteps({ compact = false } = {}) {
    const geometry = new THREE.BufferGeometry(), stream = this.index instanceof Stream, wide = this.position.length > 6e4;
    const take = name => stream ? this[name].take() : this[name];
    if (compact) {
      const position = take('position'), verts = position.length / 3;
      geometry.setAttribute('position', stream ? new THREE.BufferAttribute(position, 3) : new THREE.Float32BufferAttribute(position, 3));
      if (wide) yield;
      geometry.setAttribute('normal', bytes(take('normal')));
      if (wide) yield;
      const color = take('color');
      let over = false;
      for (let i = 0; i < color.length; i++) if (color[i] > 1) { over = true; break; }
      geometry.setAttribute('color', over ? halves4(color) : colorBytes(color));
      if (wide) yield;
      geometry.setAttribute('finish', halves4(take('finish')));
      if (wide) yield;
      const index = take('index');
      if (stream) return geometry.setIndex(new THREE.BufferAttribute(verts > 65535 ? index : new Uint16Array(index), 1));
      return geometry.setIndex(verts <= 65535 ? new THREE.BufferAttribute(new Uint16Array(index), 1) : index);
    }
    if (stream) {
      for (const name of ['position', 'normal', 'color', 'finish']) {
        geometry.setAttribute(name, new THREE.BufferAttribute(this[name].take(), 3));
        if (wide) yield;
      }
      const index = this.index.take();
      return geometry.setIndex(new THREE.BufferAttribute(this.position.length / 3 > 65535 ? index : new Uint16Array(index), 1));
    }
    for (const name of ['position', 'normal', 'color', 'finish']) {
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], 3));
      if (wide) yield;
    }
    return geometry.setIndex(this.index);
  }
}

/** 지금까지 더한 꼭짓점의 수를 나중에 돌려주는 함수. 적어 두는 중이면 앞의 부품을 다 지은 때의 수다. */
export function laidSoFar(parts) {
  let count;
  parts.later(made => { count = made.position.length / 3; });
  return () => count;
}

/** `from()` 번째 꼭짓점부터 더한 부품을 땅 `floor` 에 가까울수록 어둡게 한다. 아래 `reach` m 에 앉은 먼지와 길의 그늘이다. */
export const soot = (parts, from, floor, reach, bottom, bend = .55) => parts.later(function* (made) {
  for (let at = from(), count = made.position.length / 3; at < count; at += 5000) { darken(made, at, Math.min(count, at + 5000), floor, reach, bottom, bend); yield; }
});
function darken({ position, color }, at, end, floor, reach, bottom, bend) {
  for (; at < end; at++) {
    const shade = bottom + (1 - bottom) * Math.min(1, Math.max(0, (position[at * 3 + 1] - floor) / reach)) ** bend;
    for (let k = 0; k < 3; k++) color[at * 3 + k] *= shade;
  }
}

const draftStep = 9e3;
/** 명소를 그리는 함수가 더하는 부품을 적어 두었다가 `steps()` 로 꼭짓점 삼천 개씩 `parts` 에 짓는다. 외벽 하나에 부품이 수천 개인 명소는 한 번에 지으면 한 장을 넘긴다.
 * 부품의 차례는 그대로라 도형이 바이트까지 같다. 그리는 도중에 배열을 읽으면 그때까지 적은 것을 바로 짓는다. */
export class PartsDraft {
  calls = [];
  constructor(parts) { this.parts = parts; }
  put(name, args) { this.calls.push(name, args); return this; }
  add(geometry, move, ...rest) { return this.put('add', [geometry, move?.isMatrix4 ? move.clone() : move, ...rest]); }
  copy(...args) { return this.put('copy', args); }
  box(...args) { return this.put('box', args); }
  bar(...args) { return this.put('bar', args); }
  ball(...args) { return this.put('ball', args); }
  flat(...args) { return this.put('flat', args); }
  skin(...args) { return this.put('skin', args); }
  later(work) { return this.put('later', [work]); }
  get settled() { drain(this.steps()); return this.parts; }
  /** 적은 것을 나눠 짓고 도형까지 만든다. */
  *buildSteps() { yield* this.steps(); return yield* this.parts.buildSteps(); }
  get position() { return this.settled.position; }
  get normal() { return this.settled.normal; }
  get color() { return this.settled.color; }
  get finish() { return this.settled.finish; }
  get index() { return this.settled.index; }
  get starts() { return this.settled.starts; }
  get figures() { return this.settled.figures; }
  arrays() { return this.settled.arrays(); }

  /** 부른 때까지 적은 것만 짓는 일을 돌려준다. */
  steps() {
    const { calls, parts } = this;
    this.calls = [];
    return laySteps(parts, calls);
  }
}

function* laySteps(parts, calls) {
  let from = parts.position.length;
  for (let at = 0; at < calls.length; at += 2) {
    const steps = calls[at] === 'later' ? calls[at + 1][0](parts) : parts[calls[at]](...calls[at + 1]);
    if (steps?.next) yield* steps;
    if (parts.position.length - from > draftStep) { from = parts.position.length; yield; }
  }
}

/** `build` 가 쌓는 부품들을 하나로 묶어, 멀리서는 `boxes` 로 세운다. 적어 두고 나중에 짓는 묶음(PartsDraft)은 지을 때 부품의 번호가 정해진다. */
export function figured(parts, boxes, build, { matched = false } = {}) {
  const figure = { boxes, matched }, mark = key => { const note = own => { figure[key] = own.starts.length; if (key === 'to') own.figures.push(figure); }; if (parts.later) parts.later(note); else note(parts); };
  mark('from');
  build();
  mark('to');
}

/** 따로 지은 부분을 옮겨 붙인다. 부품마다의 마감은 그대로 둔다. */
export function joinSection(parts, section, matrix) {
  const pieces = section.steps();
  parts.later(function* (made) {
    yield* pieces;
    const geometry = yield* section.parts.buildSteps(), finish = geometry.attributes.finish.array;
    yield* made.addSteps(geometry, matrix, '#ffffff');
    for (let i = 0, start = made.finish.length - finish.length; i < finish.length; i++) made.finish[start + i] = finish[i];
  });
}

/** 마감의 네 번째 성분은 묶으면서 옮긴 높이 + 1이다(part-spans.js). 묶지 않은 모형은 비어 있어 1로 읽힌다. */
/** 전용 모형의 불빛 값이 이보다 작은 유리는 꺼진 방이다. 꺼진 유리는 0.12와 0.15로, 켜진 창은 0.186부터 적혀 있다. 일반 건물의 꺼진 창처럼 빛을 내지 않는다. */
export const unlitGlass = .17;
/** 건물 한 채의 모형에 쓰는 재질. 멀어지면 LOD 와 임포스터의 셰이더로 그린다. */
const models = new Map([...['Building parts', 'Seoul civic buildings', 'Far Lotte World Tower', 'N Seoul Tower', '관훈동 민씨 가옥'].map(name => [name, 'landmark']), ['Facade civic', 'wall'], ['Footbridges', 'bridge'], ['Rail bridge piers', 'rail'], ['Rail works', 'rail']]);
/** The one material of all parts. Dust gathers near the ground and paint wears unevenly. `lamp` is a tube of light above the parts: half its length, its height and its depth. */
export function partsMaterial(name, detail, lamp) {
  const material = new THREE.MeshStandardMaterial({ name, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), dusk = { value: 0 };
  material.userData.dusk = dusk;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { partDetail: { value: detail }, partDusk: dusk });
    shader.uniforms.partUnlit = { value: name === 'Building parts' ? unlitGlass : 0 };
    shader.uniforms.partLamp = { value: new THREE.Vector3(...lamp) };
    shader.vertexShader = 'attribute vec4 finish; varying vec3 partFinish, partAt; varying float partLit; uniform vec3 partLamp;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      partFinish = finish.xyz; partAt = position - vec3(0., finish.w - 1., 0.);
      vec3 toLamp = vec3(clamp(partAt.x, -partLamp.x, partLamp.x), partLamp.yz) - partAt;
      partLit = max(0., dot(normalize(toLamp), normal) * .85 + .15) / (.5 + dot(toLamp, toLamp));`);
    shader.fragmentShader = 'varying vec3 partFinish, partAt; varying float partLit; uniform sampler2D partDetail; uniform float partDusk, partUnlit;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float partWorn = texture2D(partDetail, vec2(partAt.x + partAt.z * .6, partAt.y + partAt.z * .8) / 1.7).r;
        float partDust = (1. - smoothstep(.0, .5, partAt.y)) * smoothstep(.25, .65, partWorn + .2) * step(abs(partFinish.z), .01);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1. + (partWorn - .5) * .34 * smoothstep(.45, .9, partFinish.x)), vec3(.20, .18, .155), partDust * .5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(partFinish.x + (partWorn - .5) * .12 + partDust * .3, .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = partFinish.y * (1. - partDust * .5);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vec3(max(0., partFinish.z)) + partLit * vec3(5.2, 4.4, 3.2)) * partDusk + step(partUnlit, -partFinish.z) * max(0., -partFinish.z) * vec3(1., .70, .36) * partDusk;');
  };
  if (!models.has(name)) return material;
  // 위의 글과 farParts 는 꼭짓점 색을 three.js 의 조각으로만 읽는다. 색이 세 칸인 모형과 네 칸인 모형이 셰이더를 함께 쓴다(tools/three-colour-programs.mjs).
  material.userData.opaqueColour = true;
  return staged(material, models.get(name), farParts(detail, dusk, name === 'Building parts' ? unlitGlass : 0));
}

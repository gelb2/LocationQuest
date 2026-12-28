// 합친 메쉬에서 건물 한 채, 다리 한 칸을 잘라 낸 조각. 지도가 만든 지오메트리를 평면으로 자르고 UV 같은 값은 자른 자리에서 이어 준다.
// 조각의 버퍼와 자르는 동안의 작업 자리(work.js)는 로딩 때 만들어 두고 돌려 쓴다.
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { drawRules } from '../shared/draw-rules.js';
import { castLayer } from '../shared/unit-layers.js';
import { stagesOf } from '../world-real/stage-paint.js';
import { ringSide } from '../world-real/stand-ring.js';
import { clip, clipEach, clipRoom, clipShort, copied } from './clip.js';
import { cutBuffers } from './cut-buffers.js';
import { boxStep } from './cut-job.js';
import { view } from './effect-view.js';
import { worldBox } from './shadow-patch.js';
import { locate } from './shown.js';
import { battleWork, fieldNames, fields } from './work.js';

// 지도 메쉬가 쓰는 속성과 성분 수. 방향은 부호 있는 네 바이트, 색은 반정밀도 실수 넷이다.
// 색의 성분 수가 원래 물건과 다르면 같은 재질에 셰이더가 한 벌 더 생겨 무너지는 순간에 만들어진다.
const shapes = {
  wall: { position: 3, normal: 4, uv: 2, rim: 3, skin: 4, tint: 4, trim: 4 },
  painted: { position: 3, normal: 4, uv: 2, color: 4 },
  plain: { position: 3, normal: 4, uv: 2 },
  detail: { position: 3, normal: 3, uv: 2, color: 3, finish: 3, skin: 4, tint: 4, trim: 4, rim: 3 },
};
const typed = name => name === 'normal' ? Int8Array : name === 'skin' || name === 'tint' || name === 'trim' ? Uint8Array : Float32Array;

/** 삼각형 목록의 속성마다 성분 수. 전용 모형의 속성(finish, skin 따위)은 그 모형의 것을 그대로 잇는다. */
const widths = { position: 3, normal: 3, uv: 2, rim: 3, color: 3 };
/** 제작기 벽의 마감 번호 `slot` 은 부품 모형의 `skin` 과 폭이 같고 한 메쉬에 함께 있지 않다. 같은 자리에 담는다. */
const seat = name => name === 'slot' ? 'skin' : name;
const namesOf = from => Object.keys(from).filter(name => from[name]?.length !== undefined), widthOf = (from, name) => widths[name] ?? from[name].length / from.count;
const blankSoup = (attributes, count) => Object.fromEntries([['count', count], ...Object.entries(attributes).map(([name, { itemSize }]) => [seat(name), new Float32Array(count * (widths[name] ?? itemSize))])]);

export { clip, clipEach, copied };

const p = new T.Vector3(), n = new T.Vector3(), m = new T.Matrix4(), turn = new T.Matrix3();

/** 도형과 메시를 바로 버리던 파괴 계산에서만 쓴다. 원본 삼각형의 네 번째 노멀 성분은 패딩이다. */
export function cutSource(batch, material, { cast = false, receive = true } = {}) {
  if (!batch.positions.length) return undefined;
  for (let i = 0; i < 8; i++) Math.random(); // 도형과 메시의 UUID
  return { cutBatch: batch, material, castShadow: cast, receiveShadow: receive, isMesh: true, userData: {} };
}
const railBox = new T.BoxGeometry(), east = new T.Vector3(1, 0, 0), bearing = new T.Quaternion();
const railAt = new T.Vector3(), railScale = new T.Vector3(), railDir = new T.Vector3();
function railMatrix(i, matrix) {
  const [a, b, width, height] = this.positions[i];
  railDir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  railAt.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  railScale.set(railDir.length(), height, width);
  bearing.setFromUnitVectors(east, railDir.normalize());
  matrix.compose(railAt, bearing, railScale);
  // 기본 InstancedMesh의 행렬도 Float32로 저장된다.
  for (let k = 0; k < 16; k++) matrix.elements[k] = Math.fround(matrix.elements[k]);
}
const collector = {
  children: [], cars: [],
  add(mesh) { this.children.push(mesh); },
  addCutBoxes(positions, material) {
    for (let i = 0; i < 12; i++) Math.random(); // 상자·인스턴스·배치용 물체 UUID
    this.children.push({ geometry: railBox, material, positions, isInstancedMesh: true, count: positions.length, getMatrixAt: railMatrix });
  },
  addCutBatch(batch, material, options) {
    const source = cutSource(batch, material, options);
    if (source) this.children.push(source);
    return source;
  },
};
/** 한 동 또는 교량 한 칸씩 동기식으로 삼각형까지 읽고 반환한다. */
export function cutCollector(cutTrims) {
  collector.children.length = collector.cars.length = 0;
  collector.cutTrims = cutTrims;
  return collector;
}

/** 묶음의 값 `length` 개를 작업 자리에 옮긴다. 담지 않은 꼬리는 0 이다. */
function carry(work, out, name, source, length) {
  const array = out[name] = work.buffers[name], from = out.first * fields[name], total = out.count * fields[name];
  for (let i = 0; i < total; i++) array[from + i] = i < length ? source[i] : 0;
}
/** 지도 묶음의 색(바이트 또는 반정밀도 실수 넷)을 세 실수로 옮긴다. */
function paint(array, from, { array: packed, length }) {
  for (let i = 0; i < length / 4; i++) for (let c = 0; c < 3; c++) array[from + i * 3 + c] = packed instanceof Uint8Array ? packed[i * 4 + c] / 255 : T.DataUtils.fromHalfFloat(packed[i * 4 + c]);
  return array;
}
function batchSoup(batch, x, y, z, work) {
  const count = batch.positions.length / 3, original = batch.positions.array, packed = batch.normals.array;
  let out, position, normal, base = 0;
  if (work) {
    out = work.open();
    work.need(count);
    out.count = count;
    base = out.first * 3;
    position = out.position = work.buffers.position;
    normal = out.normal = work.buffers.normal;
  } else {
    position = new Float32Array(count * 3);
    normal = new Float32Array(count * 3);
  }
  for (let i = 0; i < count; i++) {
    const k = i * 3, to = base + k;
    position[to] = original[k] + x;
    position[to + 1] = original[k + 1] + y;
    position[to + 2] = original[k + 2] + z;
    for (let c = 0; c < 3; c++) normal[to + c] = Math.max(-1, packed[i * 4 + c] / 127);
  }
  const { uvs, rimValues, skins, tints, trims, colors } = batch;
  if (work) {
    carry(work, out, 'uv', uvs?.array, uvs?.length ?? 0);
    if (rimValues.length) carry(work, out, 'rim', rimValues.array, rimValues.length);
    if (skins.length) { carry(work, out, 'skin', skins.array, skins.length); carry(work, out, 'tint', tints.array, tints.length); carry(work, out, 'trim', trims.array, trims.length); }
    if (colors) out.color = paint(work.buffers.color, base, colors);
    work.seal(out, count);
    return out;
  }
  out = { count, position, normal, uv: uvs?.view ?? new Float32Array(count * 2) };
  if (rimValues.length) out.rim = rimValues.view;
  if (skins.length) { out.skin = skins.view; out.tint = tints.view; out.trim = trims.view; }
  if (colors) out.color = paint(new Float32Array(count * 3), 0, colors);
  return out;
}

const origin = [0, 0, 0];
/** 재질마다 원래 물건의 색 성분 수. */
const painted = new WeakMap();
/** 작업 자리에 담을 수 있는 속성만 있는지. */
function known(attributes) {
  for (const name in attributes) if (!Object.hasOwn(fields, seat(name))) return false;
  return true;
}
const plain = attribute => attribute.array && !attribute.isInterleavedBufferAttribute && (!attribute.normalized || attribute.array instanceof Uint8Array || attribute.array instanceof Int8Array);
/** 색인은 풀고, 인스턴스는 펼친다. `shift` 만큼 옮긴다. `work` 를 주면 새 배열 대신 작업 자리에 담는다. */
export function soup(mesh, shift = origin, only, work, start = 0, some) {
  const dx = shift[0], dy = shift[1], dz = shift[2];
  if (mesh.cutBatch) return batchSoup(mesh.cutBatch, dx, dy, dz, work);
  const { geometry } = mesh, { attributes } = geometry;
  if (attributes.color && mesh.material) painted.set(mesh.material, attributes.color.itemSize);
  const { position, normal } = attributes, index = geometry.index, per = some ?? only?.length ?? index?.count ?? position.count;
  const copies = mesh.isInstancedMesh ? mesh.count : 1, count = per * copies;
  let out, base = 0;
  if (work && known(attributes)) {
    out = work.open();
    work.need(count);
    out.count = count;
    base = out.first;
    out.position = work.buffers.position;
    out.normal = work.buffers.normal;
    out.uv = work.buffers.uv;
    if (!attributes.uv) out.uv.fill(0, base * 2, (base + count) * 2);
    for (const name in attributes) if (name !== 'position' && name !== 'normal') out[seat(name)] = work.buffers[seat(name)];
  } else {
    work = undefined;
    out = blankSoup({ ...attributes, uv: attributes.uv ?? { itemSize: 2 } }, count);
  }
  // 배열을 그대로 읽을 수 있으면 꼭짓점마다 함수를 부르지 않는다. 7만 5천 점짜리 모형에서 27ms가 걸리던 일이다.
  if (!mesh.isInstancedMesh && Object.values(attributes).every(plain)) {
    for (const name in attributes) {
      const { array, itemSize, normalized } = attributes[name], full = normalized ? array instanceof Int8Array ? 127 : 255 : 1, size = widths[name] ?? itemSize, into = out[seat(name)], ids = index?.array;
      const move = name === 'position';
      for (let i = 0, to = base * size; i < per; i++, to += size) {
        const k = only ? only[i] : start + i, from = (ids ? ids[k] : k) * itemSize;
        for (let c = 0; c < size; c++) into[to + c] = normalized ? Math.max(-1, array[from + c] / full) : array[from + c];
        if (move) { into[to] = array[from] + dx; into[to + 1] = array[from + 1] + dy; into[to + 2] = array[from + 2] + dz; }
      }
    }
    work?.seal(out, count);
    return out;
  }
  for (let copy = 0, to = base; copy < copies; copy++) {
    if (mesh.isInstancedMesh) { mesh.getMatrixAt(copy, m); turn.getNormalMatrix(m); }
    for (let i = 0; i < per; i++, to++) {
      const k = only ? only[i] : start + i, at = index ? index.getX(k) : k;
      p.fromBufferAttribute(position, at); n.fromBufferAttribute(normal, at);
      if (mesh.isInstancedMesh) { p.applyMatrix4(m); n.applyMatrix3(turn).normalize(); }
      out.position[to * 3] = p.x + dx; out.position[to * 3 + 1] = p.y + dy; out.position[to * 3 + 2] = p.z + dz;
      n.toArray(out.normal, to * 3);
      for (const name in attributes) {
        if (name === 'position' || name === 'normal') continue;
        const attribute = attributes[name], size = widths[name] ?? attribute.itemSize, into = out[seat(name)];
        for (let c = 0; c < size; c++) into[to * size + c] = attribute.getComponent(at, c);
      }
    }
  }
  work?.seal(out, count);
  return out;
}
/** 합친 메쉬의 한 구간만. */
export const soupOf = (mesh, start, count, shift) => soup({ geometry: { attributes: mesh.geometry.attributes } }, shift, undefined, undefined, start, count);

const opaque = T.DataUtils.toHalfFloat(1);
/** 칸의 속성 하나. 그래픽 연결이 있으면 GPU 에만 둔다(cut-buffers.js). 잔해 벽의 자리는 전차가 밟은 칸을 지우며 되읽으므로 배열을 남긴다. */
function seatFor(kind, name, room, size, half = kind !== 'detail' && name === 'color') {
  const Type = half ? Uint16Array : kind === 'detail' ? Float32Array : typed(name), normalized = kind !== 'detail' && name === 'normal';
  if (gpu && !(kind === 'wall' && name === 'position')) return gpu.attribute(Type, size, room, normalized, half ? opaque : 0);
  if (half) { const color = new T.Float16BufferAttribute(room * size, size); color.array.fill(opaque); return color; }
  return new T.BufferAttribute(new Type(room * size), size, normalized);
}
/** 배열을 쥔 빈 도형. 구간을 골라 올리는 잔해 벽 묶음(ruin-walls.js)이 쓴다. */
export function blank(kind, room) {
  const geometry = new T.BufferGeometry();
  for (const [name, size] of Object.entries(shapes[kind])) geometry.setAttribute(name, name === 'color' ? new T.Float16BufferAttribute(room * size, size) : new T.BufferAttribute(new (typed(name))(room * size), size, name === 'normal'));
  geometry.attributes.color?.array.fill(T.DataUtils.toHalfFloat(1));
  geometry.userData = { kind, room };
  geometry.setDrawRange(0, 0);
  return geometry;
}
/** 로딩 때 만들어 두는 조각 버퍼. 종류와 버텍스 수, 개수. 큰 벽과 단면은 4,200개씩 이어 담는다.
 * 개수는 을지로·홍대·신림에서 1분씩 싸우며 동시에 살아 있던 조각의 수와 크기로 정했다(2026-12-23).
 * plain 은 고가의 상판과 차선이다. 조각의 83%가 150개 이하이고, 고가가 가장 많은 조각에서 고가를 모두 한 칸씩 끊은 만큼(294·55·16칸)을 담는다. */
export const stock = [['wall', 900, 64], ['wall', 4200, 20], ['painted', 300, 192], ['painted', 1200, 128], ['painted', 4200, 88], ['plain', 150, 320], ['plain', 600, 96], ['plain', 4200, 32], ['detail', 300, 128], ['detail', 1200, 56], ['detail', 4200, 40]];
// 지도에서는 도형·메시·경계체를 함께 빌린다. 차폐 ID는 원래 건물로 다시 채운다.
const slots = new WeakMap();
let fixed, gpu;
function unlink(slot) {
  if (!slot.busy) return;
  const list = slot.owner?.cuts;
  if (list) {
    const at = list.indexOf(slot.mesh);
    if (at >= 0) { list.copyWithin(at, at + 1); list.pop(); }
  }
  slot.busy = false;
  slot.owner = slot.carrier = null;
  slot.shell.visible = false;
  slot.mesh.material = slot.fallback;
  slot.mesh.geometry.setDrawRange(0, 0);
}
/** 바뀐 구간 하나만 올린다. 구간 객체는 속성마다 하나를 계속 쓴다. */
function upload(attribute, length) {
  if (attribute.isGLBufferAttribute) { gpu.send(attribute, length); return; }
  const range = attribute.range ??= { start: 0, count: 0 };
  range.start = 0;
  range.count = length;
  attribute.updateRanges.length = 0;
  attribute.updateRanges.push(range);
  attribute.needsUpdate = true;
}
const ends = drawRules({ battle: true, touch: true }), sight = new Float64Array(6);
/** 층에 실려 떨어지는 조각의 빠르기(m/초). 가림을 견줄 때 이만큼 넓게 본다. 멈춘 조각은 넓히지 않는다. */
const falling = 25;
/** 조각의 상자를 지금 자리에 옮겨 세계 좌표의 네모로 적는다. */
function boxHere({ min, max }, e) {
  for (let axis = 0; axis < 3; axis++) {
    const x = e[axis], y = e[axis + 4], z = e[axis + 8], middle = e[axis + 12] + (x * (min.x + max.x) + y * (min.y + max.y) + z * (min.z + max.z)) / 2;
    const half = (Math.abs(x) * (max.x - min.x) + Math.abs(y) * (max.y - min.y) + Math.abs(z) * (max.z - min.z)) / 2;
    sight[axis] = middle - half; sight[axis + 3] = middle + half;
  }
}
/** 조각도 거리 끝, 화면 밖, 건물에 가림의 차례로 거른다. 건물의 벽은 조각의 벽이 서는 원(stand-ring.js) 안에서만 그린다. 원 밖에는 먼 상자가 선다. */
function pickCut(slot) {
  const { mesh } = slot, { geometry: { boundingBox } } = mesh;
  mesh.intersectsFrustum = from => {
    if (boundingBox.isEmpty()) return view.rehearsing;
    boxHere(boundingBox, mesh.matrixWorld.elements);
    if (mesh.userData.ringed && !view.rehearsing && view.holds(from) && ringSide(sight[0], sight[2], sight[3], sight[5]) === 2) return false;
    return view.drawn(from, sight[0], sight[1], sight[2], sight[3], sight[4], sight[5], slot.painted && slot.owner?.house?.state !== 'intact' ? ends.deck.impostor.m : slot.end, slot.calm > 1 ? undefined : falling);
  };
}
function makeCutSlot(bin) {
  const { kind, room } = bin;
  const geometry = new T.BufferGeometry();
  for (const [name, size] of Object.entries(shapes[kind])) geometry.setAttribute(name, seatFor(kind, name, room, size));
  if (kind === 'detail') {
    geometry.setAttribute('slot', geometry.attributes.skin);
    // 전용 모형의 색은 성분이 셋이거나 넷이다. 조각을 내줄 때 원래 재질에 맞는 쪽을 붙인다.
    geometry.colors = { 3: geometry.attributes.color, 4: seatFor(kind, 'color', room, 4, true) };
  }
  geometry.userData = { kind, room, cutSlot: true, picked: true, count: 1 };
  geometry.setAttribute('coverOwner', new T.BufferAttribute(new Uint16Array(room), 1));
  geometry.setDrawRange(0, 0);
  geometry.boundingBox = new T.Box3();
  geometry.boundingSphere = new T.Sphere();
  const mesh = new T.Mesh(geometry, null), shell = new T.Group();
  mesh.castShadow = mesh.receiveShadow = true;
  shell.userData.unit = true;
  shell.visible = false;
  shell.matrixAutoUpdate = false;
  shell.add(mesh);
  const slot = { bin, mesh, shell, owner: null, carrier: null, busy: false, order: 0, resting: false, calm: 0, drawn: -1, end: ends.ruin.end.m, painted: false, place: new Float32Array(16), laid: new Float64Array(6) };
  pickCut(slot);
  // 장면에서는 같은 자리에 둔다. 층이나 교량의 변환과 가시성만 가져온다.
  shell.updateMatrixWorld = function () {
    if (!slot.busy) return;
    for (let at = slot.carrier; at; at = at.parent) if (!at.visible) { this.visible = false; return; }
    this.visible = true;
    if (slot.carrier) {
      locate(slot.carrier);
      this.matrix.copy(slot.carrier.matrixWorld);
    } else this.matrix.identity();
    T.Group.prototype.updateMatrixWorld.call(this, true);
  };
  slots.set(mesh, slot);
  return slot;
}
function fixedStock() {
  const bins = [];
  for (const [kind, room, count] of stock) {
    const bin = { kind, room };
    bin.pool = new ReusePool(count, () => makeCutSlot(bin), unlink);
    bins.push(bin);
  }
  return bins.sort((a, b) => a.room - b.room);
}
let sequence = 0, spilled = 0, inSight = null;
/** 거둔 칸의 순위. 작을수록 먼저 내준다. */
export const evictionNames = ['hidden', 'offscreen', 'unshown', 'rubble', 'falling', 'standing'];
const evicted = new Array(evictionNames.length).fill(0);
const bounds = new T.Sphere();
/** 화면에 드는지 묻는 함수. 카메라를 모르면 모두 보이는 것으로 친다. */
export function watchCuts(view) { inSight = view; }
/** 이만큼(m) 안에서 떨리는 조각은 멈춘 것으로 본다. 그림자 지도의 한 칸은 가장 촘촘할 때도 10cm 를 넘는다. 맞은 건물의 떨림은 몇 초에 걸쳐 잦아들어, 1mm 로 재면 선 벽 60장을 매 장 그림자에 다시 그렸다. */
const stillWithin = .03;
/** 한 장에 살필 칸을 고르는 자리. `slots(칸의 풀)` 이 주는 것만 살핀다. 비어 있으면 모두 살핀다. */
export const watched = { slots: undefined };
/** 그림자를 드리우며 열두 장 동안 제자리인 조각을 멈춘 것으로 옮기고, 그 뒤에 움직이거나 사라진 조각을 되돌린다. */
export function restCuts(shadows) {
  if (!fixed) return;
  for (let b = 0; b < fixed.length; b++) {
    const { pool } = fixed[b], items = watched.slots?.(pool) ?? pool.items;
    for (let i = 0; i < items.length; i++) {
      const slot = items[i], { mesh, place } = slot;
      const seen = slot.busy && slot.shell.visible && mesh.visible;
      if (!seen) {
        if (slot.resting) { slot.resting = false; shadows.stir(mesh, mesh.castShadow, slot.laid); }
        slot.calm = 0;
        continue;
      }
      const at = mesh.matrixWorld.elements, count = mesh.geometry.drawRange.count + slot.order * 1e6;
      let same = slot.drawn === count;
      for (let k = 0; same && k < 16; k++) same = Math.abs(place[k] - at[k]) < (k < 12 ? 1e-3 : stillWithin);
      if (same) {
        if (!slot.resting && ++slot.calm > 12 && mesh.layers.isEnabled(castLayer)) { slot.resting = true; worldBox(slot.laid, mesh.geometry.boundingBox, at); shadows.rest(mesh); }
        continue;
      }
      slot.drawn = count;
      slot.calm = 0;
      place.set(at);
      if (slot.resting) { slot.resting = false; shadows.stir(mesh, mesh.castShadow, slot.laid); }
    }
  }
}
export const cutEvictions = () => ({ ...Object.fromEntries(evictionNames.map((name, i) => [name, evicted[i]])), spilled, clipShort: clipShort() });
/** 멀쩡한 건물이나 상판의 그림인지. 닫힌 조각의 다리(`away`)는 돌아올 때 다시 지으므로 뺀다. */
export const stands = owner => owner?.house?.state === 'intact' && !owner.house.away;
function rank(slot) {
  // 무너지기 전의 건물에 붙은 벽이나 끊기지 않은 다리 상판이 빠지면 구멍이 난다. 숨겨 둔 깨진 단면은 먼저 내준다.
  if (stands(slot.owner)) return slot.mesh.userData.torn && !slot.mesh.visible ? 0 : 5;
  const { mesh, carrier } = slot;
  for (let at = carrier; at; at = at.parent) if (!at.visible) return 0;
  if (inSight) {
    bounds.copy(mesh.geometry.boundingSphere);
    if (carrier) { carrier.updateWorldMatrix(true, false); bounds.applyMatrix4(carrier.matrixWorld); }
    else bounds.center.addVectors(bounds.center, mesh.position);
    if (!inSight(bounds)) return 1;
  }
  if (!mesh.visible) return 2;
  // 운반하는 층이 없는 조각은 땅에 멈춘 잔해 벽이다.
  return carrier ? 4 : 3;
}
// `victim` 이 고른 칸의 순위.
let least = 0;
/** `count` 개가 들어가는 찬 칸 가운데 먼저 내줄 것. 숨긴 것, 화면 밖, 아직 켜지 않은 것, 땅에 멈춘 것, 무너지는 것, 서 있는 것 차례이고 같으면 오래된 것이다. */
function victim(kind, count) {
  let best;
  least = evictionNames.length;
  for (let b = 0; b < fixed.length; b++) {
    const bin = fixed[b];
    if (bin.kind !== kind || bin.room < count) continue;
    const { items } = bin.pool;
    for (let i = 0; i < items.length; i++) {
      const slot = items[i];
      if (!slot.busy) continue;
      const score = rank(slot);
      if (score < least || score === least && slot.order < best.order) { best = slot; least = score; }
    }
  }
  return best;
}
/** 맞는 칸이 모두 찼을 때 하나를 거둔다. */
function evict(kind, count) {
  const best = victim(kind, count);
  if (!best) throw new RangeError(`절단 조각 준비량 초과 ${kind} ${count}`);
  const { bin: { pool }, owner } = best;
  evicted[least]++;
  pool.overflow++;
  pool.retire(best);
  pool.release(best);
  owner?.lose?.(); // 떨어진 다리 조각은 일부만 남기지 않는다(strips.js)
  return pool;
}
function takeCut(kind, count, first) {
  let open;
  for (let b = 0; b < fixed.length; b++) {
    const bin = fixed[b];
    if (bin.kind === kind && bin.room >= count && bin.pool.active < bin.pool.items.length) { open = bin.pool; break; }
  }
  open ??= evict(kind, count);
  const slot = open.dequeue(), { mesh } = slot;
  slot.order = ++sequence;
  mesh.geometry.userData.stage?.seen.fill(0);
  slot.busy = true;
  slot.shell.visible = true;
  mesh.visible = true;
  mesh.userData.torn = false;
  mesh.name = '';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.layers.enable(castLayer);
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  mesh.scale.set(1, 1, 1);
  mesh.geometry.attributes.coverOwner.array.fill(0, 0, count);
  mesh.geometry.attributes.coverOwner.updateRanges.length = 0;
  mesh.geometry.attributes.coverOwner.needsUpdate = true;
  if (first) for (let i = 0; i < 4; i++) Math.random();
  return mesh;
}

/** 준비와 종료에만 장면에 걸고 뗀다. `stage(mesh)` 는 거리에 맞는 재질로 보내는 일을 메시에 건다(part-spans.js). */
export function mountPieces(parent, lifetime, fallback, stage) {
  const bins = fixed;
  if (!bins) return;
  lifetime.defer(() => {
    for (const bin of bins) {
      for (const slot of bin.pool.items) {
        if (slot.session !== lifetime) continue;
        unlink(slot);
        bin.pool.release(slot);
        slot.shell.removeFromParent();
        delete slot.mesh.onBeforeRender;
        delete slot.mesh.onAfterRender;
        slot.session = slot.fallback = slot.mesh.material = null;
      }
    }
  });
  for (const bin of bins) for (const slot of bin.pool.items) {
    if (slot.session && slot.session !== lifetime) { unlink(slot); bin.pool.release(slot); }
    slot.session = lifetime;
    slot.fallback = fallback;
    if (!slot.busy) slot.mesh.material = fallback;
    stage?.(slot.mesh);
    parent.add(slot.shell);
  }
}
export function bindPiece(mesh, carrier, owner = carrier.userData) {
  const slot = slots.get(mesh);
  slot.carrier = carrier;
  slot.owner = owner;
  // 이름을 받은 조각은 길의 시설(strips.js)이다. 길과 전용 모형의 몸은 안개가 다 덮을 때까지 서고, 보통 건물은 원 밖에서 먼 상자로 넘어간다. 상판에 칠한 줄은 땅의 줄과 같이 원 안에만 선다.
  const road = mesh.name || owner.house?.isDeck, own = owner.house?.special;
  slot.end = (road ? ends.deck : own && stagesOf(mesh.material)?.kind === 'landmark' ? ends.landmark : ends.ruin).end.m;
  // 끊긴 상판에 칠한 줄은 먼 모습이 없다. 상판이 임포스터로 바뀌는 자리에서 함께 빠진다.
  slot.painted = Boolean(road) && !stagesOf(mesh.material);
  mesh.userData.ringed = !road && !own || mesh.name.startsWith('Road ');
  (owner.cuts ??= []).push(mesh);
}
export function releaseCuts(owner) {
  while (owner?.cuts?.length) {
    const slot = slots.get(owner.cuts.at(-1));
    unlink(slot);
    slot.bin.pool.release(slot);
  }
}
/** `count` 개를 담을 칸의 크기. 가장 큰 칸보다 크면 가장 큰 칸이다. `open` 이면 그런 빈 칸의 수를 돌려준다. */
export function roomFor(kind, count, open = false) {
  let largest = 0, spare = 0;
  for (let b = 0; b < fixed.length; b++) if (fixed[b].kind === kind) largest = Math.max(largest, fixed[b].room);
  const size = Math.min(count, largest);
  if (!open) return size;
  for (let b = 0; b < fixed.length; b++) { const { pool, room: held } = fixed[b]; if (fixed[b].kind === kind && held >= size) spare += pool.items.length - pool.active; }
  return spare;
}
export const cutCounts = () => fixed?.map(({ kind, room, pool }) => ({ kind, room, ...pool.counts() })) ?? [];

/** `gl` 은 지도의 그래픽 연결. 연결이 바뀌면 칸도 새로 만든다. */
export function stockPieces(gl) {
  if (gl && !gpu?.fits(gl)) { gpu = cutBuffers(gl, Math.max(...stock.map(([, room]) => room))); fixed = undefined; }
  fixed ??= fixedStock();
  clipRoom();
  battleWork();
}
export const spare = () => fixed.flatMap(bin => bin.pool.items.filter(slot => !slot.busy).map(slot => slot.mesh.geometry));

function partKind(part) {
  for (const name in part) if (name !== 'count' && name !== 'first' && name !== 'coverOwner' && !Object.hasOwn(widths, name) && part[name]?.length !== undefined) return 'detail';
  return part.rim ? 'wall' : part.color ? 'painted' : 'plain';
}

// 긴 메쉬를 나눌 때 가리키기만 하는 기록. 배열은 원래 것을 함께 쓴다.
const block = Object.fromEntries([['count', 0], ['first', 0], ...fieldNames.map(name => [name, undefined])]);
// 작은 칸에 이어 담을 때의 가장 작은 토막. 이보다 작은 칸까지 쓰면 한 벽이 수십 칸을 차지한다.
const shortest = 1200;
/** 남은 `left` 개를 이번에 담을 크기. 맞는 빈 칸이 없으면 같은 종류의 작은 빈 칸에 이어 담는다.
 * 그것도 없으면 칸을 거두는데, 작은 칸 쪽에 덜 보이는 것이 있으면 그 크기로 나눈다. */
function room(kind, left) {
  let largest = 0, spare = 0;
  for (let b = 0; b < fixed.length; b++) {
    const bin = fixed[b];
    if (bin.kind !== kind) continue;
    if (bin.room > largest) largest = bin.room;
    if (bin.room > spare && bin.pool.active < bin.pool.items.length) spare = bin.room;
  }
  const size = Math.min(left, largest), small = Math.min(size, shortest);
  if (spare >= size) return size;
  if (spare >= small) { spilled++; return spare; }
  if (small === size) return size;
  victim(kind, size);
  const whole = least, other = victim(kind, small);
  if (!other || least >= whole || other.bin.room >= size) return size;
  spilled++;
  return other.bin.room;
}

/** 긴 난간·외벽은 고정 버퍼 한 칸보다 커도 삼각형 경계에서 이어 그린다. 잔해 벽은 마감 값을 실어도 `wall` 칸에 담는다. */
export function eachPiece(part, material, at, draw, kind = partKind(part)) {
  if (!part.count) return;
  const base = part.first ?? 0;
  for (let start = 0; start < part.count;) {
    const size = room(kind, part.count - start);
    if (!start && size === part.count) { draw(piece(part, material, at, true, kind)); return; }
    block.count = size;
    block.first = base + start;
    for (const name of fieldNames) block[name] = part[name];
    draw(piece(block, material, at, !start, kind));
    start += size;
  }
}

/** 이 조각에 없는 속성을 0 으로 비운다. 새 칸은 0 이고, 앞 조각이 적은 데까지만 지우고 올린다. */
function empty(attribute, array) {
  const { used = 0 } = attribute;
  if (!used) return;
  array.fill(0, 0, used);
  upload(attribute, used);
  attribute.used = 0;
}
const boxAt = new Float32Array(6), boxBytes = new Uint8Array(boxAt.buffer);
/** 작업 스레드가 잘라 둔 조각(cut-job.js 의 row)을 칸에 나눠 건다. 값이 이미 칸의 형식이라 옮겨 적지 않고 그대로 올린다. */
export function eachReady(bytes, row, material, draw) {
  for (let start = 0; start < row.count;) {
    const count = room('detail', row.count - start), mesh = takeCut('detail', count, !start), { geometry } = mesh;
    mesh.material = material;
    geometry.attributes.color = geometry.colors[row.paint];
    for (const name in geometry.attributes) {
      if (name === 'coverOwner' || name === 'slot') continue;
      const attribute = geometry.attributes[name], at = row.at[name], array = attribute.array ?? attribute.bench, length = count * attribute.itemSize;
      if (at === undefined) { empty(attribute, array); continue; }
      attribute.used = Math.max(attribute.used ?? 0, length);
      const width = array.BYTES_PER_ELEMENT, from = at + start * attribute.itemSize * width;
      if (attribute.isGLBufferAttribute) { gpu.place(attribute, bytes, from, length * width); continue; }
      new Uint8Array(array.buffer, array.byteOffset).set(bytes.subarray(from, from + length * width));
      upload(attribute, length);
    }
    const box = geometry.boundingBox.makeEmpty();
    for (let block = start / boxStep; block * boxStep < start + count; block++) {
      const from = row.boxes + block * 24;
      for (let i = 0; i < 24; i++) boxBytes[i] = bytes[from + i];
      box.expandByPoint(p.fromArray(boxAt, 0)).expandByPoint(p.fromArray(boxAt, 3));
    }
    geometry.setDrawRange(0, count);
    box.getBoundingSphere(geometry.boundingSphere);
    draw(mesh);
    start += count;
  }
}

/** 조각 하나의 메쉬. `origin` 이 조각의 원점이 된다. */
export function piece(part, material, at = origin, first = true, kind = partKind(part)) {
  const { count } = part, detail = kind === 'detail', base = part.first ?? 0, ox = at[0], oy = at[1], oz = at[2];
  if (!count) return undefined;
  const mesh = takeCut(kind, count, first), { geometry } = mesh;
  mesh.material = material;
  if (detail) geometry.attributes.color = geometry.colors[painted.get(material) ?? 3];
  const box = geometry.boundingBox.makeEmpty();
  for (const name in geometry.attributes) {
    if (name === 'coverOwner' || name === 'slot') continue;
    const attribute = geometry.attributes[name], size = attribute.itemSize, array = attribute.array ?? attribute.bench, from = part[name];
    if (!from && name !== 'color') { empty(attribute, array); continue; }
    attribute.used = Math.max(attribute.used ?? 0, count * size);
    if (name === 'color' && size === 4) for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) array[i * 4 + c] = T.DataUtils.toHalfFloat(from ? from[(base + i) * 3 + c] : 1);
    else if (!from) array.fill(1, 0, count * size);
    else if (name === 'normal' && !detail) for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) array[i * 4 + c] = Math.round(from[(base + i) * 3 + c] * 127);
    else if (name === 'position') {
      for (let i = 0, k = base * 3; i < count * 3; i += 3, k += 3) {
        array[i] = from[k] - ox; array[i + 1] = from[k + 1] - oy; array[i + 2] = from[k + 2] - oz;
        box.expandByPoint(p.fromArray(array, i));
      }
    }
    else if (!base && from.length === count * size) array.set(from);
    else {
      const k = base * size, stop = Math.max(0, Math.min(count * size, from.length - k));
      for (let i = 0; i < stop; i++) array[i] = from[k + i];
      array.fill(0, stop, count * size);
    }
    upload(attribute, count * size);
  }
  geometry.setDrawRange(0, count);
  box.getBoundingSphere(geometry.boundingSphere);
  return mesh;
}
/** 다 쓴 조각의 버퍼를 돌려준다. */
export function giveBack(root) {
  const slot = slots.get(root);
  if (slot) { unlink(slot); slot.bin.pool.release(slot); return; }
  releaseCuts(root.userData);
}

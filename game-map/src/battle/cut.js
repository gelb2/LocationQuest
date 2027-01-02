// 합친 메쉬에서 건물 한 채, 다리 한 칸을 잘라 낸 조각. 지도가 만든 지오메트리를 평면으로 자르고 UV 같은 값은 자른 자리에서 이어 준다.
// 조각의 버퍼와 자르는 동안의 작업 자리(work.js)는 로딩 때 만들어 두고 돌려 쓴다. 조각은 종류마다 버퍼 하나를 나눠 쓰고, 재질과 단계가 같은 것끼리 한 번에 그린다(cut-batch.js).
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { touch } from '../gpu-arrays.js';
import { drawRules } from '../shared/draw-rules.js';
import { castLayer } from '../shared/unit-layers.js';
import { touch as touchDevice } from '../world-real/picture-size.js';
import { steps } from '../world-real/span-ranks.js';
import { stagesOf } from '../world-real/stage-paint.js';
import { ringSide } from '../world-real/stand-ring.js';
import { clip, clipEach, clipRoom, clipShort, copied, releaseClipRoom } from './clip.js';
import { groups, pieceBatches, poseTable } from './cut-batch.js';
import { cutBuffers } from './cut-buffers.js';
import { boxStep } from './cut-job.js';
import { view } from '../render/effect-view.js';
import { worldBox } from './shadow-patch.js';
import { locate } from './shown.js';
import { battleWork, fieldNames, fields, releaseBattleWork } from './work.js';

// 지도 메쉬가 쓰는 속성과 성분 수. 방향은 부호 있는 네 바이트, 색은 반정밀도 실수 넷이다.
// 색의 성분 수가 원래 물건과 다르면 같은 재질에 셰이더가 한 벌 더 생겨 무너지는 순간에 만들어진다.
const shapes = {
  wall: { position: 3, normal: 4, uv: 2, rim: 3, skin: 4, tint: 4, trim: 4 },
  painted: { position: 3, normal: 4, uv: 2, color: 4 },
  plain: { position: 3, normal: 4, uv: 2 },
  detail: { position: 3, normal: 4, uv: 2, color: 4, finish: 4, skin: 4, tint: 4, trim: 4, rim: 3, lift: 1 },
};
const typed = name => name === 'normal' ? Int8Array : name === 'skin' || name === 'tint' || name === 'trim' ? Uint8Array : Float32Array;

/** 삼각형 목록의 속성마다 성분 수. 전용 모형의 속성(finish, skin 따위)은 그 모형의 것을 그대로 잇는다. */
const widths = { position: 3, normal: 3, uv: 2, rim: 3, color: 3, finish: 3 };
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
  const half = source instanceof Uint16Array;
  for (let i = 0; i < total; i++) array[from + i] = i < length ? (half ? T.DataUtils.fromHalfFloat(source[i]) : source[i]) : 0;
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
  if (rimValues.length) {
    if (rimValues.array instanceof Uint16Array) {
      const rim = out.rim = new Float32Array(count * 3), len = Math.min(rim.length, rimValues.length);
      for (let i = 0; i < len; i++) rim[i] = T.DataUtils.fromHalfFloat(rimValues.array[i]);
    } else out.rim = rimValues.view;
  }
  if (skins.length) { out.skin = skins.view; out.tint = tints.view; out.trim = trims.view; }
  if (colors) out.color = paint(new Float32Array(count * 3), 0, colors);
  return out;
}

const origin = [0, 0, 0];
/** 재질마다 원래 물건의 색 성분 수. */
const painted = new WeakMap();
/** 작업 자리에 담을 수 있는 속성만 있는지. */
function known(attributes) {
  for (const name in attributes) if (name !== 'lift' && !Object.hasOwn(fields, seat(name))) return false;
  return true;
}
const plain = attribute => attribute.array && !attribute.isInterleavedBufferAttribute && !attribute.isFloat16BufferAttribute && (!attribute.normalized || attribute.array instanceof Uint8Array || attribute.array instanceof Int8Array);
/** 색인은 풀고, 인스턴스는 펼친다. `shift` 만큼 옮긴다. `work` 를 주면 새 배열 대신 작업 자리에 담는다. */
export function soup(mesh, shift = origin, only, work, start = 0, some) {
  const dx = shift[0], dy = shift[1], dz = shift[2];
  if (mesh.cutBatch) return batchSoup(mesh.cutBatch, dx, dy, dz, work);
  const { geometry } = mesh, { attributes } = geometry, facade = Boolean(mesh.material?.userData?.library);
  if (attributes.color && mesh.material) painted.set(mesh.material, facade ? 4 : attributes.color.itemSize);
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
      if (!into) continue;
      const move = name === 'position';
      for (let i = 0, to = base * size; i < per; i++, to += size) {
        const k = only ? only[i] : start + i, from = (ids ? ids[k] : k) * itemSize;
        for (let c = 0; c < size; c++) into[to + c] = normalized ? Math.max(-1, array[from + c] / full) : array[from + c];
        if (move) { into[to] = array[from] + dx; into[to + 1] = array[from + 1] + dy; into[to + 2] = array[from + 2] + dz; }
      }
    }
    if (facade) {
      if (attributes.color && !attributes.color.normalized && attributes.color.itemSize === 3) { const from = base * 3, end = from + count * 3, arr = out.color; for (let i = from; i < end; i++) arr[i] = Math.sqrt(Math.min(1, Math.max(0, arr[i] / 7))); }
      if (attributes.slot && !attributes.slot.normalized) { const from = base * 4, end = from + count * 4, arr = out.skin; for (let i = from; i < end; i += 4) { arr[i] /= 255; arr[i + 3] = Math.min(25, Math.max(0, arr[i + 3])) / 25; } }
    }
    if (dy && out.lift) { const end = base + count, arr = out.lift; for (let i = base; i < end; i++) arr[i] += dy; }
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
        if (!into) continue;
        for (let c = 0; c < size; c++) {
          const v = attribute.getComponent(at, c);
          into[to * size + c] = attribute.isFloat16BufferAttribute ? T.DataUtils.fromHalfFloat(v) : v;
        }
      }
    }
  }
  if (facade) {
    if (attributes.color && !attributes.color.normalized && attributes.color.itemSize === 3) { const from = base * 3, end = from + count * 3, arr = out.color; for (let i = from; i < end; i++) arr[i] = Math.sqrt(Math.min(1, Math.max(0, arr[i] / 7))); }
    if (attributes.slot && !attributes.slot.normalized) { const from = base * 4, end = from + count * 4, arr = out.skin; for (let i = from; i < end; i += 4) { arr[i] /= 255; arr[i + 3] = Math.min(25, Math.max(0, arr[i + 3])) / 25; } }
  }
  if (dy && out.lift) { const end = base + count, arr = out.lift; for (let i = base; i < end; i++) arr[i] += dy; }
  work?.seal(out, count);
  return out;
}
/** 합친 메쉬의 한 구간만. */
export const soupOf = (mesh, start, count, shift) => soup({ geometry: { attributes: mesh.geometry.attributes } }, shift, undefined, undefined, start, count);

const opaque = T.DataUtils.toHalfFloat(1);
function specOf(kind, name, half) {
  if (half) return { Type: Uint16Array, normalized: false, isHalf: true, blank: opaque };
  if (kind === 'detail') {
    if (name === 'normal') return { Type: Int8Array, normalized: true, isHalf: false, blank: 0 };
    if (name === 'color') return { Type: Uint8Array, normalized: true, isHalf: false, blank: 255 };
    if (name === 'finish') return { Type: Uint16Array, normalized: false, isHalf: true, blank: 0 };
    if (name === 'skin' || name === 'rim' || name === 'lift') return { Type: Uint16Array, normalized: false, isHalf: true, blank: 0 };
    return { Type: typed(name), normalized: false, isHalf: false, blank: 0 };
  }
  return { Type: typed(name), normalized: name === 'normal', isHalf: false, blank: 0 };
}
/** 종류 하나의 속성. 꼭짓점 `room` 개를 그 종류의 칸이 나눠 쓴다. 그래픽 연결이 있으면 GPU 에만 둔다(cut-buffers.js). 잔해 벽의 자리는 전차가 밟은 칸을 지우며 되읽으므로 배열을 남긴다. */
function seatFor(kind, name, room, size, half = kind !== 'detail' && name === 'color') {
  const { Type, normalized, isHalf, blank } = specOf(kind, name, half);
  if (gpu && !(kind === 'wall' && name === 'position')) return gpu.attribute(Type, size, room, normalized, blank);
  if (isHalf) { const attribute = new T.Float16BufferAttribute(room * size, size); if (blank) attribute.array.fill(blank); return attribute; }
  const attribute = new T.BufferAttribute(new Type(room * size), size, normalized);
  if (blank) attribute.array.fill(blank);
  return attribute;
}
/** 배열을 쥔 빈 도형. 구간을 골라 올리는 잔해 벽 묶음(ruin-walls.js)이 쓴다. */
export function blank(kind, room) {
  const geometry = new T.BufferGeometry();
  for (const [name, size] of Object.entries(shapes[kind])) {
    const { Type, normalized, isHalf, blank: fill } = specOf(kind, name, kind !== 'detail' && name === 'color');
    const attribute = isHalf ? new T.Float16BufferAttribute(room * size, size) : new T.BufferAttribute(new Type(room * size), size, normalized);
    if (fill) attribute.array.fill(fill);
    geometry.setAttribute(name, attribute);
  }
  geometry.userData = { kind, room };
  geometry.setDrawRange(0, 0);
  return geometry;
}
/** 로딩 때 만들어 두는 조각 버퍼. 종류와 버텍스 수, 개수. 큰 벽과 단면은 4,200개씩 이어 담는다.
 * 전투 중 화면에 동시에 살아 있는 건물·고가·전용 모형 파편의 상한(40+채 동시 붕괴·고가 절단)에 맞춰 초기 GPU 버퍼를 줄였다. */
export const stock = touchDevice
  ? [['wall', 300, 42], ['wall', 900, 6], ['wall', 4200, 8], ['painted', 300, 40], ['painted', 1200, 20], ['painted', 4200, 10], ['plain', 150, 72], ['plain', 600, 28], ['plain', 4200, 8], ['detail', 300, 36], ['detail', 1200, 18], ['detail', 4200, 8]]
  : [['wall', 300, 84], ['wall', 900, 8], ['wall', 4200, 12], ['painted', 300, 96], ['painted', 1200, 64], ['painted', 4200, 36], ['plain', 150, 320], ['plain', 600, 80], ['plain', 4200, 24], ['detail', 300, 108], ['detail', 1200, 52], ['detail', 4200, 40]];
// 지도에서는 도형·메시·경계체를 함께 빌린다. 차폐 ID는 원래 건물로 다시 채운다.
const slots = new WeakMap();
// `banks` 는 종류마다 하나인 버퍼, `faces` 는 묶음이 쓰는 도형, `poses` 는 칸의 자리를 적는 표, `batches` 는 지금 전투의 묶음이다.
let fixed, gpu, banks, faces, poses, batches, owner;
function unlink(slot) {
  if (!slot.busy) return;
  const list = slot.owner?.cuts;
  if (list) {
    const at = list.indexOf(slot.mesh);
    if (at >= 0) { list.copyWithin(at, at + 1); list.pop(); }
  }
  slot.busy = false;
  slot.bin.returned = true;
  slot.owner = slot.carrier = null;
  slot.shell.visible = false;
  slot.mesh.material = slot.fallback;
  slot.mesh.grouped = false;
  slot.paint = undefined;
  poses?.clear(slot.at);
  slot.mesh.geometry.setDrawRange(slot.first, 0);
}
/** 칸의 구간에서 앞의 값 `length` 개만 올린다. */
function upload({ attribute, from }, length) {
  if (attribute.isGLBufferAttribute) gpu.send(attribute, length, from); else touch(attribute, from, length);
}
const ends = drawRules({ battle: true, touch: true });
/** 층에 실려 떨어지는 조각의 빠르기(m/초). 가림을 견줄 때 이만큼 넓게 본다. 멈춘 조각은 넓히지 않는다. */
const falling = 25;
/** 조각의 상자를 지금 자리에 옮겨 세계 좌표의 네모로 `box` 에 적는다. */
function boxHere(box, { min, max }, e) {
  for (let axis = 0; axis < 3; axis++) {
    const x = e[axis], y = e[axis + 4], z = e[axis + 8], middle = e[axis + 12] + (x * (min.x + max.x) + y * (min.y + max.y) + z * (min.z + max.z)) / 2;
    const half = (Math.abs(x) * (max.x - min.x) + Math.abs(y) * (max.y - min.y) + Math.abs(z) * (max.z - min.z)) / 2;
    box[axis] = middle - half; box[axis + 3] = middle + half;
  }
}
/** 끊긴 상판에 칠한 줄은 상판이 임포스터로 바뀌는 자리까지, 나머지는 저마다의 끝까지 그린다. */
const endOf = slot => slot.painted && slot.owner?.house?.state !== 'intact' ? ends.deck.impostor.m : slot.end;
/** 조각도 거리 끝, 화면 밖, 건물에 가림의 차례로 거른다. 그림자도 같은 끝까지만 드리운다. 건물의 벽은 조각의 벽이 서는 원(stand-ring.js) 안에서만 그린다. 원 밖에는 먼 상자가 선다. */
function pickCut(slot) {
  const { mesh, box } = slot, { geometry: { boundingBox } } = mesh;
  mesh.intersectsFrustum = from => {
    if (boundingBox.isEmpty()) return view.rehearsing;
    boxHere(box, boundingBox, mesh.matrixWorld.elements);
    if (view.rehearsing) return true;
    const end = endOf(slot);
    if (view.holds(from)) { if (mesh.userData.ringed && ringSide(box[0], box[2], box[3], box[5]) === 2) return false; }
    else if (!view.within((box[0] + box[3]) / 2, (box[1] + box[4]) / 2, (box[2] + box[5]) / 2, Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]) / 2, end)) return false;
    return view.drawn(from, box[0], box[1], box[2], box[3], box[4], box[5], end, slot.calm > 1 ? undefined : falling);
  };
}
/** 종류 하나의 버퍼. 칸은 `stock` 의 차례로 잇닿은 구간을 쓰고, `first` 는 이 종류의 첫 칸 번호다. 정점마다 제 칸의 번호를 적어 둔다(`pieceSlot`).
 * 번호는 GPU 로 보내고 놓으므로 `spans.first` 에도 적는다. `spans` 의 i 번째 구간은 표(`piecePose`)의 `first + i` 번째 자리를 읽는다. */
function makeBank(kind, first) {
  const lots = stock.filter(([name]) => name === kind), room = lots.reduce((sum, [, size, count]) => sum + size * count, 0), count = lots.reduce((sum, [,, some]) => sum + some, 0);
  const attributes = {}, numbers = new Uint16Array(room), spans = { first, count, start: new Uint32Array(count), sizes: new Uint32Array(count * steps), boxes: new Float32Array(count * 6) };
  for (const [name, size] of Object.entries(shapes[kind])) attributes[name] = seatFor(kind, name, room, size);
  if (kind === 'detail') attributes.slot = attributes.skin;
  let at = 0, i = 0;
  for (const [, size, some] of lots) for (let k = 0; k < some; k++, i++, at += size) { spans.start[i] = at; spans.sizes[i * steps] = size; numbers.fill(first + i, at, at + size); }
  attributes.coverOwner = new T.BufferAttribute(new Uint16Array(room), 1);
  attributes.pieceSlot = gpu ? gpu.numbers(numbers) : new T.BufferAttribute(numbers, 1);
  // 전용 모형의 색은 성분이 셋이거나 넷이다. 조각을 내줄 때 원래 재질에 맞는 쪽을 붙인다.
  return { kind, first, count, attributes, colors: kind === 'detail' ? { 3: attributes.color, 4: seatFor(kind, 'color', room, 4, true) } : undefined, next: 0, at: 0, slots: [], pools: [], spans };
}
/** 묶음이 쓰는 도형의 번호. 전용 모형은 색의 성분이 넷이면 하나 큰 번호다. */
const faceAt = { wall: 0, painted: 1, plain: 2, detail: 3 };
/** 버퍼 전체를 가리키는 도형. 묶음은 목록의 구간만 보내고(part-spans.js), 준비 그림은 첫 삼각형 하나를 그린다. */
function faceOf({ kind, first, attributes, colors, spans, slots, pools }, width = 3) {
  const geometry = new T.BufferGeometry();
  for (const name in attributes) geometry.setAttribute(name, colors && name === 'color' ? colors[width] : attributes[name]);
  geometry.userData = { kind, cutSlot: true, spans };
  geometry.setDrawRange(0, 3);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1);
  return { geometry, kind, first, spans, slots, pools, index: faceAt[kind] + width - 3 };
}
/** 속성에서 칸이 쓰는 구간. `from` 은 첫 값의 번호이고 `used` 는 앞 조각이 적은 데까지다. 채울 때는 `array` 에 적는다. */
function laneOf(attribute, first, room) {
  const { itemSize: size } = attribute, from = first * size;
  return { attribute, size, from, used: 0, array: attribute.array ? attribute.array.subarray(from, from + room * size) : attribute.bench };
}
function makeCutSlot(bin) {
  const { kind, room, bank } = bin, { attributes, colors } = bank, first = bank.at, at = bank.first + bank.next++, lanes = {};
  bank.at += room;
  const geometry = new T.BufferGeometry();
  for (const name in attributes) geometry.setAttribute(name, attributes[name]);
  for (const name in shapes[kind]) lanes[name] = laneOf(attributes[name], first, room);
  geometry.userData = { kind, room, cutSlot: true, picked: true, count: 1 };
  geometry.setDrawRange(first, 0);
  geometry.boundingBox = new T.Box3();
  geometry.boundingSphere = new T.Sphere();
  const mesh = new T.Mesh(geometry, null), shell = new T.Group();
  mesh.castShadow = mesh.receiveShadow = true;
  shell.userData.unit = true;
  shell.visible = false;
  shell.matrixAutoUpdate = false;
  shell.add(mesh);
  const slot = { bin, mesh, shell, at, first, lanes, colors: colors && { 3: lanes.color, 4: laneOf(colors[4], first, room) }, box: new Float64Array(6), bank: faceAt[kind], group: groups.ruin, paint: undefined, cell: 0, owner: null, carrier: null, busy: false, listed: false, order: 0, resting: false, calm: 0, drawn: -1, end: ends.ruin.end.m, painted: false, place: new Float32Array(16), laid: new Float64Array(6) };
  bank.slots.push(slot);
  pickCut(slot);
  // 장면에서는 같은 자리에 둔다. 층이나 교량의 변환과 가시성만 가져온다.
  shell.updateMatrixWorld = function () {
    if (!slot.busy) return;
    for (let at = slot.carrier; at; at = at.parent) if (!at.visible) { this.visible = false; poses?.clear(slot.at); return; }
    this.visible = true;
    if (slot.carrier) {
      locate(slot.carrier);
      this.matrix.copy(slot.carrier.matrixWorld);
    } else this.matrix.identity();
    T.Group.prototype.updateMatrixWorld.call(this, true);
    // 묶음이 맡으면 자리만 표에 적는다. 장면의 목록(shown.js)은 `grouped` 인 메시를 담지 않는다.
    slot.paint = batches?.paintOf(slot);
    mesh.grouped = slot.paint !== undefined;
    if (mesh.grouped) poses.write(slot.at, mesh.matrixWorld.elements);
  };
  slots.set(mesh, slot);
  return slot;
}
function fixedStock() {
  const bins = [];
  let total = 0;
  banks = {}; faces = poses = undefined;
  for (const kind in shapes) { banks[kind] = makeBank(kind, total); total += banks[kind].count; }
  for (const [kind, room, count] of stock) {
    const bin = { kind, room, bank: banks[kind], active: [], returned: false };
    bin.pool = new ReusePool(count, () => makeCutSlot(bin), unlink);
    bin.bank.pools.push(bin.pool);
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
/** 치트 빌드에서 전체 순회와 대조하고 건너뛴 칸을 센다. */
export const watched = { full: false, slots: undefined };
/** 그림자를 드리우며 열두 장 동안 제자리인 조각을 멈춘 것으로 옮기고, 그 뒤에 움직이거나 사라진 조각을 되돌린다. */
export function restCuts(shadows) {
  if (!fixed) return;
  for (let b = 0; b < fixed.length; b++) {
    const bin = fixed[b], { pool, active } = bin, items = watched.full ? pool.items : active;
    watched.slots?.(pool.items.length - items.length);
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
    if (bin.returned) {
      let kept = 0;
      for (const slot of active) {
        if (slot.busy) active[kept++] = slot;
        else slot.listed = false;
      }
      active.length = kept;
      bin.returned = false;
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
/** 지금 자르는 건물. 그 건물의 조각은 남의 것이 없을 때만 내준다. */
let working = null, robbed = false;
/** `house` 를 자르기 시작하거나(`null` 이면) 마친다. 그사이 그 건물의 보이는 조각을 거뒀으면 참이다. */
export function workOn(house) {
  const lost = robbed;
  working = house;
  robbed = false;
  return lost;
}
/** `count` 개가 들어가는 찬 칸 가운데 먼저 내줄 것. 숨긴 것, 화면 밖, 아직 켜지 않은 것, 땅에 멈춘 것, 무너지는 것, 서 있는 것 차례이고 같으면 오래된 것이다. */
function victim(kind, count) {
  let best, own, ownScore = evictionNames.length;
  least = evictionNames.length;
  for (let b = 0; b < fixed.length; b++) {
    const bin = fixed[b];
    if (bin.kind !== kind || bin.room < count) continue;
    const { items } = bin.pool;
    for (let i = 0; i < items.length; i++) {
      const slot = items[i];
      if (!slot.busy) continue;
      const score = rank(slot);
      if (working && slot.owner?.house === working) {
        if (score < ownScore || score === ownScore && slot.order < own.order) { own = slot; ownScore = score; }
        continue;
      }
      const preferTorn = score === 4 && score === least && Boolean(slot.mesh.userData.torn) !== Boolean(best.mesh.userData.torn);
      if (score < least || (preferTorn ? slot.mesh.userData.torn : score === least && slot.order < best.order)) { best = slot; least = score; }
    }
  }
  if (!best && own) { best = own; least = ownScore; }
  return best;
}
/** 맞는 칸이 모두 찼을 때 하나를 거둔다. 보이는 외벽을 잃은 주인은 통째로 치운다(`lose`). */
function evict(kind, count) {
  const best = victim(kind, count);
  if (!best) throw new RangeError(`절단 조각 준비량 초과 ${kind} ${count}`);
  const { bin: { pool }, owner, mesh } = best, score = least, torn = Boolean(mesh.userData.torn);
  evicted[score]++;
  pool.overflow++;
  pool.retire(best);
  pool.release(best);
  // 떨어진 다리 조각(strips.js)과 건물 층(ruin-mounts.js)은 일부만 남기지 않는다. 자르는 중인 건물은 부른 쪽이 자르기를 마치고 치운다.
  if (!working || owner?.house !== working) owner?.lose?.(score, torn);
  else if (score > 0 && !torn) robbed = true;
  return pool;
}
function takeCut(kind, count, first) {
  let open;
  for (let b = 0; b < fixed.length; b++) {
    const bin = fixed[b];
    if (bin.kind === kind && bin.room >= count && bin.pool.active < bin.pool.items.length) { open = bin.pool; break; }
  }
  while (!open) {
    const pool = evict(kind, count);
    if (pool.active < pool.items.length) open = pool;
  }
  const slot = open.dequeue(), { mesh } = slot, owners = mesh.geometry.attributes.coverOwner;
  slot.order = ++sequence;
  slot.group = groups.ruin;
  mesh.geometry.userData.stage?.seen.fill(0);
  slot.busy = true;
  if (!slot.listed) {
    // 반납한 칸은 그림자를 한 번 지울 때까지 두고, 같은 장에 다시 빌리면 그 자리를 쓴다.
    const { active } = slot.bin;
    let low = 0, high = active.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (active[mid].first < slot.first) low = mid + 1; else high = mid;
    }
    active.splice(low, 0, slot);
    slot.listed = true;
  }
  slot.shell.visible = true;
  mesh.visible = true;
  mesh.userData.torn = false;
  mesh.name = '';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.layers.enable(castLayer);
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0, 0, 0);
  mesh.scale.set(1, 1, 1);
  owners.array.fill(0, slot.first, slot.first + count);
  touch(owners, slot.first, count);
  if (first) for (let i = 0; i < 4; i++) Math.random();
  return slot;
}

/** 준비와 종료에만 장면에 걸고 뗀다. `stage(mesh)` 는 거리에 맞는 재질로 보내는 일을 메시에 건다(part-spans.js).
 * `paints` 는 묶어 그릴 재질의 목록이다: [재질들, 갈래(cut-batch.js 의 `groups`), 도형의 이름들]. 도형은 조각의 종류마다 하나이고, 색의 성분이 넷인 전용 모형은 'detail with alpha' 다. 목록이 없으면 모두 낱개로 그린다. */
export function mountPieces(parent, lifetime, fallback, stage, paints) {
  const bins = fixed;
  if (!bins) return;
  if (stage && paints) {
    poses ??= poseTable(stock.reduce((sum, [,, count]) => sum + count, 0));
    faces ??= { wall: faceOf(banks.wall), painted: faceOf(banks.painted), plain: faceOf(banks.plain), detail: faceOf(banks.detail), 'detail with alpha': faceOf(banks.detail, 4) };
    if (owner) { owner.poses = poses; owner.faces = faces; }
    const mine = batches = pieceBatches(faces, paints, poses);
    for (const mesh of mine.meshes) parent.add(mesh);
    lifetime.defer(() => { mine.dispose(); if (batches === mine) batches = undefined; });
  }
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
  // 이름을 받은 조각은 길의 시설(strips.js)이다. 길과 전용 모형의 몸은 안개가 다 덮을 때까지 서고, 보통 건물은 원 밖에서 먼 상자로 넘어간다. 상판에 칠한 줄은 땅의 줄과 같이 원 안에만 서고 그림자가 없다.
  const road = mesh.name || owner.house?.isDeck, own = owner.house?.special;
  const landmark = own && stagesOf(mesh.material)?.kind === 'landmark';
  slot.end = (road ? ends.deck : landmark ? ends.landmark : ends.ruin).end.m;
  // 끊긴 상판에 칠한 줄은 먼 모습이 없다. 상판이 임포스터로 바뀌는 자리에서 함께 빠진다.
  slot.painted = Boolean(road) && !stagesOf(mesh.material);
  slot.group = slot.painted ? groups.lane : road ? groups.deck : landmark ? groups.parts : groups.ruin;
  mesh.userData.ringed = !road && !own || slot.painted;
  if (slot.painted) { mesh.castShadow = false; mesh.layers.disable(castLayer); }
  (owner.cuts ??= []).push(mesh);
}
export function releaseCuts(owner) {
  while (owner?.cuts?.length) {
    const slot = slots.get(owner.cuts.at(-1));
    unlink(slot);
    slot.bin.pool.release(slot);
  }
}
/** `size` 개가 들어가는 칸 가운데 지금 빌릴 수 있는 것: 빈 칸과 숨겨 둔 칸(순위 0). */
export function reclaimable(kind, size) {
  let many = 0;
  for (let b = 0; b < fixed.length; b++) {
    const bin = fixed[b];
    if (bin.kind !== kind || bin.room < size) continue;
    const { items } = bin.pool;
    for (let i = 0; i < items.length; i++) if (!items[i].busy || rank(items[i]) === 0) many++;
  }
  return many;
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
export function stockPieces(gl, lifetime) {
  if (gl && !gpu?.fits(gl)) {
    gpu = cutBuffers(gl, Math.max(...stock.map(([, room]) => room)));
    owner = fixed = undefined;
  }
  if (lifetime && gl && owner?.life !== lifetime) {
    const mine = owner = { life: lifetime, gpu };
    lifetime.defer(() => releaseStock(mine));
  }
  fixed ??= fixedStock();
  if (owner) owner.bins = fixed;
  clipRoom();
  battleWork();
}

/** 전투에서 메뉴로 돌아갈 때는 칸을 보존한다. 지도를 실제로 닫는 경우에는 그래픽 연결이 끊기기 전에 놓는다. */
function releaseStock(mine) {
  if (mine !== owner && mine.gpu === gpu) return;
  for (const bin of mine.bins ?? []) for (const slot of bin.pool.items) {
    slots.delete(slot.mesh);
    slot.mesh.geometry.dispose();
  }
  for (const face of Object.values(mine.faces ?? {})) face.geometry.dispose();
  mine.poses?.dispose();
  mine.gpu.dispose();
  if (owner !== mine) return;
  owner = fixed = banks = gpu = faces = poses = batches = undefined;
  for (const block of blocks) for (const name of fieldNames) block[name] = undefined;
  cutCollector();
  inSight = null;
  releaseBattleWork();
  releaseClipRoom();
}
export const spare = () => fixed.flatMap(bin => bin.pool.items.filter(slot => !slot.busy).map(slot => slot.mesh.geometry));
/** 로딩에서 한 번씩 그려 묶음의 셰이더를 모두 엮을 메시. */
export const pieceSamples = () => batches?.samples ?? [];

function partKind(part) {
  for (const name in part) if (name !== 'count' && name !== 'first' && name !== 'coverOwner' && (name === 'finish' || !Object.hasOwn(widths, name)) && part[name]?.length !== undefined) return 'detail';
  return part.rim ? 'wall' : part.color ? 'painted' : 'plain';
}

// 긴 메쉬를 나눌 때 가리키기만 하는 기록. 배열은 원래 것을 함께 쓴다.
// 칸을 거두며 남의 잔해를 놓으면 나눠 담는 중에 한 번 더 나눠 담으므로 깊이마다 하나씩 둔다.
const blocks = Array.from({ length: 4 }, () => Object.fromEntries([['count', 0], ['first', 0], ...fieldNames.map(name => [name, undefined])]));
let deep = 0;
// 작은 칸에 이어 담을 때의 가장 작은 토막. plain(600)까지 이어 담아 큰 칸(4200) 쏠림을 막고, 150·300짜리 잔칸 남용을 피한다.
// 외벽은 300칸이 대부분이라 거기까지 이어 담는다. 그러지 않으면 큰 건물이 빈 칸을 두고 제 벽을 거둔다.
const shortest = 600, shortestWall = 300;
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
  const size = Math.min(left, largest), small = Math.min(size, kind === 'wall' ? shortestWall : shortest);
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
    const block = blocks[deep++];
    block.count = size;
    block.first = base + start;
    for (const name of fieldNames) block[name] = part[name];
    try { draw(piece(block, material, at, !start, kind)); }
    finally { deep--; }
    start += size;
  }
}

/** 이 조각에 없는 속성을 0 으로 비운다. 새 칸은 0 이고, 앞 조각이 적은 데까지만 지우고 올린다. */
function empty(lane) {
  const { used, array } = lane;
  if (!used) return;
  array.fill(0, 0, used);
  upload(lane, used);
  lane.used = 0;
}
/** 전용 모형의 색을 성분 수 `width` 에 맞는 버퍼로 바꿔 단다. */
function widen(slot, width) {
  const lane = slot.lanes.color = slot.colors[width];
  slot.mesh.geometry.attributes.color = lane.attribute;
  slot.bank = faceAt.detail + width - 3;
}
const boxAt = new Float32Array(6), boxBytes = new Uint8Array(boxAt.buffer);
/** 작업 스레드가 잘라 둔 조각(cut-job.js 의 row)을 칸에 나눠 건다. 값이 이미 칸의 형식이라 옮겨 적지 않고 그대로 올린다. */
export function eachReady(bytes, row, material, draw) {
  for (let start = 0; start < row.count;) {
    const count = room('detail', row.count - start), slot = takeCut('detail', count, !start), { mesh, lanes } = slot, { geometry } = mesh;
    mesh.material = material;
    widen(slot, row.paint);
    for (const name in lanes) {
      const lane = lanes[name], { attribute, size, array } = lane, at = row.at[name], length = count * size;
      if (at === undefined) { empty(lane); continue; }
      lane.used = Math.max(lane.used, length);
      const width = array.BYTES_PER_ELEMENT, from = at + start * size * width;
      if (attribute.isGLBufferAttribute) { gpu.place(attribute, bytes, from, length * width, lane.from); continue; }
      new Uint8Array(array.buffer, array.byteOffset).set(bytes.subarray(from, from + length * width));
      upload(lane, length);
    }
    const box = geometry.boundingBox.makeEmpty();
    for (let block = start / boxStep; block * boxStep < start + count; block++) {
      const from = row.boxes + block * 24;
      for (let i = 0; i < 24; i++) boxBytes[i] = bytes[from + i];
      box.expandByPoint(p.fromArray(boxAt, 0)).expandByPoint(p.fromArray(boxAt, 3));
    }
    geometry.setDrawRange(slot.first, count);
    box.getBoundingSphere(geometry.boundingSphere);
    draw(mesh);
    start += count;
  }
}

/** 조각 하나의 메쉬. `origin` 이 조각의 원점이 된다. */
export function piece(part, material, at = origin, first = true, kind = partKind(part)) {
  const { count } = part, detail = kind === 'detail', base = part.first ?? 0, ox = at[0], oy = at[1], oz = at[2];
  if (!count) return undefined;
  const slot = takeCut(kind, count, first), { mesh, lanes } = slot, { geometry } = mesh;
  mesh.material = material;
  if (detail) widen(slot, painted.get(material) ?? (material?.userData?.library ? 4 : 3));
  const box = geometry.boundingBox.makeEmpty();
  for (const name in lanes) {
    const lane = lanes[name], { attribute, size, array } = lane, from = part[name];
    if (!from && name !== 'color' && !(name === 'lift' && oy)) { empty(lane); continue; }
    lane.used = Math.max(lane.used, count * size);
    if (name === 'color' && array instanceof Uint16Array) {
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < 3; c++) array[i * 4 + c] = T.DataUtils.toHalfFloat(from ? from[(base + i) * 3 + c] : 1);
        array[i * 4 + 3] = opaque;
      }
    } else if (name === 'color') {
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < 3; c++) array[i * 4 + c] = Math.max(0, Math.min(255, Math.round((from ? from[(base + i) * 3 + c] : 1) * 255)));
        array[i * 4 + 3] = 255;
      }
    } else if (name === 'lift') {
      for (let i = 0; i < count; i++) {
        const val = (from ? from[base + i] : 0) - oy;
        array[i] = val ? T.DataUtils.toHalfFloat(val) : 0;
      }
    } else if (!from) array.fill(1, 0, count * size);
    else if (name === 'normal') {
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < 3; c++) array[i * 4 + c] = Math.round(Math.max(-1, Math.min(1, from[(base + i) * 3 + c])) * 127);
        array[i * 4 + 3] = 0;
      }
    } else if (name === 'finish') {
      for (let i = 0, limit = from.length; i < count; i++) {
        const at3 = (base + i) * 3;
        for (let c = 0; c < 3; c++) array[i * 4 + c] = T.DataUtils.toHalfFloat(at3 + c < limit ? from[at3 + c] : 0);
        array[i * 4 + 3] = opaque;
      }
    } else if (attribute.isFloat16BufferAttribute || array instanceof Uint16Array) {
      const k = base * size, stop = Math.max(0, Math.min(count * size, from.length - k));
      for (let i = 0; i < stop; i++) array[i] = T.DataUtils.toHalfFloat(from[k + i]);
      array.fill(0, stop, count * size);
    } else if (name === 'position') {
      for (let i = 0, k = base * 3; i < count * 3; i += 3, k += 3) {
        array[i] = from[k] - ox; array[i + 1] = from[k + 1] - oy; array[i + 2] = from[k + 2] - oz;
        box.expandByPoint(p.fromArray(array, i));
      }
    } else if (!base && from.length === count * size && from.constructor === array.constructor) array.set(from);
    else {
      const k = base * size, stop = Math.max(0, Math.min(count * size, from.length - k));
      for (let i = 0; i < stop; i++) array[i] = from[k + i];
      array.fill(0, stop, count * size);
    }
    upload(lane, count * size);
  }
  geometry.setDrawRange(slot.first, count);
  box.getBoundingSphere(geometry.boundingSphere);
  return mesh;
}
/** 다 쓴 조각의 버퍼를 돌려준다. */
export function giveBack(root) {
  const slot = slots.get(root);
  if (slot) { unlink(slot); slot.bin.pool.release(slot); return; }
  releaseCuts(root.userData);
}

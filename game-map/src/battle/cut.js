// 합친 메쉬에서 건물 한 채, 다리 한 칸을 잘라 낸 조각. 지도가 만든 지오메트리를 평면으로 자르고 UV 같은 값은 자른 자리에서 이어 준다.
// 조각의 버퍼는 로딩 때 만들어 두고 돌려 쓴다.
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { castLayer } from './host.js';

// 지도 메쉬가 쓰는 속성과 성분 수. 방향은 부호 있는 네 바이트다.
const shapes = {
  wall: { position: 3, normal: 4, uv: 2, rim: 3 },
  painted: { position: 3, normal: 4, uv: 2, color: 3 },
  plain: { position: 3, normal: 4, uv: 2 },
};
const typed = name => name === 'normal' ? Int8Array : Float32Array;

/** 삼각형 목록의 속성마다 성분 수. 전용 모형의 속성(finish, skin 따위)은 그 모형의 것을 그대로 잇는다. */
const widths = { position: 3, normal: 3, uv: 2, rim: 3, color: 3 };
const namesOf = from => Object.keys(from).filter(name => from[name]?.length !== undefined), widthOf = (from, name) => widths[name] ?? from[name].length / from.count;
const blankSoup = (attributes, count) => Object.fromEntries([['count', count], ...Object.entries(attributes).map(([name, { itemSize }]) => [name, new Float32Array(count * (widths[name] ?? itemSize))])]);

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

function batchSoup(batch, x, y, z) {
  const count = batch.positions.length / 3, original = batch.positions.array, packed = batch.normals.array;
  const position = new Float32Array(count * 3), normal = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = i * 3;
    position[k] = original[k] + x;
    position[k + 1] = original[k + 1] + y;
    position[k + 2] = original[k + 2] + z;
    for (let c = 0; c < 3; c++) normal[k + c] = Math.max(-1, packed[i * 4 + c] / 127);
  }
  const out = { count, position, normal, uv: batch.uvs?.view ?? new Float32Array(count * 2) };
  if (batch.rimValues.length) out.rim = batch.rimValues.view;
  if (batch.skins.length) { out.skin = batch.skins.view; out.tint = batch.tints.view; out.trim = batch.trims.view; }
  if (batch.colors) out.color = batch.colors.view;
  return out;
}

/** 색인은 풀고, 인스턴스는 펼친다. `shift` 만큼 옮긴다. */
export function soup(mesh, [dx, dy, dz] = [0, 0, 0], only) {
  if (mesh.cutBatch) return batchSoup(mesh.cutBatch, dx, dy, dz);
  const { geometry } = mesh, { attributes } = geometry, { position, normal, ...rest } = attributes, index = geometry.index, per = only?.length ?? index?.count ?? position.count;
  const copies = mesh.isInstancedMesh ? mesh.count : 1, count = per * copies, out = blankSoup({ ...attributes, uv: attributes.uv ?? { itemSize: 2 } }, count), more = Object.entries(rest);
  for (let copy = 0, to = 0; copy < copies; copy++) {
    if (mesh.isInstancedMesh) { mesh.getMatrixAt(copy, m); turn.getNormalMatrix(m); }
    for (let i = 0; i < per; i++, to++) {
      const k = only ? only[i] : i, at = index ? index.getX(k) : k;
      p.fromBufferAttribute(position, at); n.fromBufferAttribute(normal, at);
      if (mesh.isInstancedMesh) { p.applyMatrix4(m); n.applyMatrix3(turn).normalize(); }
      out.position[to * 3] = p.x + dx; out.position[to * 3 + 1] = p.y + dy; out.position[to * 3 + 2] = p.z + dz;
      n.toArray(out.normal, to * 3);
      for (const [name, attribute] of more) { const size = widths[name] ?? attribute.itemSize; for (let c = 0; c < size; c++) out[name][to * size + c] = attribute.getComponent(at, c); }
    }
  }
  return out;
}
/** 합친 메쉬의 한 구간만. */
export const soupOf = (mesh, start, count, shift) => soup({ geometry: { attributes: mesh.geometry.attributes } }, shift, Array.from({ length: count }, (_, i) => start + i));

/** 평면들의 안쪽(nx·x + ny·y + nz·z >= d)만 남긴다. 통째로 안에 든 삼각형은 배열째 옮기고, 걸친 것만 자른다. */
export function clip(from, planes) {
  const names = namesOf(from), sizes = names.map(name => widthOf(from, name)), size = sizes.reduce((sum, each) => sum + each, 0), at = from.position, whole = [], kept = [];
  const read = i => { const v = new Array(size); let k = 0; names.forEach((name, n) => { for (let c = 0; c < sizes[n]; c++) v[k++] = from[name][i * sizes[n] + c]; }); return v; }, first = names.indexOf('position'), shift = sizes.slice(0, first).reduce((sum, each) => sum + each, 0);
  for (let i = 0; i < from.count; i += 3) {
    let cut = false, out = false;
    for (const [a, b, c, d] of planes) {
      let inside = 0;
      for (let k = i * 3; k < i * 3 + 9; k += 3) if (at[k] * a + at[k + 1] * b + at[k + 2] * c - d >= 0) inside++;
      if (!inside) { out = true; break; }
      if (inside < 3) cut = true;
    }
    if (out) continue;
    if (!cut) { whole.push(i); continue; }
    let poly = [read(i), read(i + 1), read(i + 2)];
    for (const [a, b, c, d] of planes) {
      const side = v => v[shift] * a + v[shift + 1] * b + v[shift + 2] * c - d, next = [];
      for (let k = 0; k < poly.length; k++) {
        const p = poly[k], q = poly[(k + 1) % poly.length], sp = side(p), sq = side(q);
        if (sp >= 0) next.push(p);
        if (sp * sq < 0) { const t = sp / (sp - sq); next.push(p.map((value, at) => value + (q[at] - value) * t)); }
      }
      poly = next;
      if (poly.length < 3) break;
    }
    for (let k = 2; k < poly.length; k++) kept.push(poly[0], poly[k - 1], poly[k]);
  }
  const out = { count: whole.length * 3 + kept.length };
  let start = 0;
  names.forEach((name, n) => {
    const width = sizes[n], array = out[name] = new Float32Array(out.count * width), source = from[name];
    let to = 0;
    for (const i of whole) for (let k = i * width, end = k + width * 3; k < end; k++) array[to++] = source[k];
    for (const v of kept) for (let c = 0; c < width; c++) array[to++] = v[start + c];
    start += width;
  });
  return out;
}

function blank(kind, room) {
  const geometry = new T.BufferGeometry();
  for (const [name, size] of Object.entries(shapes[kind])) geometry.setAttribute(name, new T.BufferAttribute(new (typed(name))(room * size), size, name === 'normal'));
  geometry.userData = { kind, room };
  geometry.setDrawRange(0, 0);
  return geometry;
}
/** 로딩 때 만들어 두는 조각 버퍼. 종류와 버텍스 수, 개수. */
export const stock = [['wall', 900, 64], ['painted', 4200, 52], ['painted', 300, 48], ['plain', 600, 40], ['plain', 3000, 24], ['plain', 9000, 8]];
// 지도에서는 도형·메시·경계체를 함께 빌린다. 차폐 ID는 원래 건물로 다시 채운다.
const slots = new WeakMap();
let fixed;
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
function makeCutSlot(bin) {
  const { kind, room } = bin;
  const geometry = kind === 'detail' ? new T.BufferGeometry() : blank(kind, room);
  if (kind === 'detail') {
    for (const [name, size] of Object.entries({ position: 3, normal: 3, uv: 2, color: 3, finish: 3, skin: 4, tint: 4, trim: 4, rim: 3 }))
      geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(room * size), size));
  }
  geometry.userData = { kind, room, cutSlot: true };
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
  const slot = { bin, mesh, shell, owner: null, carrier: null, busy: false, order: 0 };
  // 장면에서는 같은 자리에 둔다. 층이나 교량의 변환과 가시성만 가져온다.
  shell.updateMatrixWorld = function () {
    if (!slot.busy) return;
    for (let at = slot.carrier; at; at = at.parent) if (!at.visible) { this.visible = false; return; }
    this.visible = true;
    if (slot.carrier) {
      slot.carrier.updateWorldMatrix(true, false);
      this.matrix.copy(slot.carrier.matrixWorld);
    } else this.matrix.identity();
    T.Group.prototype.updateMatrixWorld.call(this, true);
  };
  slots.set(mesh, slot);
  return slot;
}
function fixedStock() {
  const bins = [];
  for (const [kind, room, count] of [...stock, ['wall', 4200, 20], ['wall', 24000, 2],
    ['plain', 30000, 4], ['painted', 24000, 4], ['detail', 1200, 12], ['detail', 18000, 4]]) {
    const bin = { kind, room };
    bin.pool = new ReusePool(count, () => makeCutSlot(bin), unlink);
    bins.push(bin);
  }
  return bins.sort((a, b) => a.room - b.room);
}
let sequence = 0;
function takeCut(kind, count, first) {
  let oldest;
  for (const bin of fixed) {
    if (bin.kind !== kind || bin.room < count) continue;
    if (bin.pool.active < bin.pool.items.length) { oldest = bin.pool; break; }
    if (!oldest || bin.pool.items[bin.pool.first].order < oldest.items[oldest.first].order) oldest = bin.pool;
  }
  if (!oldest) throw new RangeError(`절단 조각 준비량 초과 ${kind} ${count}`);
  const slot = oldest.dequeue(), { mesh } = slot;
  slot.order = ++sequence;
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
  mesh.geometry.attributes.coverOwner.clearUpdateRanges();
  mesh.geometry.attributes.coverOwner.array.fill(0, 0, count);
  mesh.geometry.attributes.coverOwner.needsUpdate = true;
  if (first) for (let i = 0; i < 4; i++) Math.random();
  return mesh;
}

/** 준비와 종료에만 장면에 걸고 뗀다. */
export function mountPieces(parent, lifetime, fallback) {
  const bins = fixed;
  if (!bins) return;
  lifetime.defer(() => {
    for (const bin of bins) {
      for (const slot of bin.pool.items) {
        if (slot.session !== lifetime) continue;
        unlink(slot);
        bin.pool.release(slot);
        slot.shell.removeFromParent();
        slot.session = slot.fallback = slot.mesh.material = null;
      }
    }
  });
  for (const bin of bins) for (const slot of bin.pool.items) {
    if (slot.session && slot.session !== lifetime) { unlink(slot); bin.pool.release(slot); }
    slot.session = lifetime;
    slot.fallback = fallback;
    if (!slot.busy) slot.mesh.material = fallback;
    parent.add(slot.shell);
  }
}
export function bindPiece(mesh, carrier, owner = carrier.userData) {
  const slot = slots.get(mesh);
  slot.carrier = carrier;
  slot.owner = owner;
  (owner.cuts ??= []).push(mesh);
}
export function releaseCuts(owner) {
  while (owner?.cuts?.length) {
    const slot = slots.get(owner.cuts.at(-1));
    unlink(slot);
    slot.bin.pool.release(slot);
  }
}
export const cutCounts = () => fixed?.map(({ kind, room, pool }) => ({ kind, room, ...pool.counts() })) ?? [];

export function stockPieces() { fixed ??= fixedStock(); }
export const spare = () => fixed.flatMap(bin => bin.pool.items.filter(slot => !slot.busy).map(slot => slot.mesh.geometry));

function partKind(part) {
  return namesOf(part).some(name => name !== 'coverOwner' && !Object.hasOwn(widths, name))
    ? 'detail' : part.rim ? 'wall' : part.color ? 'painted' : 'plain';
}

/** 긴 난간·외벽은 고정 버퍼 한 칸보다 커도 삼각형 경계에서 이어 그린다. */
export function eachPiece(part, material, origin, draw) {
  if (!part.count) return;
  const kind = partKind(part);
  const room = fixed.findLast(bin => bin.kind === kind).room;
  if (part.count <= room) { draw(piece(part, material, origin, true, kind)); return; }
  const names = namesOf(part);
  for (let start = 0; start < part.count; start += room) {
    const end = Math.min(start + room, part.count), block = { count: end - start };
    for (const name of names) {
      const width = widthOf(part, name);
      block[name] = part[name].subarray(start * width, end * width);
    }
    draw(piece(block, material, origin, !start, kind));
  }
}

/** 조각 하나의 메쉬. `origin` 이 조각의 원점이 된다. */
export function piece(part, material, [ox, oy, oz] = [0, 0, 0], first = true, kind = partKind(part)) {
  const { count } = part, detail = kind === 'detail';
  if (!count) return undefined;
  const mesh = takeCut(kind, count, first), { geometry } = mesh;
  mesh.material = material;
  const box = geometry.boundingBox.makeEmpty();
  for (const name in geometry.attributes) {
    if (name === 'coverOwner') continue;
    const size = geometry.attributes[name].itemSize;
    const attribute = geometry.attributes[name], { array } = attribute, from = part[name];
    if (!from) array.fill(name === 'color' ? 1 : 0, 0, count * size);
    else if (name === 'normal' && !detail) for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) array[i * 4 + c] = Math.round(from[i * 3 + c] * 127);
    else if (name === 'position') {
      for (let i = 0; i < count * 3; i += 3) {
        array[i] = from[i] - ox; array[i + 1] = from[i + 1] - oy; array[i + 2] = from[i + 2] - oz;
        box.expandByPoint(p.fromArray(array, i));
      }
    }
    else array.set(from.length > count * size ? from.subarray(0, count * size) : from);
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * size);
    attribute.needsUpdate = true;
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

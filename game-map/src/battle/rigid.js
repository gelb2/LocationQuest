// 정본: [강체 묶음](../../../design/RENDERING-STRATEGY-CANON.md#강체-묶음)
// 전차와 적은 따로 움직이는 부품마다 메시가 하나다. 부품의 정점을 한 버퍼에 이어 두고, 같은 재질의 부품은 자리만 달리해 한 번에 그린다.
import * as T from 'three';
import { unitLayer } from './host.js';

/** 한 번에 그리는 부품 수와, 한 장에 쓰는 묶음 수. 모자라면 남는 부품은 제 메시로 그린다. */
const most = 64;
const plainRender = T.Object3D.prototype.onBeforeRender;

/** 같은 짜임의 도형을 한 버퍼에 잇는다. 도형마다 제 구간만 그리도록 바꾸므로 따로 그려도 같은 그림이다. */
export function shareGeometries(geometries) {
  const kinds = new Map(), shares = [];
  for (const geometry of new Set(geometries)) {
    const { attributes, index } = geometry;
    if (!index || geometry.userData.rigid) continue;
    const key = Object.keys(attributes).sort().map(name => [name, attributes[name].itemSize, attributes[name].array.constructor.name, attributes[name].normalized].join()).join('|');
    if (!kinds.has(key)) kinds.set(key, []);
    kinds.get(key).push(geometry);
  }
  for (const list of kinds.values()) {
    if (list.length < 2) continue;
    const share = new T.BufferGeometry(), [first] = list;
    let vertices = 0, indices = 0;
    for (const { attributes, index } of list) { vertices += attributes.position.count; indices += index.count; }
    for (const name in first.attributes) {
      const { itemSize, normalized, array } = first.attributes[name], whole = new array.constructor(vertices * itemSize);
      let to = 0;
      for (const { attributes } of list) { whole.set(attributes[name].array, to); to += attributes[name].array.length; }
      share.setAttribute(name, new T.BufferAttribute(whole, itemSize, normalized));
    }
    const order = new (vertices > 65535 ? Uint32Array : Uint16Array)(indices);
    share.setIndex(new T.BufferAttribute(order, 1));
    share.boundingSphere = new T.Sphere();
    // 정점을 올린 뒤에는 배열을 비우므로 크기를 적어 둔다.
    share.userData.indexBytes = order.BYTES_PER_ELEMENT;
    let base = 0, start = 0;
    for (const geometry of list) {
      const { index, attributes: { position } } = geometry, { count } = index, vertexCount = position.count;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      for (let i = 0; i < count; i++) order[start + i] = index.array[i] + base;
      for (const group of geometry.groups) group.start += start;
      for (const name in share.attributes) geometry.setAttribute(name, share.attributes[name]);
      geometry.setIndex(share.index);
      geometry.setDrawRange(start, count);
      geometry.userData.rigid = share;
      base += vertexCount;
      start += count;
    }
    shares.push(share);
  }
  return shares;
}

const twins = new WeakMap();
/** 묶어 그릴 재질을 등록한다. 색과 그림은 원래 재질의 지금 값을 그대로 읽는다. 로딩에서 부른다. */
export function admitRigid(material) {
  if (twins.has(material)) return twins.get(material);
  if (!material.isMeshStandardMaterial || material.transparent) return undefined;
  const twin = Object.create(material), own = new T.Material();
  Object.defineProperties(twin, { id: { value: own.id }, uuid: { value: own.uuid }, _listeners: { value: undefined, writable: true } });
  material.addEventListener('dispose', () => twin.dispatchEvent({ type: 'dispose' }));
  twins.set(material, twin);
  return twin;
}

class Rigid extends T.Mesh {
  constructor(geometry, material, matrices, row) {
    super(geometry, material);
    const slots = Uint32Array.from({ length: most }, (_, i) => row * most + i);
    this.isBatchedMesh = true;
    this.row = row;
    this.layers.enableAll();
    this.name = 'Battle rigid';
    this._matricesTexture = matrices;
    this._indirectTexture = new T.DataTexture(slots, most, 1, T.RedIntegerFormat, T.UnsignedIntType);
    this._indirectTexture.needsUpdate = true;
    this._colorsTexture = null;
    this._multiDrawStarts = new Int32Array(most);
    this._multiDrawCounts = new Int32Array(most);
    this._multiDrawCount = 0;
    this._multiDrawBytesPerElement = 1;
    this.frustumCulled = this.matrixAutoUpdate = this.matrixWorldAutoUpdate = false;
  }
  put(start, count) {
    const at = this._multiDrawCount++;
    this._multiDrawStarts[at] = start * this.geometry.userData.indexBytes;
    this._multiDrawCounts[at] = count;
    return at;
  }
}

const empty = new T.BufferGeometry(), blank = new T.MeshBasicMaterial();
const sphere = new T.Sphere(), projection = new T.Matrix4(), frustum = new T.Frustum();
empty.setIndex([]);

/** 화면 하나나 그림자 하나에 쓰는 묶음. `gather` 가 물체 나무를 한 번 훑어 묶음과 낱개로 가른다. */
export function rigidSet(rows, layers, { depth = false } = {}) {
  const table = new Float32Array(rows * most * 16), picture = new T.DataTexture(table, most * 4, rows, T.RGBAFormat, T.FloatType);
  // three 는 구간 하나를 텍스처의 한 줄 안에서만 올린다. 묶음마다 한 줄이고 구간도 하나다.
  const ranges = Array.from({ length: rows }, (_, row) => ({ start: row * most * 16, count: 0 })), batches = Array.from({ length: rows }, (_, row) => new Rigid(empty, blank, picture, row));
  const seen = new T.Layers();
  // `single` 과 `many` 는 묶지 못한 메시와 인스턴스 메시다. 그림자는 둘의 셰이더가 달라 나눠 그린다.
  const single = [], many = [], packed = [];
  let used = 0, parts = 0;
  picture.needsUpdate = true;

  function batchFor(share, material, receives) {
    for (let i = used - 1; i >= 0; i--) {
      const batch = batches[i];
      if (batch.geometry === share && batch.material === material && batch.receiveShadow === receives && batch._multiDrawCount < most) return batch;
    }
    if (used === rows) return undefined;
    const batch = batches[used];
    batch.geometry = share; batch.material = material; batch.receiveShadow = receives; batch._multiDrawCount = 0;
    packed.push(batch);
    used++;
    return batch;
  }
  function put(mesh, share, material, start, count) {
    const batch = batchFor(share, material, mesh.receiveShadow);
    if (!batch) return false;
    const at = (batch.row * most + batch.put(start, count)) * 16, { elements } = mesh.matrixWorld;
    for (let i = 0; i < 16; i++) table[at + i] = elements[i];
    parts++;
    return true;
  }
  /** 묶음에 넣었거나 화면 밖이라 그리지 않아도 되면 참. */
  function take(mesh) {
    const { geometry, material } = mesh, share = geometry.userData.rigid;
    if (!share || mesh.isInstancedMesh || mesh.renderOrder || mesh.onBeforeRender !== plainRender) return false;
    const e = mesh.matrixWorld.elements;
    // 뒤집힌 부품은 앞면의 방향이 반대라 함께 그리지 못한다.
    if (e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5]) < 0) return false;
    const list = Array.isArray(material);
    if (!depth) {
      if (!list) { if (!material.visible || !twins.has(material)) return false; }
      else for (let i = 0; i < geometry.groups.length; i++) if (!twins.has(material[geometry.groups[i].materialIndex])) return false;
    }
    if (mesh.frustumCulled && !frustum.intersectsSphere(sphere.copy(geometry.boundingSphere).applyMatrix4(mesh.matrixWorld))) return true;
    if (depth || !list) return put(mesh, share, depth ? blank : twins.get(material), geometry.drawRange.start, geometry.drawRange.count);
    if (used + geometry.groups.length > rows) return false;
    for (let i = 0; i < geometry.groups.length; i++) {
      const { start, count, materialIndex } = geometry.groups[i];
      if (count) put(mesh, share, twins.get(material[materialIndex]), start, count);
    }
    return true;
  }
  function walk(children) {
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      if (!child.visible) continue;
      const own = child.children;
      if (child.isMesh || child.isSprite || child.isLight || child.isLine || child.isPoints || child.renderOrder) {
        if (child.layers.test(seen) || child.isGroup) {
          // 자식이 있는 메시는 three 가 자식까지 그린다.
          if (own.length || !child.isMesh || !take(child)) (depth && child.isInstancedMesh ? many : single).push(child);
          continue;
        }
      }
      if (own.length) walk(own);
    }
  }
  return {
    single, many, packed, batches,
    counts: () => ({ batches: used, parts, single: single.length, many: many.length }),
    /** `mask` 는 볼 층. 넘기지 않으면 만들 때 정한 층을 본다. */
    gather(children, camera, first = layers[0], second = layers[1]) {
      single.length = many.length = packed.length = used = parts = 0;
      seen.set(first);
      if (second !== undefined) seen.enable(second);
      frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      walk(children);
      if (!used) return;
      picture.updateRanges.length = 0;
      for (let i = 0; i < used; i++) { ranges[i].count = batches[i]._multiDrawCount * 16; picture.updateRanges.push(ranges[i]); }
      picture.needsUpdate = true;
    },
    dispose() { picture.dispose(); for (const { _indirectTexture } of batches) _indirectTexture.dispose(); },
  };
}

/** 묶음의 셰이더를 로딩에서 엮고 버퍼를 올리려고, 메시의 준비 목록에 같은 재질의 묶음을 하나씩 덧붙인다. */
export function rigidWarm() {
  const picture = new T.DataTexture(new Float32Array(most * 16).map((_, i) => i % 16 % 5 ? 0 : 1), most * 4, 1, T.RGBAFormat, T.FloatType);
  const batch = [new Rigid(empty, blank, picture, 0)], done = new Set();
  picture.needsUpdate = true;
  return {
    *entries(list) {
      for (const entry of list) {
        yield entry;
        const { object, geometry, material, start } = entry, share = geometry.userData.rigid, twin = share && !object.isInstancedMesh && admitRigid(material);
        if (!twin || done.has(twin)) continue;
        done.add(twin);
        const [mesh] = batch;
        yield { object: mesh, geometry: share, material: twin, start, ready() { mesh.geometry = share; mesh._multiDrawCount = 0; mesh.put(start, 3); mesh.receiveShadow = true; } };
      }
    },
    dispose() { picture.dispose(); batch[0]._indirectTexture.dispose(); },
  };
}

/** 지도 장면을 그리는 동안만 전투 나무 대신 가려 낸 목록을 그린다. */
export function rigidScene(scene, battle) {
  const main = rigidSet(32, [unitLayer]), before = scene.onBeforeRender, after = scene.onAfterRender, flat = [], none = [];
  let real, depth = 0;
  scene.onBeforeRender = function (renderer, drawn, eye, target) {
    before.call(this, renderer, drawn, eye, target);
    if (depth++ || drawn.overrideMaterial) return;
    real = battle.children;
    // 강의 거울상처럼 전투 층을 보지 않는 그림은 전투 물체를 훑지 않는다.
    if (!eye.layers.isEnabled(unitLayer)) { battle.children = none; return; }
    main.gather(real, eye);
    flat.length = 0;
    for (let i = 0; i < main.single.length; i++) flat.push(main.single[i]);
    for (let i = 0; i < main.packed.length; i++) flat.push(main.packed[i]);
    battle.children = flat;
  };
  scene.onAfterRender = function (renderer, drawn, eye) {
    if (depth && !--depth && real) { battle.children = real; real = undefined; }
    after.call(this, renderer, drawn, eye);
  };
  return {
    /** 전투 물체의 진짜 목록. 그리는 중에도 같다. */
    children: () => real ?? battle.children,
    counts: main.counts,
    /** 그리다가 멈췄으면 다음 장을 그리기 전에 되돌린다. */
    restore() { if (real) battle.children = real; real = undefined; depth = 0; },
    dispose() { this.restore(); scene.onBeforeRender = before; scene.onAfterRender = after; main.dispose(); },
  };
}

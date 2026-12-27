// 정본: [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 먼 차, 가로등, 정류장, 담장, 거리 상자를 대신하는 불투명한 상자. 종류를 가리지 않고 지도 전체를 드로우콜 하나로 그린다.
import * as THREE from 'three';
import { instanceDither } from '../lod.js';
import { touch } from '../picture-size.js';
import { unitBox } from '../prop-cells.js';
import { sendRange } from '../prop-sets.js';
import { markMoving } from '../static-cache.js';
import { keepThin, orderThin } from '../thin-parts.js';
import { finishOf, readFinish } from './look.js';
import { detailLayer } from './names.js';

export { glows } from './look.js';
const byte = value => Math.round(Math.min(1, Math.max(0, value)) * 255);

/** 상자 하나를 적는다. `size` 와 `at` 은 모형 좌표의 크기와 가운데(m), `paint` 는 물건마다의 색을 곱하는 것, `taper` 는 아랫면에 견준 윗면의 폭과 깊이,
 * `env` 는 하늘이 비치는 세기다(자동차 도장 1.5). `basis` 는 기운 상자의 세 축을 담은 행렬이고, 똑바로 선 것은 비운다. */
export function box(size, at, hex, { paint = false, taper = [1, 1], basis, ...finish } = {}) {
  const { r, g, b } = new THREE.Color(hex);
  return Object.freeze({ size, at, tone: [r, g, b], paint, basis: basis?.elements, finish: new Uint32Array(new Uint8Array(finishOf(finish)).buffer)[0], taper: new Uint32Array(new Uint8Array([byte(taper[0]), byte(taper[1]), 0, 0]).buffer)[0] });
}
/** 상자들을 모두 감싼 테두리와 가장 긴 변. */
export function boundsOf(boxes) {
  const all = new THREE.Box3(), one = new THREE.Box3(), size = new THREE.Vector3(), at = new THREE.Vector3();
  for (const each of boxes) {
    const [w, h, d] = each.size, m = each.basis;
    if (m) size.set(...[0, 1, 2].map(k => Math.abs(m[k]) * w + Math.abs(m[4 + k]) * h + Math.abs(m[8 + k]) * d)); else size.set(w, h, d);
    all.union(one.setFromCenterAndSize(at.fromArray(each.at), size));
  }
  return all;
}

function boxMaterial(name) {
  const material = new THREE.MeshStandardMaterial({ name });
  if (touch) keepThin(material, 'boxes');
  const { light } = readFinish(material, 'street-boxes', { declare: 'attribute vec4 boxTaper;', shape: 'transformed.xz *= mix(vec2(1.), boxTaper.xy, position.y + .5);' });
  instanceDither(material);
  return { material, light };
}

/** 한 조각이 고른 상자들. 조각은 자기 것만 다시 적고, 합쳐 올리는 일은 묶음이 한다. */
class Chosen {
  count = 0; matrix = new Float32Array(16 * 64); color = new Float32Array(3 * 64); dither = new Float32Array(64); finish = new Uint32Array(64); taper = new Uint32Array(64);
  low = [Infinity, Infinity, Infinity]; high = [-Infinity, -Infinity, -Infinity];
  constructor(told) { this.told = told; }
  /** 처음부터 다시 적는다. */
  begin() {
    if (this.count) this.told();
    this.count = 0; this.low.fill(Infinity); this.high.fill(-Infinity);
  }
  grow() {
    for (const name of ['matrix', 'color', 'dither', 'finish', 'taper']) { const old = this[name], wide = this[name] = new old.constructor(old.length * 2); wide.set(old); }
  }
  /** 행렬 `m` 의 `o` 번째부터 놓인 물건의 상자를 모두 적는다. `[east, south]` 는 그 행렬이 선 조각의 자리, `tint` 의 `t` 번째부터는 물건의 색이다. */
  put(boxes, m, o, [east, south], tint, t, dither) {
    for (const { size: [w, h, d], at: [ax, ay, az], tone, paint, finish, taper, basis: b } of boxes) {
      if (this.count === this.dither.length) this.grow();
      const slot = this.count++, { matrix, color, low, high } = this, p = slot * 16;
      for (let k = 0; k < 3; k++) {
        const x = m[o + k], y = m[o + 4 + k], z = m[o + 8 + k], middle = m[o + 12 + k] + x * ax + y * ay + z * az + (k === 0 ? east : k === 2 ? south : 0);
        const u = (b ? x * b[0] + y * b[1] + z * b[2] : x) * w, v = (b ? x * b[4] + y * b[5] + z * b[6] : y) * h, s = (b ? x * b[8] + y * b[9] + z * b[10] : z) * d;
        const reach = (Math.abs(u) + Math.abs(v) + Math.abs(s)) / 2;
        matrix[p + k] = u; matrix[p + 4 + k] = v; matrix[p + 8 + k] = s; matrix[p + 12 + k] = middle;
        if (middle - reach < low[k]) low[k] = middle - reach;
        if (middle + reach > high[k]) high[k] = middle + reach;
        color[slot * 3 + k] = paint && tint ? tone[k] * tint[t + k] : tone[k];
      }
      matrix[p + 3] = matrix[p + 7] = matrix[p + 11] = 0; matrix[p + 15] = 1;
      this.dither[slot] = dither; this.finish[slot] = finish; this.taper[slot] = taper;
    }
    this.told();
  }
}

/** 상자를 그리지 않고 셰이더만 준비하는 장면(street-rehearsal.js)에 주는 빈 묶음. */
export const unsent = { owner: () => undefined, drop() {} };

/** `name` 은 'Impostor 종류 …' 꼴이다. 끝이 가장 먼 종류를 맨 앞에 적는다. `moving` 은 움직이는 것의 묶음이다. 강 거울에도 비치고, 위에서 본 정지 그림에는 넣지 않는다. */
export function streetBoxes(name, { moving = false, room = 1024 } = {}) {
  const { material, light } = boxMaterial(name), geometry = unitBox(), owners = new Set(), low = [0, 0, 0], high = [0, 0, 0], group = new THREE.Group();
  if (moving) markMoving(group);
  geometry.deleteAttribute('color');
  let mesh, changed = false;
  const told = () => { changed = true; };
  function made(size) {
    mesh?.removeFromParent(); mesh?.dispose();
    mesh = new THREE.InstancedMesh(geometry, material, size);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(size), 1));
    for (const each of ['boxFinish', 'boxTaper']) geometry.setAttribute(each, new THREE.InstancedBufferAttribute(new Uint8Array(size * 4), 4, true));
    Object.assign(mesh, { name, count: 0, visible: false, receiveShadow: true, boundingSphere: new THREE.Sphere() });
    if (!moving) mesh.layers.set(detailLayer);
    // 로딩에서는 담긴 것이 없어도 하나를 그려 셰이더를 준비한다(tile-warm.js).
    mesh.userData.reserved = true;
    group.add(orderThin(mesh));
  }
  made(room);
  return {
    group, material, light,
    get mesh() { return mesh; },
    /** 새 조각의 자리. 조각이 닫히면 `drop` 에 돌려준다. */
    owner() { const own = new Chosen(told); owners.add(own); return own; },
    drop(own) { if (owners.delete(own) && own.count) changed = true; },
    /** 조각마다 고른 것을 이어 붙여 보낸다. 아무도 다시 고르지 않은 장에는 하는 일이 없다. */
    send() {
      if (!changed) return;
      changed = false;
      let total = 0;
      for (const { count } of owners) total += count;
      if (total > mesh.instanceMatrix.count) made(Math.max(total, mesh.instanceMatrix.count * 2));
      const { lodDither, boxFinish, boxTaper } = geometry.attributes, finish = new Uint32Array(boxFinish.array.buffer), taper = new Uint32Array(boxTaper.array.buffer);
      let at = 0;
      low.fill(Infinity); high.fill(-Infinity);
      for (const own of owners) {
        const { count } = own;
        if (!count) continue;
        mesh.instanceMatrix.array.set(own.matrix.subarray(0, count * 16), at * 16);
        mesh.instanceColor.array.set(own.color.subarray(0, count * 3), at * 3);
        lodDither.array.set(own.dither.subarray(0, count), at);
        finish.set(own.finish.subarray(0, count), at);
        taper.set(own.taper.subarray(0, count), at);
        for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], own.low[k]); high[k] = Math.max(high[k], own.high[k]); }
        at += count;
      }
      mesh.count = total;
      mesh.visible = total > 0;
      if (!total) return;
      mesh.boundingSphere.center.set((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2);
      mesh.boundingSphere.radius = Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2;
      sendRange(mesh.instanceMatrix, total * 16);
      sendRange(mesh.instanceColor, total * 3);
      sendRange(lodDither, total);
      sendRange(boxFinish, total * 4);
      sendRange(boxTaper, total * 4);
    },
    bytes: () => [mesh.instanceMatrix, mesh.instanceColor, ...['lodDither', 'boxFinish', 'boxTaper'].map(each => geometry.attributes[each])].reduce((sum, { array }) => sum + array.byteLength, 0),
    dispose() { group.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose(); },
  };
}

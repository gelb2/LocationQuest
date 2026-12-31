// 정본: [그리는 조건](../../../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 먼 차, 가로등, 정류장, 담장, 거리 상자를 대신하는 불투명한 상자. 종류를 가리지 않고 지도 전체를 드로우콜 하나로 그린다.
import * as THREE from 'three';
import { instanceDither } from '../lod.js';
import { touch } from '../picture-size.js';
import { unitBox } from '../prop-cells.js';
import { sendRange } from '../prop-sets.js';
import { markMoving } from '../static-cache.js';
import { keepThin, orderThin } from '../thin-parts.js';
import { finishOf, mostPower, readFinish } from './look.js';
import { detailLayer } from './names.js';

export { glows } from './look.js';
const byte = value => Math.round(Math.min(1, Math.max(0, value)) * 255);
/** 면의 밝기를 한 바이트에 적는다. 128 이 상자의 색 그대로이고, 제곱으로 펴서 0~3.97배를 담는다. */
const shadeByte = value => Math.round(Math.min(255, Math.sqrt(Math.max(0, value)) * 128)), four = bytes => new Uint32Array(new Uint8Array(bytes).buffer)[0];
/** 한 면에 적을 수 있는 가장 밝은 배수. */
export const mostShade = (255 / 128) ** 2;

/** 상자 하나를 적는다. `size` 와 `at` 은 모형 좌표의 크기와 가운데(m), `paint` 는 물건마다의 색을 곱하는 것, `taper` 는 아랫면에 견준 윗면의 폭과 깊이,
 * `env` 는 하늘이 비치는 세기다(자동차 도장 1.5). `shade` 는 상자의 색에 견준 면마다의 밝기 [동, 서, 남, 북, 위](모형 좌표의 +x, -x, +z, -z, +y), `power` 는 `glows.own` 과 `glows.warm` 이 밤에 내는 빛의 세기다. `basis` 는 기운 상자의 세 축을 담은 행렬이고, 똑바로 선 것은 비운다. */
export function box(size, at, hex, { paint = false, taper = [1, 1], shade = [1, 1, 1, 1, 1], power = 0, basis, ...finish } = {}) {
  const { r, g, b } = new THREE.Color(hex);
  return Object.freeze({ size, at, tone: [r, g, b], narrow: taper, rough: finish.rough, paint, basis: basis?.elements, finish: four(finishOf(finish)),
    taper: four([byte(taper[0]), byte(taper[1]), shadeByte(shade[4]), byte(Math.sqrt(power / mostPower))]), shade: four(shade.slice(0, 4).map(shadeByte)) });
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
  const { light, glow } = readFinish(material, 'street-boxes', { declare: 'attribute vec4 boxTaper, boxShade;', shape: `transformed.xz *= mix(vec2(1.), boxTaper.xy, position.y + .5);
      float boxSide = normal.y > .5 ? boxTaper.z : normal.y < -.5 ? ${128 / 255} : normal.x > .5 ? boxShade.x : normal.x < -.5 ? boxShade.y : normal.z > .5 ? boxShade.z : boxShade.w;
      vColor.rgb *= boxSide * boxSide * ${mostShade};`,
    // 위가 좁은 상자의 옆면은 위로 누워 하늘과 해를 더 받는다.
    lean: 'objectNormal.y += dot(abs(normal.xz), .5 - boxTaper.xy * .5);', power: 'boxTaper.w * boxTaper.w' });
  instanceDither(material);
  // 그림 도구(verification/street-boxes/raster.mjs)가 밤의 빛을 읽는다.
  material.userData.glow = glow;
  return { material, light };
}

/** 조각이 한 번에 빌리는 상자의 수. */
export const page = 64;
const fields = { matrix: [Float32Array, 16], color: [Float32Array, 3], dither: [Float32Array, 1], finish: [Uint32Array, 1], taper: [Uint32Array, 1], shade: [Uint32Array, 1] };
/** 조각들이 고른 상자를 적어 두는 자리. 로딩에서 한 번에 잡고 조각마다 한 쪽(상자 64개)씩 빌려 쓴다. 전투 중에는 늘리지 않는다. */
class Shelf {
  /** 자리가 모자라 적지 못한 상자의 수. 시험이 0인지 본다(verification/street-boxes). */
  missed = 0;
  used = 0; most = 0;
  constructor(pages) {
    for (const [name, [Kind, width]] of Object.entries(fields)) {
      const all = this[name] = new Kind(pages * page * width);
      // 쪽마다의 창을 미리 만들어 두면 보낼 때 새로 만드는 것이 없다.
      this[name + 'Of'] = Array.from({ length: pages }, (_, i) => all.subarray(i * page * width, (i + 1) * page * width));
    }
    /** 상자마다 그것을 적은 모형의 이름이나 조건표의 줄. GPU 에는 올리지 않는다. */
    this.from = Array.from({ length: pages * page }, () => '');
    this.next = Int16Array.from({ length: pages }, (_, i) => i + 1 < pages ? i + 1 : -1);
    this.free = 0;
  }
  take() {
    const at = this.free;
    if (at < 0) return at;
    this.free = this.next[at]; this.next[at] = -1;
    this.used++; this.most = Math.max(this.most, this.used);
    return at;
  }
  give(at) { while (at >= 0) { const { next } = this, after = next[at]; next[at] = this.free; this.free = at; this.used--; at = after; } }
}
/** 한 조각이 고른 상자들. 조각은 자기 것만 다시 적고, 합쳐 올리는 일은 묶음이 한다. */
class Chosen {
  count = 0; first = -1; last = -1;
  low = [Infinity, Infinity, Infinity]; high = [-Infinity, -Infinity, -Infinity];
  constructor(shelf, told) { this.shelf = shelf; this.told = told; }
  /** 처음부터 다시 적는다. */
  begin() {
    if (this.count) this.told();
    this.shelf.give(this.first);
    this.count = 0; this.first = this.last = -1; this.low.fill(Infinity); this.high.fill(-Infinity);
  }
  /** 다음 상자를 적을 자리. 남은 자리가 없으면 -1 이다. */
  seat() {
    const { shelf } = this, within = this.count % page;
    if (!within) {
      const fresh = shelf.take();
      if (fresh < 0) { shelf.missed++; return -1; }
      if (this.last < 0) this.first = fresh; else shelf.next[this.last] = fresh;
      this.last = fresh;
    }
    this.count++;
    return this.last * page + within;
  }
  /** 행렬 `m` 의 `o` 번째부터 놓인 물건의 상자를 모두 적는다. `[east, south]` 는 그 행렬이 선 조각의 자리, `tint` 의 `t` 번째부터는 물건의 색, `from` 은 가까이에서 그 물건을 그리는 모형의 이름이나 조건표의 줄이다. */
  put(boxes, m, o, [east, south], tint, t, dither, from = '') {
    for (const { size: [w, h, d], at: [ax, ay, az], tone, paint, finish, taper, shade, basis: b } of boxes) {
      const slot = this.seat();
      if (slot < 0) break;
      const { low, high, shelf } = this, { matrix, color } = shelf, p = slot * 16;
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
      shelf.dither[slot] = dither; shelf.finish[slot] = finish; shelf.taper[slot] = taper; shelf.shade[slot] = shade; shelf.from[slot] = from;
    }
    this.told();
  }
}

/** 상자를 그리지 않고 셰이더만 준비하는 장면(street-rehearsal.js)에 주는 빈 묶음. */
export const unsent = { owner: () => undefined, drop() {} };

/** `name` 은 'Impostor 종류 …' 꼴이다. 끝이 가장 먼 종류를 맨 앞에 적는다. `moving` 은 움직이는 것의 묶음이다. 강 거울에도 비치고, 위에서 본 정지 그림에는 넣지 않는다.
 * `room` 은 담을 수 있는 상자의 수다. 여기서 모두 잡고 그 뒤에는 만들지 않는다. 지도의 값은 실제 길에서 가장 많았던 수로 정한다(verification/street-boxes). */
export function streetBoxes(name, { moving = false, room = 1024 } = {}) {
  const pages = Math.ceil(room / page), size = (pages + 1) * page, shelf = new Shelf(pages), { material, light } = boxMaterial(name), geometry = unitBox(), owners = new Set(), low = [0, 0, 0], high = [0, 0, 0], group = new THREE.Group();
  if (moving) markMoving(group);
  geometry.deleteAttribute('color');
  let changed = false;
  const told = () => { changed = true; }, mesh = new THREE.InstancedMesh(geometry, material, size);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(size * 3), 3);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(size), 1));
  for (const each of ['boxFinish', 'boxTaper', 'boxShade']) geometry.setAttribute(each, new THREE.InstancedBufferAttribute(new Uint8Array(size * 4), 4, true));
  Object.assign(mesh, { name, count: 0, visible: false, receiveShadow: true, boundingSphere: new THREE.Sphere() });
  if (!moving) mesh.layers.set(detailLayer);
  // 로딩에서는 담긴 것이 없어도 하나를 그려 셰이더를 준비한다(tile-warm.js).
  mesh.userData.reserved = true;
  group.add(orderThin(mesh));
  const { lodDither, boxFinish, boxTaper, boxShade } = geometry.attributes, [finish, taper, shade] = [boxFinish, boxTaper, boxShade].map(({ array }) => new Uint32Array(array.buffer));
  return {
    /** `owners` 의 차례가 메시에 이어 붙이는 차례다. */
    group, material, light, mesh, shelf, owners,
    /** 새 조각의 자리. 조각이 닫히면 `drop` 에 돌려준다. */
    owner() { const own = new Chosen(shelf, told); owners.add(own); return own; },
    drop(own) { if (owners.delete(own)) own.begin(); },
    /** 조각마다 고른 것을 이어 붙여 보낸다. 아무도 다시 고르지 않은 장에는 하는 일이 없다. */
    send() {
      if (!changed) return;
      changed = false;
      let total = 0;
      low.fill(Infinity); high.fill(-Infinity);
      for (const own of owners) {
        let left = own.count;
        // 쪽을 통째로 옮긴다. 덜 찬 쪽의 뒷자리는 다음 것이 덮어쓴다.
        for (let at = own.first; left > 0; at = shelf.next[at], left -= page) {
          mesh.instanceMatrix.array.set(shelf.matrixOf[at], total * 16);
          mesh.instanceColor.array.set(shelf.colorOf[at], total * 3);
          lodDither.array.set(shelf.ditherOf[at], total);
          finish.set(shelf.finishOf[at], total);
          taper.set(shelf.taperOf[at], total);
          shade.set(shelf.shadeOf[at], total);
          total += Math.min(left, page);
        }
        if (own.count) for (let k = 0; k < 3; k++) { low[k] = Math.min(low[k], own.low[k]); high[k] = Math.max(high[k], own.high[k]); }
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
      sendRange(boxShade, total * 4);
    },
    /** GPU에 올리는 바이트. 고르는 자리(`shelf`)는 같은 크기를 JS에 한 벌 더 둔다. */
    bytes: () => [mesh.instanceMatrix, mesh.instanceColor, lodDither, boxFinish, boxTaper, boxShade].reduce((sum, { array }) => sum + array.byteLength, 0),
    dispose() { group.removeFromParent(); mesh.dispose(); geometry.dispose(); material.dispose(); },
  };
}

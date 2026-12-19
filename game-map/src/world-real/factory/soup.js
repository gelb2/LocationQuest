// 서울 건물 제작기 · 부품 메쉬의 바닥 도구. 다각형 한 장씩 받아 위치·법선·미터 기준 UV·색조·slot을 쌓는다.
// UV는 면이 놓인 평면에 투영한 미터 값을 타일 크기로 나눈 것이라, 어떤 면이든 한 타일이 항상 같은 미터를 덮는다.
import * as THREE from 'three';
import { mergeGeoParts } from '../mesh-utils.js';

const up = [0, 1, 0];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const s = Math.hypot(...a) || 1; return [a[0] / s, a[1] / s, a[2] / s]; };

/** 면 법선과 그 평면의 미터 축. 수직·경사면은 (수평 접선, 경사 위쪽), 수평면은 (x, z). */
export function planeAxes(n) {
  // 거의 수평(경사 1% 안)일 때만 x·z로 투영한다. 그보다 기운 면은 면 위의 미터로 잰다(그렇지 않으면 완만한 지붕의 무늬가 1/cos만큼 늘어난다).
  if (Math.abs(n[1]) > .99995) return [[1, 0, 0], [0, 0, n[1] > 0 ? -1 : 1]];
  const u = unit(cross(up, n));
  return [u, cross(n, u)];
}

export class Soup {
  /** tiles = 재질 층 번호 -> [가로 m, 세로 m]. 층 번호 없이 쓰는 면(sign, 소품)은 uv를 직접 준다. */
  constructor(tiles) {
    this.tiles = tiles;
    this.position = []; this.normal = []; this.uv = []; this.color = []; this.slot = []; this.index = [];
    this.parts = {};
  }

  /**
   * points: 3~4개 이상의 3D 점(볼록 다각형). 앞면이 바깥을 보게 hint(바깥 방향)를 준다.
   * layer: 재질 층, tint: 꼭짓점 색조(하나 또는 점마다), wear: 마모, dirt: 때, drop: 처마에서 내려온 거리(m), off: UV 이동(m), uv: 직접 UV 목록.
   */
  poly(points, { layer = 0, tint = [1, 1, 1], wear = 0, dirt = 0, drop = 0, off = [0, 0], hint, uv, part = 'body' } = {}) {
    let n = [0, 0, 0];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const size = Math.hypot(...n);
    if (size < 1e-9) return 0;
    n = [n[0] / size, n[1] / size, n[2] / size];
    if (hint && dot(n, hint) < 0) { points = points.toReversed(); n = [-n[0], -n[1], -n[2]]; if (Array.isArray(tint[0])) tint = tint.toReversed(); if (uv) uv = uv.toReversed(); }
    // 수평면은 변마다 다른 UV 이동을 받지 않는다(이웃 변의 면과 모서리에서 어긋나지 않게).
    if (Math.abs(n[1]) > .99995) off = [0, 0];
    // 거의 같은 평면의 지붕 삼각형들이 제각기 조금씩 다른 법선으로 투영하면 같은 꼭짓점의 UV가 어긋난다(T5). 기운 면은 법선을 0.02 단위로 맞춰 축을 정한다.
    let axisNormal = n;
    if (Math.abs(n[1]) > .05) { const q = n.map(v => Math.round(v / .02) * .02), size2 = Math.hypot(...q); if (size2 > 0) axisNormal = q.map(v => v / size2); }
    const start = this.position.length / 3, [ua, va] = planeAxes(axisNormal), [tw, th] = this.tiles?.[layer] ?? [1, 1];
    points.forEach((p, i) => {
      this.position.push(...p); this.normal.push(...n);
      if (uv) this.uv.push(...uv[i]); else this.uv.push((dot(p, ua) + off[0]) / tw, (dot(p, va) + off[1]) / th);
      this.color.push(...(Array.isArray(tint[0]) ? tint[i] : tint));
      this.slot.push(layer, wear, dirt, drop);
    });
    for (let i = 2; i < points.length; i++) this.index.push(start, start + i - 1, start + i);
    const stat = this.parts[part] ??= { tris: 0, area: 0 };
    stat.tris += points.length - 2; stat.area += size / 2;
    return size / 2;
  }

  get count() { return this.index.length / 3; }

  geometry(name = '') {
    if (!this.index.length) return undefined;
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.index), 1));
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('slot', new THREE.Float32BufferAttribute(this.slot, 4));
    g.userData = { part: name, parts: this.parts };
    return g;
  }
}

/** 부품 지오메트리들을 mesh-utils.mergeGeoParts로 합치고, 그 함수가 모르는 slot 속성만 같은 순서로 이어 붙인다. */
export function mergeParts(geometries) {
  geometries = geometries.filter(Boolean);
  if (!geometries.length) return undefined;
  const merged = mergeGeoParts(geometries), slot = new Float32Array(merged.attributes.position.count * 4);
  let at = 0;
  for (const g of geometries) { slot.set(g.attributes.slot.array, at); at += g.attributes.slot.array.length; }
  merged.setAttribute('slot', new THREE.BufferAttribute(slot, 4));
  merged.userData = { parts: Object.fromEntries(geometries.map(g => [g.userData.part, g.userData.parts])) };
  merged.computeBoundingBox(); merged.computeBoundingSphere();
  return merged;
}

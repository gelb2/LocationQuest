// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// C-130J 파일의 차체와 날을 나눠 담는다. 비행 중에는 정점을 고치지 않고 축의 행렬만 넘긴다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { coarser } from './coarse.js';
import { adPropellerAngle, adPropellers } from './propellers.js';

/** 원본의 정점 색과 법선을 보존하고 사용 중인 정점만 옮긴다. 날은 축을 원점에 둔다. */
function piece(source, indices, origin) {
  const result = new THREE.BufferGeometry(), used = new Map(), vertices = [];
  result.setIndex(indices.map(i => {
    if (!used.has(i)) {
      used.set(i, vertices.length);
      vertices.push(i);
    }
    return used.get(i);
  }));
  for (const [name, { array, itemSize, normalized }] of Object.entries(source.attributes)) {
    const values = new array.constructor(vertices.length * itemSize);
    for (const [row, i] of vertices.entries()) {
      for (let k = 0; k < itemSize; k++) values[row * itemSize + k] = array[i * itemSize + k] - (name === 'position' ? origin[k] : 0);
    }
    result.setAttribute(name, new THREE.BufferAttribute(values, itemSize, normalized));
  }
  result.computeBoundingSphere();
  return result;
}

/** DuskSortie 원본의 날은 축 앞뒤 0.071m 안에 있다. 한 삼각형의 세 꼭짓점이 같은 축의 날 범위에 들어야 분리한다. */
export function transportParts(geometry) {
  const { hubs, radius } = adPropellers.transport, { position } = geometry.attributes;
  const blades = hubs.map(() => []), body = [], indices = geometry.index?.array;
  const span = (radius + .016) ** 2;
  for (let i = 0, n = indices?.length ?? position.count; i < n; i += 3) {
    const corners = indices ? [indices[i], indices[i + 1], indices[i + 2]] : [i, i + 1, i + 2];
    const hub = hubs.findIndex(([x, y, z]) => corners.every(k => {
      const d = (position.getX(k) - x) ** 2 + (position.getY(k) - y) ** 2;
      return Math.abs(position.getZ(k) - z) <= .08 && d >= .25 ** 2 && d <= span;
    }));
    (hub < 0 ? body : blades[hub]).push(...corners);
  }
  // 같은 쪽 두 엔진에 같은 날 모형을 쓴다. 왼쪽의 반사된 원본은 별도 묶음에 담는다.
  return {
    body: piece(geometry, body, [0, 0, 0]),
    blades: [piece(geometry, blades[0], hubs[0]), piece(geometry, blades[2], hubs[2])],
  };
}

/** 동체와 축의 날을 한 도형으로 이어 붙인다. 비행하는 동안 날의 자리와 법선만 다시 올린다. */
export function propellerForm(kind, body, blades, grid) {
  const { hubs } = adPropellers[kind];
  const sides = blades.map(blade => {
    const reduced = grid ? coarser(blade, grid) : blade;
    return !body.index && reduced.index ? reduced.toNonIndexed() : reduced;
  });
  const axes = hubs.map((hub, i) => ({ hub, geometry: sides[sides.length === 1 || i < 2 ? 0 : 1] }));
  const geometry = mergeGeometries([body, ...axes.map(axis => axis.geometry)], true);
  const { position, normal } = geometry.attributes;
  for (const values of [position, normal]) values.setUsage(THREE.DynamicDrawUsage);
  // 회전축 주위를 도는 날의 범위까지 넣은 경계는 모든 비행 시각에 같다.
  body.computeBoundingBox();
  body.computeBoundingSphere();
  const bounds = body.boundingBox.clone(), sphere = body.boundingSphere.clone(), corner = new THREE.Vector3();
  const { center } = sphere;
  for (const { hub: [x, y, z], geometry: blade } of axes) {
    const { position: tips } = blade.attributes;
    let radius = 0, depth = 0;
    for (let i = 0; i < tips.count; i++) {
      radius = Math.max(radius, Math.hypot(tips.getX(i), tips.getY(i)));
      depth = Math.max(depth, Math.abs(tips.getZ(i)));
    }
    bounds.expandByPoint(corner.set(x - radius, y - radius, z - depth));
    bounds.expandByPoint(corner.set(x + radius, y + radius, z + depth));
    sphere.radius = Math.max(sphere.radius, Math.hypot(Math.hypot(x - center.x, y - center.y) + radius, Math.abs(z - center.z) + depth));
  }
  geometry.boundingBox = bounds;
  geometry.boundingSphere = sphere;
  const first = body.attributes.position.count;
  let lastTime;
  function turn(seconds) {
    if (seconds === lastTime) return;
    let start = first;
    for (const { hub: [x, y, z], geometry: blade } of axes) {
      const angle = adPropellerAngle(kind, seconds, x), c = Math.cos(angle), s = Math.sin(angle);
      const { position: p, normal: n } = blade.attributes;
      for (let i = 0; i < p.count; i++, start++) {
        const px = p.getX(i), py = p.getY(i), nx = n.getX(i), ny = n.getY(i);
        position.setXYZ(start, x + c * px - s * py, y + s * px + c * py, z + p.getZ(i));
        normal.setXYZ(start, c * nx - s * ny, s * nx + c * ny, n.getZ(i));
      }
    }
    for (const values of [position, normal]) {
      values.clearUpdateRanges();
      values.addUpdateRange(first * 3, values.array.length - first * 3);
      values.needsUpdate = true;
    }
    lastTime = seconds;
  }
  turn(0);
  return { geometry, turn };
}

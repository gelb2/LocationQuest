// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// C-130J 파일의 차체와 날을 나눠 담는다. 비행 중에는 정점을 고치지 않고 축의 행렬만 넘긴다.
import * as THREE from 'three';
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

/** 한쪽 날을 인스턴스로 묶는다. 몸체가 그림판으로 바뀌어도 원거리 날을 계속 그린다. */
export function propellerRig(kind, levels, material) {
  const { hubs, radius } = adPropellers[kind], group = new THREE.Group(), turn = new THREE.Matrix4();
  const wings = kind === 'transport' ? [hubs.slice(0, 2), hubs.slice(2)] : [hubs];
  const meshes = levels.map(blades => blades.map((geometry, side) => {
    const axes = wings[side], mesh = new THREE.InstancedMesh(geometry, material, axes.length);
    mesh.name = 'Sky ad 프로펠러';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 날이 어느 각도로 돌아도 같은 구를 쓴다.
    const middle = new THREE.Vector3(...axes[0]);
    mesh.boundingSphere = new THREE.Sphere(middle, Math.max(...axes.map(axis => middle.distanceTo(new THREE.Vector3(...axis)))) + radius + .1);
    mesh.visible = false;
    group.add(mesh);
    return { mesh, axes };
  }));
  let lastTime, lastLevel;
  return {
    group,
    turn(seconds, near) {
      const level = near || levels.length === 1 ? 0 : 1;
      if (lastTime === seconds && lastLevel === level) return;
      if (lastLevel !== level) {
        if (lastLevel !== undefined) for (const { mesh } of meshes[lastLevel]) mesh.visible = false;
        for (const { mesh } of meshes[level]) mesh.visible = true;
      }
      for (const { mesh, axes } of meshes[level]) {
        for (const [i, [x, y, z]] of axes.entries()) {
          turn.makeRotationZ(adPropellerAngle(kind, seconds, x)).setPosition(x, y, z);
          mesh.setMatrixAt(i, turn);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
      lastTime = seconds;
      lastLevel = level;
    },
  };
}

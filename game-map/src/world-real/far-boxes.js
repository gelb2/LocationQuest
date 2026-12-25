// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 먼 건물 상자. 조각 너머의 건물마다 상자 하나이고 모두 한 번에 그린다. 겨눈 곳에서 정한 거리 안의 것만 골라 담는다.
import * as THREE from 'three';
import { toneCount } from './far-box-file.js';
import { touch } from './picture-size.js';

export const boxReach = 2600;
const cityReach = 15500, boxStep = 240;
// 터치 기기의 전투는 그리는 끝에 다시 고르는 간격을 더한 거리까지만 상자를 고른다. 그 밖은 셰이더가 버리는 상자다.

// 광주시의 상자에는 건물의 색이 없다. 위에서 본 벽과 지붕의 색을 차례로 돌려 쓴다. 지붕의 마지막은 경사 지붕이다.
const plainWalls = ['#d9d6cf', '#cfc9bd', '#e4e2dc', '#bfc3c4', '#d3c7b4'], plainRoofs = ['#c6c4bd', '#c6c4bd', '#b9b8b2', '#7fa38b', '#7b98ab', '#8b6d5c'];
export const plainTone = (i, pitched) => i % 5 * toneCount + (pitched ? 5 : i * 7 % 5);

/** 상자의 색 번호가 고르는 색(선형)과 건물마다 다른 밝기. 벽의 넷째 값은 창의 몫이다. */
export function boxTones({ walls, roofs }) {
  const fill = (list, Type) => Array.from({ length: toneCount }, (_, i) => new Type(...list[i] ?? []));
  if (walls) return { farWalls: { value: fill(walls, THREE.Vector4) }, farRoofs: { value: fill(roofs, THREE.Vector3) }, farShade: { value: new THREE.Vector2(.86, .20) } };
  const linear = (hex, by) => new THREE.Color(hex).toArray().map(value => value * by);
  // Walls without their windows read lighter than the tiles' facades, so they are toned down.
  return { farWalls: { value: fill(plainWalls.map(hex => [...linear(hex, 1), 0]), THREE.Vector4) }, farRoofs: { value: fill(plainRoofs.map(hex => linear(hex, .85)), THREE.Vector3) },
    farShade: { value: new THREE.Vector2(.60, .12) } };
}

export function farBoxes(meta, boxes, [east0, north0], models) {
  // A box for each building past the tiles: top and four sides, one draw for all of them.
  const shape = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), kept = [0, 1, 2, 4, 5];
  const box = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal']) box.setAttribute(name, shape.attributes[name]);
  box.setIndex(kept.flatMap(group => [...shape.index.array.slice(group * 6, group * 6 + 6)]));
  shape.dispose();
  const { west: boxWest = meta.west, north: boxNorth = meta.north, span: boxSpan = meta.span } = meta.boxes;
  const step = boxSpan / 65535, boxX = boxWest - east0, boxZ = north0 - boxNorth;
  const placed = new THREE.Vector2(Infinity, Infinity), seenFrom = new THREE.Vector2(Infinity, Infinity);
  const bearing = new THREE.Vector3(), seenAlong = new THREE.Vector3();
  const view = new THREE.Frustum(), viewMatrix = new THREE.Matrix4(), district = new THREE.Box3();
  let room = 0, pickedFor = {};
  function grow(need) {
    if (room) box.dispose();
    room = Math.max(4096, 2 ** Math.ceil(Math.log2(need)));
    for (const [name, width] of [['farBox', 4], ['farSide', 3]]) {
      box.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * width), width).setUsage(THREE.DynamicDrawUsage));
    }
  }
  // The city is bucketed once. The flight reads only the districts along the view, with room to move between picks.
  const bucket = 480, across = Math.ceil(boxSpan / bucket), buckets = Array.from({ length: across * across }, () => []);
  for (let i = 0; i < boxes.count; i++) {
    const x = boxes.x[i] * step, z = boxes.z[i] * step;
    if (models?.some(([, mx, mz, radius]) => (x + boxX - mx) ** 2 + (z + boxZ - mz) ** 2 < radius * radius)) continue;
    buckets[Math.min(across - 1, Math.floor(z / bucket)) * across + Math.min(across - 1, Math.floor(x / bucket))].push(i);
  }
  const found = [];
  function pick(camera, target, inner, outer, cells, cx, cz, size, aerial) {
    placed.set(target.x, target.z);
    const eye = aerial ? camera.position : target;
    seenFrom.set(eye.x, eye.z);
    seenAlong.copy(bearing);
    const reach = Math.min(aerial ? cityReach : boxReach, outer), limit = reach ** 2;
    if (aerial) view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    found.length = 0;
    const bounds = start => Math.max(0, Math.min(across - 1, Math.floor(start / bucket)));
    const c0 = bounds(eye.x - boxX - reach), c1 = bounds(eye.x - boxX + reach);
    const r0 = bounds(eye.z - boxZ - reach), r1 = bounds(eye.z - boxZ + reach);
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const list = buckets[row * across + col];
      if (!list.length) continue;
      const x0 = boxX + col * bucket, z0 = boxZ + row * bucket;
      let stride = 1, keepTall = 0;
      if (aerial) {
        const pad = 1200;
        district.min.set(x0 - pad, -12, z0 - pad);
        district.max.set(x0 + bucket + pad, 920, z0 + bucket + pad);
        if (!view.intersectsBox(district)) continue;
        const x = x0 + bucket / 2, z = z0 + bucket / 2;
        const distance = Math.min(Math.hypot(x - eye.x, z - eye.z), Math.hypot(x - target.x, z - target.z));
        stride = distance < 1600 ? 1 : distance < 3200 ? 2 : distance < 5500 ? 5 : distance < 8500 ? 12 : 24;
        keepTall = distance < 4400 ? 48 : distance < 8500 ? 90 : 150;
      }
      for (const i of list) {
        if (i % stride !== 0 && boxes.height[i] < keepTall) continue;
        const x = boxX + boxes.x[i] * step, z = boxZ + boxes.z[i] * step;
        const near = (x - target.x) ** 2 + (z - target.z) ** 2;
        if ((aerial ? (x - eye.x) ** 2 + (z - eye.z) ** 2 : near) >= limit) continue;
        const column = Math.floor((x - cx) / size), line = Math.floor((z - cz) / size);
        if (near < inner ** 2 && column >= 0 && column < 5 && line >= 0 && line < 5 && cells >> (line * 5 + column) & 1) continue;
        found.push(i);
      }
    }
    if (found.length > room) grow(found.length);
    const { farBox, farSide } = box.attributes;
    found.forEach((i, at) => {
      const own = farBox.array, side = farSide.array;
      own[at * 4] = boxX + boxes.x[i] * step;
      own[at * 4 + 1] = boxZ + boxes.z[i] * step;
      own[at * 4 + 2] = boxes.turn[i] * Math.PI / 256;
      own[at * 4 + 3] = boxes.tall.get(i) ?? boxes.height[i] / 2;
      side[at * 3] = boxes.width[i] / 2;
      side[at * 3 + 1] = boxes.depth[i] / 2;
      side[at * 3 + 2] = boxes.tone[i];
    });
    for (const attribute of [farBox, farSide]) {
      attribute.clearUpdateRanges();
      if (found.length) attribute.addUpdateRange(0, found.length * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    box.instanceCount = found.length;
  }
  grow(4096);
  box.instanceCount = 0;
  return {
    geometry: box,
    /** 겨눈 곳이나 눈이 정한 거리를 넘게 움직였거나 조건이 바뀌었으면 상자를 다시 고른다. */
    follow(camera, target, { inner, outer, cells, corner, size, battle, flight, aerial }) {
      if (aerial) camera.getWorldDirection(bearing);
      const moved = aerial && (Math.hypot(camera.position.x - seenFrom.x, camera.position.z - seenFrom.y) > boxStep ||
        bearing.dot(seenAlong) < .9988);
      // A changing tile mask already takes effect in the shader. Keep a wider set of distant boxes
      // around the tank so the same boxes stay ready while tiles join or the tank crosses the edge.
      const shaderMask = battle || flight;
      const near = shaderMask ? -1 : inner, reach = battle ? Math.min(1850, touch ? Math.ceil((outer + boxStep) / 200) * 200 : 1850) : outer, mask = shaderMask ? 0 : cells;
      const shifted = !shaderMask && (pickedFor.x !== corner[0] || pickedFor.z !== corner[1]);
      if (moved || Math.hypot(target.x - placed.x, target.z - placed.y) > boxStep || shifted ||
          pickedFor.inner !== near || pickedFor.outer !== reach || (!flight && pickedFor.cells !== mask) ||
          pickedFor.size !== size || pickedFor.aerial !== aerial || pickedFor.flying !== flight) {
        Object.assign(pickedFor, { inner: near, outer: reach, cells: mask, x: corner[0], z: corner[1], size, aerial, flying: flight });
        pick(camera, target, near, reach, mask, corner[0], corner[1], size, aerial);
      }
    },
  };
}

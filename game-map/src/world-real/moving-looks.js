// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 길을 따라 움직이는 것(전동차, 유람선)의 세 모습. 하나마다 거리로 모습을 고르고, 화면 밖과 건물에 가린 것을 보내지 않는다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHOWN, spotSize } from '../mapped/moving-routes.js';
import { coveredByBuildings } from '../shared/building-cover.js';
import { edgeRows, hold, stageIn } from '../shared/draw-rules.js';
import { instanceDither } from './lod.js';
import { ofMainEye } from './stage-pick.js';

const color = new THREE.Color();
/** 상자와 다각형마다 색을 칠해 하나로 합친다. `parts` 는 [지오메트리, 색] 이다. */
export function painted(parts) {
  const made = parts.map(([geometry, tone]) => {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry, count = flat.attributes.position.count, colors = new Float32Array(count * 3);
    color.set(tone);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (flat !== geometry) geometry.dispose();
    return flat;
  });
  const merged = mergeGeometries(made);
  for (const geometry of made) geometry.dispose();
  return merged;
}
/** 가운데 밑을 (x, y, z)에 둔 상자. */
export const box = (long, tall, wide, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(long, tall, wide).translate(x, y + tall / 2, z);

/**
 * `capacity` 개까지의 움직이는 것. `geometries` 는 단계마다의 모습(마지막이 임포스터)이고 +x 가 앞이다. `name` 과 `picture` 는 모형과 임포스터 메시의 이름이다.
 * `size` 는 화소를 재는 길이(m), `radius` 는 하나를 감싸는 공의 반지름, `speed` 는 초속이다. `dither` 면 하나마다 `shown`(0~1)만큼 점묘로 나타난다.
 * 돌려주는 것의 `spot` 에 자리를 적고(mapped/moving-routes.js 의 spotSize) `place(번호, 카메라, 높이 화소)` 로 놓는다. 끝 밖이면 `far(번호, 카메라)` 가 참이고 행렬과 가림을 셈하지 않는다. `hide(번호)` 로 뺀다.
 */
export function movingLooks(group, { rule, geometries, capacity, name, picture, size, radius, speed, dither = false }) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (dither) instanceDither(material);
  const items = Array.from({ length: capacity }, () => ({ matrix: new THREE.Matrix4(), middle: new Float64Array(3), stage: undefined, hidden: false, on: false, cover: 0 }));
  const spot = new Float64Array(spotSize), room = new Float64Array(7), reachOf = new Float64Array(1), rows = edgeRows(rule, size), end = rule.edges.at(-1).m;
  room[6] = speed;
  /** 끝의 거리는 표의 m 값이라 단계를 고르기 전에 뺀다. 들고 나는 여유는 `stageOf` 와 같다. */
  function far(index, camera) {
    const item = items[index], eye = camera.position, dx = spot[0] - eye.x, dy = spot[1] + size / 2 - eye.y, dz = spot[2] - eye.z;
    const limit = end * (item.stage === undefined ? 1 : item.stage === rule.gone ? 1 - hold : 1 + hold);
    if (dx * dx + dy * dy + dz * dz < limit * limit) return false;
    item.stage = rule.gone;
    return true;
  }
  /** 가운데가 `middle` 이고 반지름이 `radius` 인 공이 시야에 걸치는가. `Vector3` 는 매 장 소수를 적을 때마다 객체가 생겨, 가운데를 수의 줄에 두고 `Frustum.intersectsSphere` 와 같은 식으로 잰다. */
  function inside(frustum, middle) {
    for (let i = 0; i < 6; i++) { const { normal, constant } = frustum.planes[i]; if (normal.x * middle[0] + normal.y * middle[1] + normal.z * middle[2] + constant < -radius) return false; }
    return true;
  }
  /** 한 그림에 드는 것만 이 모습의 줄에 적는다. */
  function chosen(mesh, stage, frustum) {
    const main = ofMainEye(frustum), cover = mesh.geometry.attributes.lodDither;
    mesh.count = 0;
    for (const item of items) {
      if (!item.on || item.stage !== stage || item.hidden && main || !inside(frustum, item.middle)) continue;
      mesh.setMatrixAt(mesh.count, item.matrix);
      if (cover) cover.array[mesh.count] = item.cover;
      mesh.count++;
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (cover) cover.needsUpdate = true;
    return mesh.count > 0;
  }
  const meshes = geometries.map((geometry, stage) => {
    if (dither) geometry.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.name = stage === rule.picture ? picture : name;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = true;
    mesh.boundingSphere = new THREE.Sphere();
    mesh.intersectsFrustum = frustum => chosen(mesh, stage, frustum);
    group.add(mesh);
    return mesh;
  });
  return {
    spot,
    far,
    hide(index) { items[index].on = false; },
    place(index, camera, height) {
      const item = items[index], shown = spot[SHOWN];
      item.on = shown > 0;
      if (!item.on || far(index, camera)) return;
      const x = spot[0], y = spot[1], z = spot[2], eye = camera.position, ex = x - eye.x, ey = y + size / 2 - eye.y, ez = z - eye.z;
      reachOf[0] = Math.sqrt(ex * ex + ey * ey + ez * ez);
      item.stage = stageIn(rows, item.stage, reachOf, camera, height);
      if (item.stage === rule.gone) return;
      item.cover = shown < 1 ? 1 + shown : 0;
      // 세로축으로만 돌린 행렬을 바로 적는다.
      const turn = Math.atan2(-spot[4], spot[3]), cos = Math.cos(turn), sin = Math.sin(turn), m = item.matrix.elements, middle = item.middle;
      m[0] = cos; m[2] = -sin; m[8] = sin; m[10] = cos; m[12] = x; m[13] = y; m[14] = z;
      middle[0] = x; middle[1] = y + size / 2; middle[2] = z;
      room[0] = x - radius; room[1] = y; room[2] = z - radius; room[3] = x + radius; room[4] = y + size; room[5] = z + radius;
      item.hidden = coveredByBuildings(camera, room);
    },
    dispose() {
      for (const mesh of meshes) { mesh.geometry.dispose(); mesh.dispose(); }
      material.dispose();
    },
  };
}

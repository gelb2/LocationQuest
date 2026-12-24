// 정본: [광고 트럭](../../../SKY-ADS-CANON.md#광고-트럭)
// 지도를 달리는 트럭(world-real/traffic.js) 가운데 일부에 LED 광고 상자를 얹는다. 차의 자리는 교통과 전투의 운전 계산이 정한 행렬을 그대로 읽는다.
// 상자와 화면은 묶음 하나씩이고, 로딩 때 만든 자리를 다시 쓴다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { truckName } from '../world-real/traffic.js';

/** 트럭 셋 가운데 하나, 카메라 둘레 `reach`m 안에서 `most`대까지. 상자는 짐칸(x −2.52~0.52, 바닥 1.1m) 위에 앉고 화면은 양옆 2.92×1.46m다. */
export const adTruck = Object.freeze({ every: 3, reach: 300, most: 24, panel: [2.92, 1.46], middle: [-1, 1.9], wide: 1.68 });

/** 상자 몸체: 화면 테두리를 겸하는 함체, 받침, 뒤의 발전기 문. 차 좌표(앞 +x)다. */
export function truckBox() {
  const [x, y] = adTruck.middle, hue = new THREE.Color(), parts = [['#23282d', 3.04, 1.58, 1.64, x, y, 0], ['#4b5157', 3.04, .06, 1.7, x, 1.1, 0], ['#5f666d', .03, 1.2, 1.2, x - 1.53, y, 0]].map(([color, w, h, d, ...at]) => {
    const geometry = new THREE.BoxGeometry(w, h, d).translate(...at), tone = new Float32Array(geometry.attributes.position.count * 3);
    hue.set(color);
    for (let i = 0; i < tone.length; i += 3) hue.toArray(tone, i);
    geometry.deleteAttribute('uv');
    return geometry.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
/** 양옆 화면 두 장. 크기 1의 상자에서 마주 보는 두 면이라 자리마다 늘여 쓴다. */
export function truckScreens() {
  const right = new THREE.PlaneGeometry(1, 1).translate(0, 0, .5), left = right.clone().rotateY(Math.PI), merged = mergeGeometries([right, left]);
  right.dispose(); left.dispose();
  return merged;
}

/** `material`: 광고 면 재질, `body`: 함체 재질, `layer`: 그림 번호, `lamp`: 빛 묶음. */
export function adTrucks({ scene, material, body, layer, fit, lamp }) {
  const { most, every, reach, panel: [w, h], middle: [mx, my], wide } = adTruck, group = new THREE.Group(), box = truckBox(), faces = truckScreens();
  const fill = (geometry, name, values) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(Float32Array.from({ length: most * 4 }, (_, i) => values[i % 4]), 4));
  fill(faces, 'aPanel', [layer, lamp, 1, 1]); fill(faces, 'aFit', fit);
  for (const geometry of [box, faces]) geometry.setAttribute('coverOwner', new THREE.InstancedBufferAttribute(new Uint16Array(most), 1));
  const make = (geometry, paint, name, cast) => {
    const mesh = new THREE.InstancedMesh(geometry, paint, most);
    mesh.name = name; mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.castShadow = cast; mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    return mesh;
  };
  const boxes = make(box, body, 'Ad truck boxes', true), screens = make(faces, material, 'Ad truck screens', false), fleets = [];
  group.name = 'Ad trucks';
  // 위에서 본 정지 그림에서도 차와 함께 움직인다.
  group.userData.moving = true;
  scene.add(group);
  return {
    group,
    get drawn() { return boxes.count; },
    /** 들어선 조각의 트럭 묶음을 다시 찾는다. 장면 → 지도 → 조각 → 움직이는 묶음 → 차 순서로 네 단만 본다. */
    look() {
      fleets.length = 0;
      for (const map of scene.children) for (const tile of map.children) for (const part of tile.children) {
        if (part.userData.moving) for (const mesh of part.children) if (mesh.name === truckName) fleets.push(mesh);
      }
    },
    /** 그리기 전: 가까운 광고 트럭의 자리를 옮겨 적는다. */
    update({ x, z }) {
      const to = boxes.instanceMatrix.array, face = screens.instanceMatrix.array;
      let count = 0;
      for (let f = 0; f < fleets.length && count < most; f++) {
        const mesh = fleets[f];
        if (!mesh.parent?.visible || !mesh.parent.parent?.visible) continue;
        // 화면에 들지 않은 트럭도 자리는 모두 적혀 있다(traffic.js). 묶음에는 화면에 드는 차만 있어 차례가 바뀐다.
        const from = mesh.userData.places ?? mesh.instanceMatrix.array, total = from.length / 16, { elements: e } = mesh.matrixWorld;
        for (let i = 0; i < total && count < most; i += every) {
          const at = i * 16, px = from[at + 12] + e[12], pz = from[at + 14] + e[14];
          // 부서졌거나 비켜 있는 차는 크기가 0이다.
          if (Math.abs(px - x) > reach || Math.abs(pz - z) > reach || from[at] ** 2 + from[at + 2] ** 2 < .1) continue;
          const b = count++ * 16;
          for (let k = 0; k < 16; k++) to[b + k] = from[at + k];
          to[b + 12] = px; to[b + 13] = from[at + 13] + e[13]; to[b + 14] = pz;
          for (let k = 0; k < 3; k++) {
            face[b + k] = to[b + k] * w; face[b + 4 + k] = to[b + 4 + k] * h; face[b + 8 + k] = to[b + 8 + k] * wide;
            face[b + 12 + k] = to[b + 12 + k] + to[b + k] * mx + to[b + 4 + k] * my;
          }
          face[b + 3] = face[b + 7] = face[b + 11] = 0; face[b + 15] = 1;
        }
      }
      if (!count && !boxes.count) return;
      for (const mesh of [boxes, screens]) { mesh.count = count; mesh.visible = count > 0; mesh.instanceMatrix.needsUpdate = true; }
    },
    dispose() { scene.remove(group); for (const mesh of [boxes, screens]) mesh.dispose(); box.dispose(); faces.dispose(); },
  };
}

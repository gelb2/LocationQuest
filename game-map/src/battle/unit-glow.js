// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 모든 거리의 항법등과 그림판으로 바뀐 기체의 분사 불꽃, 포구 불꽃. 깜박이고 흔들리므로 그림에 찍지 않고, 기체마다 따로 그리던 것을 한 번에 모아 그린다.
import * as T from 'three';
import { unitLayer } from '../shared/unit-layers.js';
import { sightOf } from '../render/unit-draw-sight.js';

/** 불꽃의 끝이 제 자리에서 떨어진 한도(m). */
const beyond = 5;

/** `name` 은 'Impostor enemy …' 꼴의 이름, `most` 는 한 장에 그리는 한도다. 첫 물체의 재질과 형상을 모두가 함께 쓰고, 크기가 다르면 크기로 맞춘다. */
export function unitGlow({ name, most, sample, lifetime }) {
  const { geometry, material } = sample, mesh = new T.InstancedMesh(geometry, material, most), { array } = mesh.instanceMatrix, box = new T.Box3(), { min, max } = box, sight = sightOf(), spot = new Float64Array(4);
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  const { center, radius } = geometry.boundingSphere;
  let count = 0;
  mesh.name = name; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = sample.renderOrder;
  mesh.layers.set(unitLayer);
  mesh.boundingSphere = new T.Sphere();
  lifetime.defer(() => { mesh.removeFromParent(); mesh.dispose(); });
  return {
    mesh,
    begin(camera) { count = 0; box.makeEmpty(); sight.take(camera); },
    /** 화면에 드는 불빛만 놓는다. `grown` 은 첫 물체의 형상에 견준 굵기, `tall` 은 길이다. 자리는 `eye` 를 0 으로 적어 먼 지도에서도 떨리지 않는다. */
    put({ matrixWorld: { elements: m } }, grown, eye, tall = 1) {
      if (count === most) return;
      let long = 0;
      for (let i = 0; i < 12; i += 4) long = Math.max(long, Math.hypot(m[i], m[i + 1], m[i + 2]));
      for (let i = 0; i < 3; i++) spot[i] = (m[i] * center.x + m[8 + i] * center.z) * grown + m[4 + i] * center.y * tall + m[12 + i];
      spot[3] = radius * long * Math.max(1, grown, tall);
      if (!sight.holds(spot, 0)) return;
      const at = count++ * 16;
      for (let i = 0; i < 16; i++) array[at + i] = m[i];
      // 원뿔의 축은 y 다. 굵기는 x 와 z 에만 곱한다.
      for (let i = 0; i < 3; i++) { array[at + i] *= grown; array[at + 4 + i] *= tall; array[at + 8 + i] *= grown; }
      array[at + 12] -= eye.x; array[at + 13] -= eye.y; array[at + 14] -= eye.z;
      min.x = Math.min(min.x, m[12]); min.y = Math.min(min.y, m[13]); min.z = Math.min(min.z, m[14]);
      max.x = Math.max(max.x, m[12]); max.y = Math.max(max.y, m[13]); max.z = Math.max(max.z, m[14]);
    },
    /** 경계는 이번 장에 놓은 불빛을 모두 감싸는 공이다. */
    end(eye) {
      mesh.count = count;
      mesh.visible = count > 0;
      if (!count) return;
      mesh.matrixWorld.copy(mesh.matrix.makeTranslation(eye.x, eye.y, eye.z));
      box.getBoundingSphere(mesh.boundingSphere).center.sub(eye); mesh.boundingSphere.radius += beyond;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

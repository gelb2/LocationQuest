// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 그림판으로 바뀐 기체의 항법등과 분사 불꽃. 깜박이고 흔들리므로 그림에 찍지 않고, 기체마다 따로 그리던 것을 한 번에 모아 그린다.
import * as T from 'three';
import { unitLayer } from '../shared/unit-layers.js';

/** 불꽃이 기체를 감싸는 공 밖으로 나가는 한도(m). */
const beyond = 5;

/** `name` 은 'Impostor enemy …' 꼴의 이름, `most` 는 한 장에 그리는 한도다. 첫 물체의 재질과 형상을 모두가 함께 쓰고, 크기가 다르면 크기로 맞춘다. */
export function unitGlow({ name, most, sample, lifetime }) {
  const { geometry, material } = sample, mesh = new T.InstancedMesh(geometry, material, most), { array } = mesh.instanceMatrix;
  let count = 0;
  mesh.name = name; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = sample.renderOrder;
  mesh.layers.set(unitLayer);
  mesh.boundingSphere = new T.Sphere();
  lifetime.defer(() => { mesh.removeFromParent(); mesh.dispose(); });
  return {
    mesh,
    begin() { count = 0; },
    /** `grown` 은 첫 물체의 형상에 견준 굵기다. 자리는 `eye` 를 0 으로 적어 먼 지도에서도 떨리지 않는다. */
    put({ matrixWorld: { elements: m } }, grown, eye) {
      if (count === most) return;
      const at = count++ * 16;
      for (let i = 0; i < 16; i++) array[at + i] = m[i];
      // 원뿔의 축은 y 다. 굵기는 x 와 z 에만 곱한다.
      for (let i = 0; i < 3; i++) { array[at + i] *= grown; array[at + 8 + i] *= grown; }
      array[at + 12] -= eye.x; array[at + 13] -= eye.y; array[at + 14] -= eye.z;
    },
    /** `bound` 는 이번 장에 놓은 그림판을 모두 감싸는 공이다. */
    end(eye, bound) {
      mesh.count = count;
      mesh.visible = count > 0;
      if (!count) return;
      mesh.matrixWorld.copy(mesh.matrix.makeTranslation(eye.x, eye.y, eye.z));
      mesh.boundingSphere.copy(bound); mesh.boundingSphere.radius += beyond;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

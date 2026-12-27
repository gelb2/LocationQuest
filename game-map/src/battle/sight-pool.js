// 정본: [표적과 건카메라](../../../design/BATTLE-CANON.md#표적과-건카메라)
import * as T from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';

// 조준 화면은 한 번에 표적 하나와 관련된 탄·불꽃만 그린다. 원래 부모와 GPU 속성은 건드리지 않는다.
export function sightPool(parent, template, singles = 1024, groups = 128) {
  function prepare(many) {
    const mesh = many ? new T.InstancedMesh(template.geometry, template.material, 0)
      : new T.Mesh(template.geometry, template.material);
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.visible = false;
    if (many) mesh.boundingSphere = new T.Sphere();
    mesh.updateMatrixWorld = idle;
    parent.add(mesh);
    return mesh;
  }
  function idle() {}
  const single = new ReusePool(singles, () => prepare(false));
  const group = new ReusePool(groups, () => prepare(true));
  function reset(pool) {
    while (pool.first !== -1) {
      const mesh = pool.items[pool.first];
      mesh.visible = false;
      pool.release(mesh);
    }
  }
  return {
    select(object, detail) {
      const picture = (object.isInstancedMesh ? group : single).dequeue();
      picture.geometry = detail?.levels[0] ?? object.geometry;
      picture.material = detail && object.material === detail.incoming ? detail.material : object.material;
      picture.renderOrder = object.renderOrder;
      picture.matrixWorld.copy(object.matrixWorld);
      if (object.isInstancedMesh) {
        picture.count = object.count;
        picture.instanceMatrix = object.instanceMatrix;
        picture.instanceColor = object.instanceColor;
        // 화면 밖을 거르는 공도 원래 물체의 것을 옮긴다. 아직 재지 않았거나 다른 단계의 도형을 그리면 여기서 잰다.
        if (object.boundingSphere && picture.geometry === object.geometry) picture.boundingSphere.copy(object.boundingSphere);
        else picture.computeBoundingSphere();
      } else picture.boundingSphere = picture.geometry === object.geometry ? object.boundingSphere : undefined;
      picture.visible = true;
      return picture;
    },
    hide() { reset(single); reset(group); },
    counts() { return { single: single.counts(), group: group.counts() }; },
  };
}

// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 한 번에 그릴 기체의 줄 번호 목록과 그것을 그리는 메시. 메시의 경계는 이번 장에 목록에 든 기체를 모두 담는 공이다.
import * as T from 'three';
import { unitLayer } from '../shared/unit-layers.js';

const nothing = () => {};

/** `group` 은 묶음 전체의 무리, `anchor` 는 표의 자리를 재는 기준점(unit-draw-pose.js), `own` 은 전투를 닫을 때 놓을 것을 받아 적는다. */
export function unitLists(group, anchor, own, pieceView) {
  const { matrixWorld: ground } = group;
  function stand(mesh, name, layer) {
    mesh.name = name; mesh.matrixWorld = ground; mesh.updateMatrixWorld = nothing;
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = mesh.visible = false;
    // 그림자 층의 메시는 전투를 열 때 장면을 본 화면 층에 올리는 일(scene.js 의 layer)이 건너뛴다.
    mesh.layers.set(layer); mesh.userData.shadowOnly = layer !== unitLayer;
    group.add(mesh);
    return mesh;
  }
  return {
    stand,
    /** 같은 목록을 그리는 메시가 `place`(줄 번호와 단계 전환의 방향)와 경계를 나눠 쓴다. */
    make: capacity => ({ place: new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage), count: 0, meshes: [], box: new T.Box3(), ball: new T.Sphere() }),
    put(list, geometry, start, count, paint, name, receive, layer = unitLayer, layout) {
      const shape = new T.InstancedBufferGeometry();
      for (const [key, attribute] of Object.entries(geometry.attributes)) shape.setAttribute(key, attribute);
      shape.setIndex(geometry.index); shape.setAttribute('place', list.place); shape.setDrawRange(start, count);
      shape.instanceCount = 1; shape.boundingSphere = list.ball;
      const mesh = stand(new T.Mesh(own(shape), paint), name, layer);
      mesh.receiveShadow = receive;
      list.meshes.push(mesh);
      if (layout) {
        let packed;
        if (layout.source) {
          packed = own(new T.InstancedBufferGeometry());
          for (const [key, attribute] of Object.entries(shape.attributes)) packed.setAttribute(key, attribute);
          packed.setIndex(pieceView.index);
          packed.boundingSphere = list.ball;
          packed.setDrawRange(0, 0);
        }
        list.pieces = { layout, original: shape, packed };
      }
    },
    empty(list) { list.count = 0; list.box.makeEmpty(); },
    /** `bounds` 는 이 기체의 상자(unit-draw-sight.js), `way` 는 단계를 바꾸는 동안 들어오는 쪽(1)인지 나가는 쪽(-1)인지다. */
    enter(list, row, way, bounds) {
      const { place, box: { min, max } } = list, { array } = place, at = list.count++ * 2;
      min.x = Math.min(min.x, bounds[0]); min.y = Math.min(min.y, bounds[1]); min.z = Math.min(min.z, bounds[2]);
      max.x = Math.max(max.x, bounds[3]); max.y = Math.max(max.y, bounds[4]); max.z = Math.max(max.z, bounds[5]);
      if (array[at] === row && array[at + 1] === way) return;
      array[at] = row; array[at + 1] = way;
      place.needsUpdate = true;
    },
    /** 목록을 닫고 메시에 넘긴다. */
    settle(list) {
      const { meshes, count, box, ball } = list;
      if (list.pieces) pieceView.choose(list);
      for (let i = 0; i < meshes.length; i++) {
        const mesh = meshes[i];
        mesh.visible = count > 0 && (!list.pieces || mesh.geometry.drawRange.count > 0);
        mesh.geometry.instanceCount = count;
      }
      if (count) { box.getBoundingSphere(ball); ball.center.sub(anchor); }
    },
  };
}

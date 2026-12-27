// 정본: [묶어 그리는 적](../../../design/BATTLE-CANON.md#묶어-그리는-적)
// 체력 막대의 바탕과 눈금. 모든 기종이 한 메시를 함께 쓴다.
import * as T from 'three';
import { MeshBasicMaterial } from './three.js';

/** `own` 은 전투를 닫을 때 놓을 것을 받아 적는다. */
export function healthBars(most, anchor, own) {
  const mesh = new T.InstancedMesh(own(new T.PlaneGeometry(1, 1)), own(new MeshBasicMaterial({ side: T.DoubleSide })), most);
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  for (const each of [mesh.instanceMatrix, mesh.instanceColor]) {
    each.setUsage(T.DynamicDrawUsage);
    // three.js 는 올린 뒤 구간 목록을 비운다. 다시 채우면 장마다 배열이 생기므로 한 구간을 계속 쓴다.
    each.addUpdateRange(0, 0);
    each.clearUpdateRanges = () => {};
  }
  mesh.count = 0;
  own(mesh);
  function send(attribute) { attribute.updateRanges[0].count = mesh.count * attribute.itemSize; attribute.needsUpdate = true; }
  return {
    mesh,
    put({ matrixWorld, geometry, material, visible }) {
      if (!visible) return;
      const m = matrixWorld.elements, { array } = mesh.instanceMatrix, at = mesh.count * 16, { width, height } = geometry.parameters, { r, g, b } = material.color, hue = mesh.instanceColor.array, to = mesh.count * 3;
      for (let i = 0; i < 4; i++) { array[at + i] = m[i] * width; array[at + 4 + i] = m[4 + i] * height; array[at + 8 + i] = m[8 + i]; }
      array[at + 12] = m[12] - anchor.x; array[at + 13] = m[13] - anchor.y; array[at + 14] = m[14] - anchor.z; array[at + 15] = 1;
      hue[to] = r; hue[to + 1] = g; hue[to + 2] = b;
      mesh.count++;
    },
    end() {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) { send(mesh.instanceMatrix); send(mesh.instanceColor); }
    },
  };
}

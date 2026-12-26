// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { mapBuffers } from '../mapped/buffer-pool.js';

/** 다 조립한 유닛의 원본 정점 배열을 버퍼 풀에 돌려준다. 합친 도형은 제 배열을 따로 가진다.
 * 궤도판처럼 합치지 않고 원본을 그대로 쓰는 것(`root` 아래에 남은 배열)은 두고 간다. */
export function returnSources(tiers, root) {
  const used = new Set();
  root.traverse(({ geometry }) => {
    if (geometry) for (const attribute of [...Object.values(geometry.attributes), geometry.index]) if (attribute?.array) used.add(attribute.array.buffer);
  });
  function give({ attributes, index }) {
    for (const array of [...attributes.map(([, array]) => array), index]) if (array && !used.has(array.buffer)) mapBuffers.give(array.buffer);
  }
  for (const { meshes, shape } of tiers) {
    for (const { geometry } of meshes) give(geometry);
    shape.bands?.forEach(give);
    if (shape.track) give(shape.track.shoe);
  }
}

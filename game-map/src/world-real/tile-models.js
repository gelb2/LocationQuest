// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { rowGeometry } from './factory/baked.js';
import { mapBuffers } from '../mapped/buffer-pool.js';

const arrays = row => [row.parts, row.wall].filter(Boolean).flatMap(({ attributes, index }) => [...attributes.map(([, array]) => array), index]);
const give = row => { for (const { buffer } of arrays(row)) mapBuffers.give(buffer); };

// settings.meshes(id)가 해당 조각에만 준 묶음이다. 작업 스레드가 풀어 배열째 넘긴다. 풀면 135MB에 이르는 조각도 있어, 쓸 모형을 다 꺼내면 close로 나머지를 바로 돌려준다.
// 꺼낸 모형의 배열은 파괴할 때 자를 원본이므로 조각을 닫을 때 돌아온다.
export function openTileModels(tile, rows) {
  if (!rows) return;
  if (tile.controller.signal.aborted) {
    rows.forEach(give);
    return;
  }
  const waiting = new Map(rows.map(row => [row.key, row])), buffers = [];
  function close() {
    for (const row of waiting.values()) give(row);
    waiting.clear();
  }
  tile.lifetime.push(() => {
    close();
    for (const buffer of buffers) mapBuffers.give(buffer);
    buffers.length = 0;
  });
  /** 지문이 같은 모형을 꺼내는 함수. 배열을 그대로 넘기므로 한 번만 꺼낸다. */
  const lookup = (key, sign) => {
    const row = waiting.get(key);
    if (row?.sign !== sign) return;
    return () => {
      if (!waiting.delete(key)) return;
      // GPU에 올린 뒤 놓은 배열은 그때 이미 풀로 돌아간다.
      for (const { buffer } of arrays(row)) buffers.push(buffer);
      return { parts: rowGeometry(row.parts), wall: rowGeometry(row.wall), triangles: row.triangles, trees: row.trees };
    };
  };
  return Object.assign(lookup, { close });
}

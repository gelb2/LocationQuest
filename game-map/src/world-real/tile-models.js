// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { openModels } from './factory/baked.js';
import { mapBuffers } from '../mapped/buffer-pool.js';

// settings.meshes(id)가 해당 조각에만 준 묶음이다. 풀면 135MB에 이르는 조각도 있어, 쓸 모형을 다 꺼내면 close로 바로 돌려준다.
// 꺼낸 모형의 배열은 파괴할 때 자를 원본이므로 조각을 닫을 때 돌아온다.
export function openTileModels(tile, bytes) {
  if (!bytes) return;
  const source = bytes.buffer;
  if (tile.controller.signal.aborted) {
    mapBuffers.give(source);
    return;
  }
  const buffers = [];
  let find = openModels(bytes);
  function close() {
    find = undefined;
    mapBuffers.give(source);
  }
  tile.lifetime.push(() => {
    close();
    for (const buffer of buffers) mapBuffers.give(buffer);
    buffers.length = 0;
  });
  const lookup = (key, sign) => {
    const open = find?.(key, sign);
    if (!open) return;
    return () => {
      if (!find) return;
      const model = open();
      // openModels는 속성마다 독립 배열을 만든다. GPU에 올린 뒤 놓은 배열은 그때 이미 풀로 돌아간다.
      for (const shape of [model.parts, model.wall]) {
        if (shape) for (const attribute of [...Object.values(shape.attributes), shape.index]) if (attribute?.array) buffers.push(attribute.array.buffer);
      }
      return model;
    };
  };
  return Object.assign(lookup, { close });
}

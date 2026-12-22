// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { openModels } from './factory/baked.js';

// settings.meshes(id)가 해당 조각에만 준 묶음이다. 모형 하나를 다시 풀어도
// 다른 모형과 원본은 그대로여야 하므로, 반납 시점은 조각을 닫을 때다.
export function openTileModels(tile, bytes) {
  if (!bytes) return;
  const source = bytes.buffer;
  if (tile.controller.signal.aborted) {
    source.transfer?.(0);
    return;
  }
  const buffers = typeof WeakRef === 'function' && source.transfer ? [] : null;
  let find;
  tile.lifetime.push(() => {
    find = undefined;
    if (source.byteLength) source.transfer?.(0);
    if (!buffers) return;
    for (const ref of buffers) {
      const buffer = ref.deref();
      if (buffer?.byteLength) buffer.transfer(0);
    }
    buffers.length = 0;
  });
  find = openModels(bytes);
  return (key, sign) => {
    const open = find?.(key, sign);
    if (!open) return;
    return () => {
      if (!find) return;
      const model = open();
      // openModels는 속성마다 독립 배열을 만든다. GPU 업로드로 먼저
      // 놓은 배열을 붙잡거나, 다른 건물과 공유하는 재질을 여기서 닫지 않는다.
      if (buffers) for (const shape of [model.parts, model.wall]) {
        if (!shape) continue;
        for (const attribute of [...Object.values(shape.attributes), shape.index]) {
          const buffer = attribute?.array?.buffer;
          if (buffer?.byteLength >= 16384) buffers.push(new WeakRef(buffer));
        }
      }
      return model;
    };
  };
}

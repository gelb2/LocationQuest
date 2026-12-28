// 정본: [호위전차](../../../design/BATTLE-CANON.md#호위전차)
// 호위전차, 부포, 강하 컨테이너의 합친 도형에 단계마다 미리 골라 구워 둔 삼각형을 입힌다. 굽는 도구는 game-mode/tools/unit-factory/slim/escort.mjs 다.
import * as T from 'three';
import { facesOf, normalsOf, stretched, unpack } from '../../../game-mode/src/enemies/factory/slim-list.js';
import made from './escort-slim.json' with { type: 'json' };

/** 덩이의 이름(body, 부포의 무기 id, pod, door)마다 세 단계의 구운 목록. */
export { made };

/** 자리와 방향, 무늬가 같은 꼭짓점을 하나로 모은다. `spots` 는 꼭짓점마다 구운 정점의 번호다. */
function welded(attributes, spots) {
  const known = new Map(), kept = [], { normal: { array: n }, uv: { array: uv } } = attributes, order = Array.from(spots, (spot, i) => {
    const key = [spot, ...[0, 1, 2].map(k => Math.round(n[i * 3 + k] * 500)), ...[0, 1].map(k => Math.round(uv[i * 2 + k] * 5000))].join();
    if (!known.has(key)) { known.set(key, kept.length); kept.push(i); }
    return known.get(key);
  });
  const shape = new T.BufferGeometry();
  for (const [name, { array, itemSize }] of Object.entries(attributes)) {
    const own = new array.constructor(kept.length * itemSize);
    kept.forEach((i, at) => { for (let k = 0; k < itemSize; k++) own[at * itemSize + k] = array[i * itemSize + k]; });
    shape.setAttribute(name, new T.BufferAttribute(own, itemSize));
  }
  shape.setIndex(new T.BufferAttribute(new (kept.length > 65535 ? Uint32Array : Uint16Array)(order), 1));
  return shape;
}

/** 함께 구운 도형들에 목록 하나를 입힌다. 구울 때와 삼각형의 수가 다르면 지은 그대로 준다. */
export function slimmed(geometries, text) {
  if (!text) return geometries;
  const pieces = geometries.map(each => ({ geo: each.index ? each.toNonIndexed() : each })), starts = [0], baked = unpack(text), { spots, tris } = baked;
  for (const { geo } of pieces) starts.push(starts.at(-1) + geo.attributes.position.count / 3);
  if (baked.base !== starts.at(-1)) return geometries;
  const normals = normalsOf(baked, facesOf(pieces, starts, baked));
  let i = 0;
  return pieces.map(({ geo }, k) => {
    const head = i / 4, from = [], corners = [];
    for (; i < tris.length && tris[i] < starts[k + 1]; i += 4) { from.push(tris[i] - starts[k]); corners.push(tris[i + 1], tris[i + 2], tris[i + 3]); }
    const position = new Float32Array(corners.length * 3);
    corners.forEach((spot, at) => position.set(spots.subarray(spot * 3, spot * 3 + 3), at * 3));
    // 재질 표의 줄과 바퀴 축은 한 삼각형 안에서 같다.
    const same = Object.entries(geo.attributes).filter(([name]) => !['position', 'normal', 'uv'].includes(name)).map(([name, { array, itemSize }]) => {
      const own = new array.constructor(corners.length * itemSize);
      from.forEach((t, at) => { for (let c = 0; c < 3; c++) for (let j = 0; j < itemSize; j++) own[(at * 3 + c) * itemSize + j] = array[t * 3 * itemSize + j]; });
      return [name, { array: own, itemSize }];
    });
    return welded({ position: { array: position, itemSize: 3 }, normal: { array: normals.subarray(head * 9, head * 9 + position.length), itemSize: 3 }, uv: { array: stretched(geo, from, position), itemSize: 2 }, ...Object.fromEntries(same) }, corners);
  });
}

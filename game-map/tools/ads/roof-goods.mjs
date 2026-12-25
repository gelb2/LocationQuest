// 옥상 물건(계단실·승강기탑·물탱크·실외기·흡출기·난간)과 광고 구조물이 겹치는지 본다.
// 자리 도구(ground-sites.mjs)와 붙음 시험(src/ads-fit.test.js)이 같이 쓴다. 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
import { boardPieces } from '../../src/ads/ground-parts.js';
import { poseOf } from '../../src/ads/sites.js';
import { partsHash } from '../../src/mapped/building-settings.js';
import { rooftopLists } from '../../src/world-real/building-details.js';
import { propModels } from '../../src/world-real/roof-props.js';

/** 맞닿은 것을 겹친 것으로 세지 않게 상자를 안쪽으로 줄이는 길이와, 삼각형을 훑는 간격(m). */
const gap = .03, step = .2;
let sizes;
const sizeOf = kind => (sizes ??= Object.fromEntries(Object.entries(propModels).map(([name, make]) => {
  const shape = make();
  shape.computeBoundingBox();
  const { min, max } = shape.boundingBox;
  shape.dispose();
  return [name, { x: Math.max(-min.x, max.x), z: Math.max(-min.z, max.z), top: max.y }];
})))[kind];

/** 자리를 고를 때 물건에서 더 띄우는 길이(m). 자리 파일은 좌표를 1cm로 반올림한다. */
export const goodsSpare = .1;

/** 한 채의 옥상 물건마다 방향 있는 상자 하나. 지도가 물건을 놓는 함수를 그대로 부른다. `spare`만큼 상자를 키운다. */
export function goodsOf(item, spare = 0) {
  const edge = spare - gap;
  const lists = rooftopLists(item) ?? {}, boxes = [];
  for (const kind in lists) for (let i = 0; i < lists[kind].length; i += 7) {
    const [x, y, z, angle, sx, sy] = lists[kind].subarray(i, i + 6), size = sizeOf(kind), wide = size.x * sx;
    boxes.push({ id: item.id, kind, x, y, z, cos: Math.cos(angle), sin: Math.sin(angle), wide: wide + edge, deep: size.z + edge, low: y - edge, high: y + size.top * sy + edge, reach: Math.hypot(wide, size.z) });
  }
  return boxes;
}

/** `item`과 맞붙거나 겹쳐 선 이웃의 옥상 물건. 모형이 대신 서는 건물에는 지도가 물건을 놓지 않는다. */
export function goodsAround(item, buildings, { absent, owned }, spare = 0) {
  const span = other => Math.max(...other.ring.map(([x, z]) => Math.hypot(x - other.point[0], z - other.point[1]))), reach = span(item) + 8;
  return buildings.filter(other => other.ring?.length && Math.hypot(other.point[0] - item.point[0], other.point[1] - item.point[1]) < reach + span(other)
    && !absent.has(other.id) && !owned.has(other.id) && !partsHash(other.settings)).flatMap(other => goodsOf(other, spare));
}

/** 광고 `site`의 판·뼈대·다리·줄이 처음 뚫는 옥상 물건. 없으면 undefined. */
export function goodsHit(site, boxes) {
  const reach = Math.hypot(...site.size) + 6, close = boxes.filter(box => Math.hypot(box.x - site.at[0], box.z - site.at[2]) < reach + box.reach);
  if (!close.length) return undefined;
  const m = poseOf(site), pieces = boardPieces(site.kind, site.size);
  try {
    for (const { geometry } of pieces) {
      const p = geometry.attributes.position, index = geometry.index, count = index ? index.count : p.count;
      const at = i => { const k = index ? index.getX(i) : i; return [0, 1, 2].map(j => m[j] * p.getX(k) + m[4 + j] * p.getY(k) + m[8 + j] * p.getZ(k) + m[12 + j]); };
      for (let i = 0; i < count; i += 3) {
        const [a, b, c] = [at(i), at(i + 1), at(i + 2)], apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        const steps = Math.max(1, Math.ceil(Math.max(apart(a, b), apart(b, c), apart(a, c)) / step));
        for (let u = 0; u <= steps; u++) for (let v = 0; u + v <= steps; v++) {
          const [x, y, z] = [0, 1, 2].map(j => a[j] + (b[j] - a[j]) * u / steps + (c[j] - a[j]) * v / steps);
          for (const box of close) {
            if (y < box.low || y > box.high) continue;
            const dx = x - box.x, dz = z - box.z;
            if (Math.abs(dx * box.sin - dz * box.cos) < box.wide && Math.abs(dx * box.cos + dz * box.sin) < box.deep) return box;
          }
        }
      }
    }
  } finally { for (const { geometry } of pieces) geometry.dispose(); }
}

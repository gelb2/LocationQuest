// 정본: [맞닿은 물 면](../../../design/TERRAIN-DATA-CANON.md#맞닿은-물-면)
// 높이가 다른 두 물이 맞닿는 변. 물가 선은 두 물이 함께 쓰는 변을 지우므로, 여기서 찾아 높은 물의 끝을 아래로 막는다.
import { hanRiver, isWide, waterLevel, wideLevels } from './water-level.js';

/** 이보다 낮은 단은 두 물이 이어져 보인다(m). */
const least = .1;

const found = new WeakMap();

/** 물 면마다 그 수면의 높이를 주는 함수. `river(x, z)` 와 `han(x)` 는 조각이 강과 한강을 그리는 높이다. */
export function levelsOf(data, river, han) {
  const still = waterLevel(data, river, han), levels = wideLevels(data);
  return item => item.mouth ? levels(item) : item.sourceId === hanRiver && han ? han
    : item.role !== 'stream' ? item.level !== undefined ? () => item.level : river
      : isWide(item) ? levels(item) : still;
}

/** 두 물이 함께 쓰는 변 가운데 한쪽이 높은 것: `item` 은 높은 물, `a → b` 는 그 물의 외곽 차례, `high` 와 `low` 는 두 끝의 두 수면이다. 물 면 하나에 한 걸음. */
export function* waterFallSteps(data, river = () => data.elevation.waterY, han) {
  if (found.has(data)) return found.get(data);
  const { water } = data.surface, falls = [];
  if (water.length > 1) {
    // 변을 시작하는 점의 x 로 묶는다. 글자 열쇠를 만들지 않는다.
    const starts = new Map();
    for (const item of water) {
      for (const ring of [item.ring, ...item.holes]) for (let i = 1; i < ring.length; i++) {
        const edge = { item, a: ring[i - 1], b: ring[i] }, row = starts.get(edge.a[0]);
        if (row) row.push(edge); else starts.set(edge.a[0], [edge]);
      }
      yield;
    }
    const levelOf = levelsOf(data, river, han);
    for (const row of starts.values()) for (const { item, a, b } of row) {
      const other = starts.get(b[0])?.find(edge => edge.item !== item && edge.a[1] === b[1] && edge.b[0] === a[0] && edge.b[1] === a[1]);
      if (!other) continue;
      const high = [a, b].map(([x, z]) => levelOf(item)(x, z)), low = [a, b].map(([x, z]) => levelOf(other.item)(x, z));
      if (Math.max(high[0] - low[0], high[1] - low[1]) > least) falls.push({ item, a, b, high, low });
    }
  }
  found.set(data, falls);
  return falls;
}

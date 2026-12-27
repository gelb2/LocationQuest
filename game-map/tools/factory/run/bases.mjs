// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 지도는 다리로 오르는 길의 둑처럼 땅 격자보다 솟은 곳을 만든다. 그 위의 건물은 저장된 바닥이 낮아 땅에 묻히므로, 그려지는 땅에서 바닥을 다시 읽는다.
import { tileGrounds } from '../../../src/world-real/tile-grounds.js';

/** 바닥이 둘레의 땅에서 1m 넘게 벗어난 건물의 새 바닥 [{ id, tile, record: { baseY } }]. 비탈에 걸친 건물은 그대로 둔다. */
export function movedBases(tile, data, { terrainAt } = tileGrounds(data)) {
  return data.structures.buildings.flatMap(item => {
    const land = item.ring.map(([x, z]) => terrainAt(x, z)), low = Math.min(...land), high = Math.max(...land), to = item.baseY < low - 1 ? low : item.baseY > high + 1 ? high : undefined;
    return to === undefined ? [] : [{ id: item.id, tile, record: { baseY: Math.round(to * 100) / 100 } }];
  });
}

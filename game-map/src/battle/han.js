// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 한강을 건너는 다리는 부서지지 않는다(사용자 지시). 어느 다리가 한강에 걸쳤는지는 하천 기록의 한강 면으로 가리고, tools/battle-starts.mjs 가 han.json 에 적는다.
import { areaIndex } from '../mapped/area-index.js';
import { sections } from '../mapped/viaducts.js';
import { hanRiver as river } from '../mapped/water-level.js';

/** 하천 기록(streams)에서 한강 본류의 면. 조각 84개에 걸친 한 면이고 지류는 다른 번호다. */
export { river };

/** 이 조각에서 한강 물 위를 지나는 다리·고가의 번호. */
export function hanDecks(data) {
  const water = data.surface.water.filter(item => item.sourceId === river);
  if (!water.length) return [];
  const wet = areaIndex(water), over = points => points.some(([x, z]) => wet(x, z)), between = ([ax, az], [bx, bz]) => [0, .25, .5, .75, 1].map(t => [ax + (bx - ax) * t, az + (bz - az) * t]);
  const strips = (data.viaducts?.strips ?? []).filter(strip => { const rows = sections(strip).map(({ l, r }) => [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]); return rows.slice(1).some((b, i) => over(between(rows[i], b))); });
  const decks = data.mobility.bridges.filter(({ ring, point }) => ring?.length > 3 && over([point ?? ring[0], ...ring.slice(1).flatMap((b, i) => between(ring[i], b))]));
  return [...strips, ...decks].map(item => ({ id: keyOf(item), name: item.name }));
}
/** 다리의 번호. 원본 번호가 없는 면은 조각 자료의 번호를 쓴다. */
export const keyOf = item => String(item.sourceId ?? item.id);
/** 둔치 위를 지나는 접속교처럼 물에 닿지 않아도 이름이 한강 다리와 같은 것. */
export const sameBridge = (data, names) => [...data.viaducts?.strips ?? [], ...data.mobility.bridges].filter(({ name }) => name && names.has(name)).map(keyOf);

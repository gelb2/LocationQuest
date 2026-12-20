// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 서울 건물 자료에는 길 위를 지나는 전철역과 땅속 상가가 길을 막는 낮은 건물로 들어 있다(강남역지하쇼핑센터, 건대입구역). 전투에서는 세우지 않아 탱크와 적이 그 길로 다닌다.
import { boxIndex, boxOf } from '../mapped/area-index.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { roadIsFootpath } from '../mapped/road-roles.js';

const covered = 30, tallest = 12, widest = 9;
/** 폭 9m 이상 차도의 가운데를 30m 넘게 덮은 12m 이하 건물의 번호. */
export function overRoad({ structures: { buildings }, mobility: { roads } }) {
  const near = boxIndex(buildings.filter(item => item.heightM <= tallest).map(item => [...boxOf(item), item])), under = new Map();
  for (const road of roads) if (road.widthM >= widest && !roadIsFootpath(road)) for (const line of road.centerlines ?? []) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, length = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(length / 2));
    for (let k = 0; k < n; k++) { const at = [ax + dx * k / n, az + dz * k / n]; for (const [, , , , item] of near(...at)) if (containsPoint(item, at)) under.set(item.id, (under.get(item.id) ?? 0) + length / n); }
  }
  return [...under].filter(([, metres]) => metres > covered).map(([id]) => id);
}

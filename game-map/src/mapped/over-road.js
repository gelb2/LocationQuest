// 정본: [서울](../../../design/BATTLE-CANON.md#서울의-전투-지형)
// 서울 건물 자료에는 길 위에 뜬 역과 요금소 지붕, 땅속 상가가 길을 막는 낮은 건물로 들어 있다(왕십리역, 금천요금소, 강남역지하쇼핑센터).
// 길 위의 시설은 차가 지날 높이로 띄워 그리고, 땅속 상가는 그리지 않는다. 탐색과 전투가 같은 목록을 쓴다.
import { boxIndex, boxOf } from './area-index.js';
import { containsPoint } from './polygon-coverage.js';
import { recordedWorks } from './record-cover.js';
import { roadIsFootpath } from './road-roles.js';

const covered = 30, tallest = 12, widest = 9;
/** 길 위의 시설 밑으로 비우는 높이와 띄운 몸체의 가장 낮은 높이, 기둥 간격, 평평한 바닥으로 덮을 수 있는 길의 높이 차(m). */
export const roadClearance = 5;
const thinnest = 3, postEvery = 12, steepest = 6, postGap = 1.2, smallHouse = 1000;

const wideRoads = roads => roads.filter(road => road.widthM >= widest && !roadIsFootpath(road));

/** 폭 9m 이상 차도의 가운데를 30m 넘게 덮은 12m 이하 건물의 번호. */
export function overRoad({ structures: { buildings }, mobility: { roads } }) {
  const near = boxIndex(buildings.filter(item => item.heightM <= tallest).map(item => [...boxOf(item), item])), under = new Map();
  for (const road of wideRoads(roads)) for (const line of road.centerlines ?? []) for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], dx = line[i][0] - ax, dz = line[i][1] - az, length = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(length / 2));
    for (let k = 0; k < n; k++) { const at = [ax + dx * k / n, az + dz * k / n]; for (const [, , , , item] of near(...at)) if (containsPoint(item, at)) under.set(item.id, (under.get(item.id) ?? 0) + length / n); }
  }
  return [...under].filter(([, metres]) => metres > covered).map(([id]) => id);
}

const areaOf = ring => Math.abs(ring.slice(1).reduce((sum, p, i) => sum + ring[i][0] * p[1] - p[0] * ring[i][1], 0)) / 2;
/** 땅속 상가. 땅 위에는 아무것도 없다. */
const buried = item => /지하(쇼핑|상가|도상가)/.test(item.name ?? '');
/** 건축물대장에 용도가 있는 보통 건물. 길의 선이 건물 위로 잘못 지나가는 자리라 띄우지 않는다. */
const grounded = item => Boolean(item.use) && item.use !== '운수시설' && ((item.floors ?? 1) > 1 || areaOf(item.ring) < smallHouse);

/**
 * 조각의 건물에서 길을 덮은 것을 떼어 낸다. `away`는 떼어 낸 모든 번호, `covers`는 그 가운데 그릴 것이다.
 * 승강장 기록이 대신 그리는 건물은 `covers`에 넣지 않는다.
 */
export function splitOverRoad(data) {
  const away = new Set(overRoad(data)), drawn = recordedWorks(data);
  return { away, covers: data.structures.buildings.filter(item => away.has(item.id) && !buried(item) && !drawn.has(item.id)) };
}

const metresTo = ([ax, az], [bx, bz], x, z) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
};

/**
 * 길 위 시설을 그릴 값으로 바꾼다. `baseY`는 밑에 있는 길의 가장 높은 곳에서 5m 위이고, `posts`는 차도 밖에 선 기둥 [x, 땅 높이, z]이다.
 * 보통 건물은 그대로 돌려준다. 밑의 길이 6m 넘게 오르내리면 평평한 바닥으로 덮을 수 없어 undefined다.
 */
export function liftCover(item, roads, roadAt, terrainAt) {
  if (grounded(item)) return item;
  const own = wideRoads(roads), [west, north, east, south] = boxOf(item), reach = 12;
  const pieces = own.flatMap(road => (road.centerlines ?? []).flatMap(line => line.slice(1).map((b, i) => ({ a: line[i], b, clear: road.widthM / 2 + postGap }))))
    .filter(({ a, b }) => Math.max(a[0], b[0]) > west - reach && Math.min(a[0], b[0]) < east + reach && Math.max(a[1], b[1]) > north - reach && Math.min(a[1], b[1]) < south + reach);
  let low = Infinity, high = -Infinity;
  for (const { a, b } of pieces) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
    for (let k = 0; k <= n; k++) { const at = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (containsPoint(item, at)) { const y = roadAt(...at); low = Math.min(low, y); high = Math.max(high, y); } }
  }
  if (!(high > -Infinity) || high - low > steepest) return undefined;
  const baseY = high + roadClearance, posts = [];
  for (let i = 1; i < item.ring.length; i++) {
    const [ax, az] = item.ring[i - 1], [bx, bz] = item.ring[i], length = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(length / postEvery));
    if (length < 2) continue;
    // 변 끝의 기둥은 다음 변의 첫 기둥이 맡는다.
    for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (pieces.every(({ a, b, clear }) => metresTo(a, b, x, z) > clear)) posts.push([x, terrainAt(x, z), z]); }
  }
  const { entrance: _door, model: _parts, ...settings } = item.settings ?? {};
  // 비탈을 메우는 기단은 떠 있는 몸체에 없다. 그대로 두면 3m로 얇아진 역의 벽을 다 덮어 창이 사라진다.
  if (settings.facade && ((item.floors ?? 1) > 1 || item.use === '운수시설')) settings.facade = { ...settings.facade, base: null };
  return { ...item, ...item.settings && { settings }, baseY, heightM: Math.max(item.underDeck ? 1.2 : thinnest, item.baseY + item.heightM - baseY), floors: Math.max(1, (item.floors ?? 1) - 1), posts };
}

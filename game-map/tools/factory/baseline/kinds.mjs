// 건물 종류 여섯 가지(주택, 공동주택, 상가, 업무, 공공, 한옥)와 종류마다 대표 한 채를 고르는 규칙.
import { areaIndex } from '../../../src/mapped/area-index.js';
import { streetIndex } from '../../../src/world-real/facade-props.js';
import { streetWalls } from '../../../src/world-real/ground-floor.js';
import { loadTileScene, regionOf, worldPoint } from './data.mjs';
import { regionBox } from './data.mjs';
import { replacedIn } from './replaced.mjs';
import { frontOf, frontViews } from './shoot.mjs';

/** 정면 앞이 트여 있는지: near 거리까지 정면 앞 세 줄(가운데, 좌우 너비의 4분의 1)에 다른 건물이 없어야 한다. 카메라가 비스듬히 서지 않고 정면 전체가 나온다. */
function frontClear(item, built, street) {
  const front = frontOf(item, street, built), target = { heightM: item.heightM, wallLength: front.wallLength }, near = frontViews(target).near[0];
  const b = front.bearing * Math.PI / 180, nx = Math.sin(b), nz = -Math.cos(b), tx = Math.cos(b), tz = Math.sin(b), side = (front.wallLength ?? 8) / 4;
  let blocked = 0;
  for (const off of [0, -side, side]) for (let d = 2; d <= near; d += 1.5) {
    const x = front.point[0] + nx * d + tx * off, z = front.point[1] + nz * d + tz * off, hit = built(x, z);
    if (hit && hit !== item) { blocked += off === 0 ? 10 : 1; break; }
  }
  return blocked === 0;
}

export const kinds = { house: '주택', flats: '공동주택', shop: '상가', office: '업무', civic: '공공', hanok: '한옥' };
const text = b => (b.use ?? '') + ' ' + (b.role ?? '');

/** 건물 한 채의 종류. 한옥 > 공공 > 업무 > 상가 > 공동주택 > 주택 순으로 먼저 맞는 것. 어디에도 안 맞으면 null. */
export function kindOf(b, named = false) {
  if (b.roof === 'hanok') return 'hanok';
  if (named || /공공|교육|행정|의료|종교|문화|집회|운동|관광|school|hospital|public|civic/.test(text(b))) return 'civic';
  if (/업무|사무|office/.test(text(b))) return 'office';
  if ((b.shops?.length ?? 0) > 0 || /근린|판매|상업|retail|commercial/.test(text(b))) return 'shop';
  if (b.role === 'apartments' || /아파트|공동주택/.test(text(b))) return (b.floors ?? 0) >= 5 ? 'flats' : 'house';
  if (b.role === 'house' || /단독|다가구|다세대|연립|주택/.test(text(b))) return 'house';
  return null;
}
const area = ring => Math.abs(ring.slice(1).reduce((sum, [x, z], i) => sum + ring[i][0] * z - x * ring[i][1], 0)) / 2;

/** 조각들에서 종류마다 대표 세 채: 같은 종류가 반경 50m 안에 가장 많은 건물(같으면 바닥 면적이 큰 것, 그래도 같으면 번호 순). 구역 범위 안을 먼저 본다.
 *  반환: { 종류: [{ tile, item, data }…] }(높은 점수 순, 0~3채). */
export function pickKinds(c, tileIds, region) {
  const [e0, n0, e1, n1] = region ? regionBox(c, region) : [-Infinity, -Infinity, Infinity, Infinity];
  const pools = { core: {}, rest: {} };
  for (const id of tileIds) {
    const data = loadTileScene(c, id), built = areaIndex(data.structures.buildings), street = streetIndex(data), { ids, names } = replacedIn(data, { grid: c.index.grid, seoulCity: c.id === 'seoul' });
    const kinded = data.structures.buildings.map(b => ({ b, kind: kindOf(b, names.has(b.id) && !(b.roof === 'hanok')) })).filter(x => x.kind);
    for (const { b, kind } of kinded) {
      if (ids.has(b.id) && kind !== 'hanok' && kind !== 'civic') continue;
      if (b.heightM < (kind === 'hanok' ? 2.5 : 4) || !streetWalls(b, street, built).length || b.ring.length < 4) continue;
      const near = kinded.filter(o => o.kind === kind && o.b !== b && Math.hypot(o.b.point[0] - b.point[0], o.b.point[1] - b.point[1]) < 50).length;
      const [E, N] = worldPoint(c, id, b.point), inside = E >= e0 && E <= e1 && N >= n0 && N <= n1, pool = pools[inside ? 'core' : 'rest'];
      const entry = { tile: id, item: b, data, name: names.get(b.id), score: near * 1e6 + area(b.ring) + (frontClear(b, built, street) ? 1e12 : 0) };
      const list = pool[kind] ??= [];
      list.push(entry);
      list.sort((x, y) => y.score - x.score || (x.item.id < y.item.id ? -1 : 1));
      if (list.length > 3) list.pop();
    }
  }
  // 종류마다 점수가 높은 세 채. 구역 범위 안이 세 채에 못 미치면 둘레에서 채운다.
  const three = k => [...(pools.core[k] ?? []), ...(pools.rest[k] ?? [])].slice(0, 3);
  return Object.fromEntries(Object.keys(kinds).map(k => [k, three(k)]));
}

/** 세 채 가운데 높이가 가운데인 것의 번호(0부터). 한두 채뿐이면 첫 번째. */
export const middleOf = list => list.length < 3 ? 0 : list.map((e, i) => [e.item.heightM, i]).sort((a, b) => a[0] - b[0])[1][1];

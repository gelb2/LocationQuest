// 입구 규칙(설계서 5.3 입구 자리·종류·계단).
import { nearestWall, wallsOf } from './geometry.mjs';
import { entranceRise } from './ground.mjs';

const roundTo = (v, n) => Number(v.toFixed(n));

/**
 * 입구의 벽 번호와 벽 위의 자리. 번호는 지도 조각이 그리는 윤곽(`mapRings`)의 변 번호다(0부터, ring[k]→ring[k+1]).
 * 대조표 윤곽은 시작 꼭짓점이 달라 쓰지 않는다. 지도 윤곽이 없거나 한 건물에 윤곽이 둘 이상이면 null(번호를 적지 않는다).
 */
export function placeEntrance(entry, mapRings) {
  const door = entry.entrance?.use;
  if (!door || !Array.isArray(door.point) || !mapRings || mapRings.length !== 1) return null;
  const walls = wallsOf([mapRings[0]]);
  if (!walls.length) return null;
  const best = nearestWall(door.point, walls);
  if (best.wall.index > 398) return null;
  return { wall: best.wall.index, at: roundTo(Math.min(0.95, Math.max(0.05, best.t)), 3), length: best.wall.length, distance: best.distance, from: entry.entrance.from };
}

/** 종류와 규칙 번호 e1~e10. */
export function entranceType(entry, c, placed) {
  const form = entry.entrance?.use?.form;
  const home = c.cls === 'house' || c.cls === 'apartment';
  // 점포는 문 자료의 문짝 모양보다 먼저다: 근린생활·판매시설의 길 쪽 1층은 점포 앞면이고, 문짝은 그 안에 든다. 숙박은 로비 유리문이다.
  if (c.shops) return { type: 'shops', rule: 'e4' };
  if (c.cls === 'commerce' && c.sub !== 'lodging' && c.floors <= 9) return { type: 'shops', rule: c.wood && c.floors >= 2 ? 'e4w' : 'e4c' };
  if (form === 'EH_IA' || form === 'EH_IB' || form === 'EH_ID' || form === 'EH_IE') return { type: 'glass', rule: 'e1' };
  if (form === 'EH_IF') return { type: 'open', rule: 'e2' };
  if (form === 'EH_IC') return home ? { type: 'steel', rule: 'e3' } : { type: 'glass', rule: 'e3' };
  if (c.cls === 'transport') return { type: 'canopy', rule: 'e8s' };
  if (c.cls === 'industrial') return { type: 'shutter', rule: 'e5' };
  if (home && c.floors >= 4 && c.year >= 2002) return { type: 'pilotis', rule: 'e6' };
  if (c.hanok) return { type: 'gate', rule: 'e7' };
  if ((c.cls === 'office' || c.cls === 'culture' || c.cls === 'care' || c.cls === 'education') && c.floors >= 6) return { type: 'canopy', rule: 'e8' };
  if (home) return { type: 'steel', rule: 'e9' };
  return { type: 'glass', rule: 'e10' };
}

export function entranceSteps(entry, ground, parts, type) {
  const level = entry.entrance?.use?.level;
  if (type === 'pilotis') return 0;
  if (level === 'ED_ED') return 4;
  if (level === 'ED_EB') return 3;
  const rise = entranceRise(ground, parts, entry.entrance?.use?.point);
  return rise === null ? 0 : Math.min(2, Math.max(0, Math.round(rise / 0.16)));
}

// 입구 규칙(설계서 5.3 입구 자리·종류·계단).
import { nearestWall, wallsOf } from './geometry.mjs';
import { entranceRise } from './ground.mjs';

const roundTo = (v, n) => Number(v.toFixed(n));

/** 입구의 벽 번호와 벽 위의 자리. 대조표의 입구 점이 가리킨 벽이 3m 안이 아니면 가장 가까운 벽으로 다시 잡는다. */
export function placeEntrance(entry, parts) {
  const walls = wallsOf(parts);
  const door = entry.entrance?.use;
  if (!door || !walls.length || !Array.isArray(door.point)) return null;
  const listed = Number.isInteger(door.wall) ? walls[door.wall] : null;
  let wall = null, at = 0.5, moved = false;
  if (listed) {
    const t = nearestWall(door.point, [listed]);
    if (t.distance <= 3) { wall = listed; at = t.t; }
  }
  if (!wall) {
    const best = nearestWall(door.point, walls);
    wall = best.wall; at = best.t; moved = true;
  }
  if (wall.index > 398) return null;
  return { wall: wall.index, at: roundTo(Math.min(0.95, Math.max(0.05, at)), 3), length: wall.length, moved, from: entry.entrance.from };
}

/** 종류와 규칙 번호 e1~e10. */
export function entranceType(entry, c, placed) {
  const form = entry.entrance?.use?.form;
  const home = c.cls === 'house' || c.cls === 'apartment';
  if (form === 'EH_IA' || form === 'EH_IB' || form === 'EH_ID' || form === 'EH_IE') return { type: 'glass', rule: 'e1' };
  if (form === 'EH_IF') return { type: 'open', rule: 'e2' };
  if (form === 'EH_IC') return home ? { type: 'steel', rule: 'e3' } : { type: 'glass', rule: 'e3' };
  if (c.shops) return { type: 'shops', rule: 'e4' };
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

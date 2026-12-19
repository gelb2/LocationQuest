// 지도가 일반 건물 대신 전용 모형으로 그리는 건물 id. tile-world.js의 replaced 집합을 같은 함수로 만든다.
import { terminalPlan } from '../../../src/world-real/street-buildings/terminal-plan.js';
import { hospitalPlan } from '../../../src/world-real/street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan } from '../../../src/world-real/street-buildings/ga-tower.js';
import { namsanTowerPlan } from '../../../src/world-real/street-buildings/namsan-tower.js';
import { seoulPlans, standsIn } from '../../../src/world-real/seoul-landmarks.js';
import { hanokPlans } from '../../../src/world-real/hanok.js';
import { shotsIn } from '../../../src/mapped/shots.js';

/** 반환: { ids: Set, why: Map<id, 이유>, names: Map<id, 모형 이름> }. 건물 목록은 그 조각의 건물. */
export function replacedIn(data, { grid, seoulCity }) {
  const buildings = data.structures.buildings, ids = new Set(), why = new Map(), names = new Map();
  const add = (id, reason, name) => { if (id && !ids.has(id)) { ids.add(id); why.set(id, reason); } if (id && name) names.set(id, name); };
  const ground = () => 0;
  for (const [plan, reason, name] of [[safe(() => terminalPlan(buildings)), '터미널', '광주종합터미널'], [safe(() => hospitalPlan(buildings)), '병원', '참조은병원'], [safe(() => gaTowerPlan(buildings)), '지에이타워', '지에이타워'], [safe(() => namsanTowerPlan(data, grid)), 'N서울타워', 'N서울타워']]) add(plan?.item?.id, reason, name);
  for (const { id, roof, role } of buildings) { if (roof === 'hanok') add(id, '한옥'); if (role === 'greenhouse') add(id, '비닐하우스'); }
  const here = safe(() => hanokPlans(data, ground)) ?? [];
  for (const { id, name } of here) add(id, '한옥 전각', name);
  if (seoulCity) {
    const plans = safe(() => seoulPlans(data, ground)) ?? [];
    for (const plan of plans) for (const id of safe(() => standsIn([plan], buildings)) ?? []) add(id, '서울 명소 모형', plan.name);
  }
  return { ids, why, names };
}
function safe(run) { try { return run(); } catch { return undefined; } }

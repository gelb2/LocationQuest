// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
// 구역의 땅과 길의 높이, 따로 지은 건물이 대신하는 자리.
import { bridgeGrade } from '../../mapped/bridge-grade.js';
import { opensWithRegion } from '../../mapped/region-box.js';
import { deckClearance } from '../deck-clearance.js';
import { roadHeight } from '../../mapped/road-height.js';
import { hospitalPlan } from '../street-buildings/chamjoeun-hospital.js';
import { gaTowerPlan } from '../street-buildings/ga-tower.js';
import { terminalGrade } from '../street-buildings/terminal-grade.js';
import { terminalPlan } from '../street-buildings/terminal-plan.js';

export function sceneLand(data, ground) {
  const terminal = terminalPlan(data.structures.buildings);
  const hospital = hospitalPlan(data.structures.buildings);
  const gaTower = gaTowerPlan(data.structures.buildings);
  const replaced = new Set([terminal, hospital, gaTower].filter(Boolean).map(plan => plan.item.id));
  for (const { id, roof, role } of data.structures.buildings) if (roof === 'hanok' || role === 'greenhouse') replaced.add(id);
  const frontage = terminal ? terminalGrade(terminal, ground) : undefined;
  const base = frontage?.surface ?? ground;
  const grade = bridgeGrade(data), roadAt = grade.over(base);
  const travelAt = roadHeight(data, roadAt);
  // Paths pass under the main bridge.
  const deck = data.mobility.bridges.find(item => item.sourceId === 'bridges/9');
  const clearance = deck ? deckClearance(deck, data.surface.water, base) : undefined;
  const terrainAt = grade.over(clearance?.surface ?? base);
  const apron = data.mobility.roads.find(road => road.role === 'terminal_paving');
  const apronZ = apron?.ring.map(([, z]) => z);
  const apronSpan = apronZ && [Math.min(...apronZ), Math.max(...apronZ)];
  const opens = opensWithRegion(data), approach = { surface: terrainAt, boxes: grade.boxes, streetPatches: frontage ? [frontage.box] : [] };
  return { terminal, hospital, gaTower, replaced, frontage, roadAt, travelAt, terrainAt, apronSpan, opens, approach };
}

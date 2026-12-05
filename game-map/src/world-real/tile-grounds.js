// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { groundSampler } from '../mapped/spatial.js';
import { bridgeGrade } from '../mapped/bridge-grade.js';
import { deckClearance } from './deck-clearance.js';
import { terminalPlan } from './street-buildings/terminal-plan.js';
import { terminalGrade } from './street-buildings/terminal-grade.js';

/** The surfaces of a tile: the bare ground, the streets that climb to bridges and the ground under them. The page and the worker both use it.
 * A bridge of the next tile lifts the streets that lead onto it here too. */
export function tileGrounds(data) {
  const plain = groundSampler(data.elevation);
  const terminal = terminalPlan(data.structures.buildings);
  const frontage = terminal ? terminalGrade(terminal, plain) : undefined;
  const base = frontage?.surface ?? plain;
  const graded = { ...data, mobility: { ...data.mobility, bridges: [...data.mobility.bridges, ...(data.edge?.bridges ?? [])] } };
  const grade = bridgeGrade(graded), roadAt = grade.over(base);
  // Paths pass under the main bridge of the riverside.
  const deck = data.mobility.bridges.find(item => item.sourceId === 'bridges/9');
  const clearance = deck ? deckClearance(deck, data.surface.water, base) : undefined;
  const terrainAt = grade.over(clearance?.surface ?? base);
  return { plain, terminal, frontage, roadAt, terrainAt, approach: { surface: terrainAt, boxes: grade.boxes, streetPatches: frontage ? [frontage.box] : [] } };
}

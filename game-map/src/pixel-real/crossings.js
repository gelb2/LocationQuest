// 정본: [2D와 3D 동시 개발](../../../design/GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)
import { recordedWorks } from '../mapped/record-cover.js';
import { shotsIn } from '../mapped/shots.js';
import { recordsOf } from '../mapped/street-records-of.js';
import { civicPlanSteps } from '../world-real/civic.js';
import { footbridgeSteps } from '../world-real/footbridges.js';
import { assembleGonjiam, gonjiamPrints, rockPlans } from '../world-real/gonjiam.js';
import { railBedSteps, railPlanSteps, railSteps } from '../world-real/street-rails.js';
import { boardSheet } from './board-sheet.js';

/** 승강장과 지붕이 서는 곳은 그 밑의 선로와 함께 같은 높이로 그린다. */
export function* crossings(put, data, { terrainAt, roadAt }, { solid, prints, clear }) {
  if (data.street.footbridges?.length) yield* put(function* (group) {
    yield* footbridgeSteps(group, data.street.footbridges, terrainAt, null);
    return [];
  });
  if (data.viaducts?.platforms?.length || recordsOf(data).some(row => row.role === 'station_area')) yield* put(function* (group) {
    const plan = yield* railPlanSteps(data, terrainAt);
    if (plan.platforms.length || plan.roofs.length) {
      const tally = yield* railBedSteps(group, data, { ground: terrainAt, detail: null, plan });
      yield* railSteps(group, tally);
    }
    return recordedWorks(data);
  });
  const kinds = [];
  if (shotsIn(data.manifest).some(({ kind }) => kind === '역' || kind === '바위')) {
    const sheet = boardSheet(), rocks = rockPlans(data, terrainAt);
    const stations = (yield* civicPlanSteps(data, roadAt)).filter(({ kind }) => kind === '역');
    if (yield* put(group => {
      assembleGonjiam(group, rocks, stations, terrainAt, { sheet, prints, solid, clear, gonjiam: gonjiamPrints(sheet) });
      return [];
    })) {
      if (rocks.length) kinds.push('바위');
      if (stations.length) kinds.push('역');
    }
  }
  return kinds;
}

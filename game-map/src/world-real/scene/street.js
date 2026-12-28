// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
// 나무와 거리의 시설, 정류장, 간판과 그림판, 공원과 건널목.
import { indoors } from '../../lighting.js';
import { inStop, stopSites } from '../../mapped/stop-sites.js';
import { woodland } from '../../mapped/woodland.js';
import { assembleBusStops, bandOf, stopSubjects } from '../bus-stops.js';
import { assembleCivicFronts, civicPrints, civicSubjects, civicWallSteps, inForecourt } from '../civic.js';
import { assembleCrossings, besideBridge, crossingPrints, crossingSubjects } from '../crossings.js';
import { assembleGrounds, groundsPlans, groundsPrints, groundsSubjects, onGrounds } from '../grounds.js';
import { partsMaterial } from '../parts.js';
import { assemblePocketParks, inPocket, pocketPlans, pocketPrints, pocketSubjects, shadeTrees } from '../pocket-parks.js';
import { calm, PrintSheet } from '../print-sheet.js';
import { clearGlass } from '../scenery.js';
import { drain } from '../steps.js';
import { stopPrints, tactilePrints } from '../stop-prints.js';
import { assembleFixtures } from '../street-fixtures.js';
import { assembleStreetObjects } from '../street-objects.js';
import { makeTrees, treeRows } from '../vegetation.js';

export function sceneStreet({ world, renderer, data, mats, time, fronts, lifetime, homes: { oldTown, gonjiam, rocks, stations, halls }, land: { frontage, roadAt, terrainAt } }) {
  const trees = data.vegetation.trees.map(tree => frontage?.treeAt(tree) ?? tree);
  const around = terrainAt;
  const grounds = groundsPlans(data, terrainAt), overGrown = onGrounds(grounds), pockets = pocketPlans(data), inParks = inPocket(pockets), atRock = gonjiam ? gonjiam.aroundRock(rocks) : () => false;
  const rows = treeRows(trees, woodland(data), around).filter(row => !overGrown(row) && !inParks(row) && !atRock(row));
  for (const row of treeRows([], shadeTrees(data, pockets), around)) rows.push({ ...row, height: row.height * .62, spread: row.spread * .72 });
  const planting = makeTrees(world, renderer, rows);
  lifetime.defer(planting.dispose);
  const stops = stopSites(data), atStop = inStop(stops), atDoor = inForecourt(fronts), atBridge = besideBridge(data), taken = point => atStop(point) || atDoor(point) || atBridge(point) || inParks({ x: point[0], z: point[1] }) || atRock({ x: point[0], z: point[1] });
  const fixtures = assembleStreetObjects(world, data, roadAt, mats, stops, taken);
  const sheet = new PrintSheet(), shared = { tactile: tactilePrints(sheet), pictures: stopPrints(sheet, stops, bandOf), signs: civicPrints(sheet, fronts), boards: oldTown && oldTown.hanokPrints(sheet, halls), places: groundsPrints(sheet, grounds), bridges: crossingPrints(sheet, data), pockets: pocketPrints(sheet, pockets), gonjiam: gonjiam && gonjiam.gonjiamPrints(sheet) };
  const prints = sheet.material();
  // What carries no light of its own uses the same picture.
  const near = { ...shared, sheet, prints, unlit: calm(prints.clone()), cut: Object.assign(calm(prints.clone()), { name: 'Wall letters', alphaTest: .5 }), clear: clearGlass(), solid: partsMaterial('Bus stops', mats.detail, [1.8, 2.44, -1.28]) };
  assembleBusStops(world, stops, roadAt, near);
  const doors = drain(civicWallSteps(world, fronts, mats.detail));
  assembleCivicFronts(world, fronts, roadAt, { ...near, time });
  if (oldTown) oldTown.assembleHanok(world, halls, terrainAt, near);
  assembleGrounds(world, grounds, terrainAt, near);
  if (gonjiam) gonjiam.assembleGonjiam(world, rocks, stations, terrainAt, near);
  assemblePocketParks(world, pockets, terrainAt, near);
  assembleCrossings(world, data, near);
  assembleFixtures(world, data, roadAt, taken);
  return {
    rows, planting, pockets, atBridge,
    posts: () => [...data.street.lamps, ...data.street.signals.filter(row => !row.role || row.role === 'utility_pole' || !taken(row.point))].map(item => item.point).concat(stops.map(stop => stop.point)),
    subjects: () => [...stopSubjects(stops), ...civicSubjects(fronts), ...(oldTown ? oldTown.hanokSubjects(halls) : []), ...groundsSubjects(grounds), ...pocketSubjects(pockets), ...crossingSubjects(data), ...(gonjiam ? gonjiam.gonjiamSubjects(rocks, stations) : [])],
    light(glow, profile) {
      fixtures.light(glow);
      // A stop that no sun reaches keeps its light on.
      const lit = indoors(profile);
      near.prints.emissiveIntensity = lit * .75;
      near.solid.userData.dusk.value = lit;
      if (doors) doors.userData.dusk.value = lit;
    },
  };
}

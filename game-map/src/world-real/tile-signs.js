// 정본: [웹 구조](../../../WEB-ARCHITECTURE-CANON.md)
// 정류장·공공시설·공원·건널목·육교와 명소의 이름판. 한 조각의 글자와 그림은 한 장에 모아 그린다.
import { indoors } from '../lighting.js';
import { letGo } from '../webgl-resources.js';
import { bandOf, busStopSteps, stopSubjects } from './bus-stops.js';
import { assembleCivicFronts, civicPrints, civicSubjects } from './civic.js';
import { assembleCrossings, crossingPrints, crossingSubjects } from './crossings.js';
import { footbridgeSteps } from './footbridges.js';
import { assembleGrounds, groundsPrints, groundsSubjects } from './grounds.js';
import { assemblePocketParks, pocketPrints, pocketSubjects } from './pocket-parks.js';
import { PrintSheet } from './print-sheet.js';
import { stopPrints, tactilePrints } from './stop-prints.js';
import { streetMaterials } from './street-rehearsal.js';

/** `plans` 는 조각에 놓기로 정한 자리(정류장 `stops`, 공공시설 `fronts`, 공원 `grounds`·`pockets`, 한옥 `halls`, 바위 `rocks()`, 서울 명소 `landmarks`)다. `models` 는 받아 둔 모형 묶음이고 없으면 건너뛴다.
 * `landmark(object)` 는 전투에서 부서질 명소를 알리고, 전투가 없으면 주지 않는다. */
export function* tileSignSteps(group, tile, { stops, fronts, grounds, pockets, halls, rocks, landmarks }, { oldTown, gonjiam, seoul }, { seoulCity, cityName, time, mats, profile, failed, landmark, taken }) {
  const { data, terrainAt, roadAt } = tile, stations = () => fronts.filter(({ kind }) => kind === '역');
  let parks;
  if (grounds.some(p => p.localPark)) yield import('./namsan-parks.js').then(module => { parks = module; }, failed);
  const sheet = new PrintSheet(), shared = { parks, tactile: tactilePrints(sheet), pictures: stopPrints(sheet, stops, bandOf, cityName), signs: civicPrints(sheet, fronts), boards: oldTown && oldTown.hanokPrints(sheet, halls), places: groundsPrints(sheet, grounds, parks), bridges: crossingPrints(sheet, data), pockets: pocketPrints(sheet, pockets), gonjiam: gonjiam && gonjiam.gonjiamPrints(sheet) };
  const seoulBoards = seoul?.seoulPrints(sheet, landmarks);
  yield;
  const prints = yield* sheet.materialSteps(true);
  // 메시에 붙기 전에 떠나도 큰 캔버스를 비운다.
  tile.lifetime.push(() => letGo(prints.map));
  const near = { ...shared, seoulBoards, sheet, ...streetMaterials(prints, mats.detail) };
  yield;
  // 전투 중에 조각이 들어오므로 제작기 하나마다 프레임을 넘긴다.
  yield* busStopSteps(group, stops, roadAt, near);
  yield;
  assembleCivicFronts(group, fronts, roadAt, { ...near, time });
  yield;
  if (oldTown) oldTown.assembleHanok(group, halls, terrainAt, near);
  yield;
  assembleGrounds(group, grounds, terrainAt, near);
  yield;
  if (gonjiam) gonjiam.assembleGonjiam(group, rocks(), stations(), terrainAt, near);
  assemblePocketParks(group, pockets, terrainAt, near);
  yield;
  const before = new Set(group.children);
  if (seoul) seoul.assembleSeoul(group, landmarks, terrainAt, near);
  if (landmark) for (const each of group.children) if (!before.has(each)) landmark(each);
  yield;
  assembleCrossings(group, data, near);
  yield;
  yield* footbridgeSteps(group, data.street.footbridges, terrainAt, mats.detail, Boolean(landmark));
  yield;
  // 다리 칸이 끊기면 사진으로 만든 난간도 그 칸만큼 지운다.
  if (landmark) group.traverse(object => { if (object.geometry && object.name !== 'Footbridges') object.geometry.userData.kept = true; });
  tile.light.push(() => {
    const lit = indoors(profile());
    near.prints.emissiveIntensity = lit * .75;
    near.solid.userData.dusk.value = lit;
  });
  tile.subjects.push(...stopSubjects(stops, seoulCity, roadAt), ...civicSubjects(fronts), ...(oldTown ? oldTown.hanokSubjects(halls) : []), ...groundsSubjects(grounds), ...pocketSubjects(pockets), ...crossingSubjects(data), ...(gonjiam ? gonjiam.gonjiamSubjects(rocks(), stations()) : []), ...(seoul ? seoul.seoulSubjects(landmarks) : []));
  tile.posts = [...data.street.lamps, ...data.street.signals.filter(row => !row.role || row.role === 'utility_pole' || !taken(row.point))].map(item => item.point).concat(stops.map(stop => stop.point));
  tile.walls = data.street.fences.filter(row => row.role === 'city_wall').map(row => row.path);
}

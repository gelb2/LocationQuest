// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
// 구역의 건물과 상가, 외벽 설비, 한옥과 곤지암, 주차장.
import * as THREE from 'three';
import { areaIndex } from '../../mapped/area-index.js';
import { assembleBuildingDetails } from '../building-details.js';
import { assembleBuildings, assembleFoundations } from '../buildings.js';
import { inForecourt } from '../civic.js';
import { facadePropSteps, makeFacadeProps, streetIndex } from '../facade-props.js';
import { assembleGreenhouses } from '../greenhouses.js';
import { assembleGroundFloors } from '../ground-floor.js';
import { assembleParking } from '../parked-cars.js';
import { drain } from '../steps.js';

/** 상가의 불. 나중에 지은 상가도 마지막에 받은 밝기로 켠다. */
function shopLights() {
  const lights = [];
  let last = 0;
  const light = glow => { last = glow; lights.forEach(set => set(glow)); };
  return { add(set) { lights.push(set); }, light, again() { light(last); } };
}

export async function sceneHomes({ scene, world, data, local, mats, fronts, faced, lifetime, signal, land: { terrainAt, replaced } }) {
  const surroundingBuildings = new THREE.Group(), shops = shopLights();
  world.add(surroundingBuildings);
  assembleBuildings(surroundingBuildings, data.structures.buildings, mats, replaced);
  assembleFoundations(surroundingBuildings, data.structures.buildings, terrainAt, mats.foundation, replaced);
  assembleBuildingDetails(surroundingBuildings, local, replaced, faced, false);
  shops.add(assembleGroundFloors(surroundingBuildings, local, terrainAt, replaced, faced));
  // Condensers, hoods, guards and window surrounds, drawn around a close camera.
  const props = makeFacadeProps();
  scene.add(props.group);
  lifetime.defer(props.dispose);
  props.add('region', [0, 0], drain(facadePropSteps(local.structures.buildings, replaced, faced, { ground: terrainAt, built: areaIndex(data.structures.buildings), street: streetIndex(local) })));
  // Only one region has an old town.
  const oldTown = data.structures.buildings.some(({ roof }) => roof === 'hanok') && await import('../hanok.js');
  // Only one has a split rock and a station.
  const gonjiam = fronts.some(({ kind }) => kind === '역') && await import('../gonjiam.js');
  signal?.throwIfAborted();
  const rocks = gonjiam ? gonjiam.rockPlans(data, terrainAt) : [], stations = fronts.filter(({ kind }) => kind === '역');
  const halls = oldTown ? oldTown.hanokPlans(data, terrainAt) : [];
  if (oldTown) oldTown.assembleOldTown(surroundingBuildings, data, terrainAt, mats, new Set(halls.map(plan => plan.id)), oldTown.inGate(halls));
  assembleGreenhouses(surroundingBuildings, data.structures.buildings);
  assembleParking(world, local, terrainAt, mats.laneWhite, inForecourt(fronts));
  return { surroundingBuildings, shops, props, oldTown, gonjiam, rocks, stations, halls };
}

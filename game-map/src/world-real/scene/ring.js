// 정본: [렌더링 전략](../../../../design/RENDERING-STRATEGY-CANON.md)
// 구역 둘레. 구역이 열린 뒤 받은 자료로 먼 것부터 짓는다.
import { areaIndex } from '../../mapped/area-index.js';
import { drivingLines } from '../../mapped/bridge-details.js';
import { roadIsFootpath } from '../../mapped/road-roles.js';
import { shoreDetails } from '../../mapped/shore-details.js';
import { woodland } from '../../mapped/woodland.js';
import { bankJoinSteps } from '../bank-join.js';
import { supportSteps } from '../bridge-supports.js';
import { bridgeSteps } from '../bridges.js';
import { buildingDetailSteps } from '../building-details.js';
import { buildingSteps, foundationSteps } from '../buildings.js';
import { ownRail } from '../crossings.js';
import { facadePropSteps, streetIndex } from '../facade-props.js';
import { assembleGreenhouses } from '../greenhouses.js';
import { groundFloorSteps } from '../ground-floor.js';
import { parkingSteps } from '../parked-cars.js';
import { assembleShoreDetails } from '../shore-detail.js';
import { fixtureSteps } from '../street-fixtures.js';
import { streetObjectSteps } from '../street-objects.js';
import { terrainSteps } from '../terrain-mesh.js';
import { makeTrees, treeRows } from '../vegetation.js';
import { mappedWaterSteps } from '../water.js';
import { nearRegion } from './near-region.js';

export function sceneRing({ data, mats, renderer, lifetime, faced, growth, planting, homes: { shops, props }, land: { terrainAt, roadAt, replaced, opens, approach } }) {
  const parts = [], lights = [];
  let last;
  /** Queues the surroundings fetched after the region opened. `merged` is the region with them. */
  function add(ring, merged) {
    // The coarse ground plan and the woodland are worked out in the worker meanwhile.
    let woods = false;
    mats.widen(merged, ring).catch(console.error).finally(() => { woods = true; });
    const own = { ...merged, surface: { ...merged.surface, ...ring.surface }, mobility: { ...merged.mobility, ...ring.mobility }, structures: ring.structures, vegetation: ring.vegetation, street: { ...merged.street, ...ring.street } };
    const near = nearRegion(own), nearStreet = { ...near, street: ring.street };
    // What can be seen from far comes first; fixtures, shop fronts and roof details, which only show near a camera, come last.
    growth.push(
      function* (group) { group.add(yield* terrainSteps(data.elevation, mats.terrain, approach, undefined, (x, z) => !opens(x, z))); },
      function* (group) {
        yield* buildingSteps(group, ring.structures.buildings, mats, replaced);
        yield* foundationSteps(group, ring.structures.buildings, terrainAt, mats.foundation, replaced);
        assembleGreenhouses(group, ring.structures.buildings);
      },
      function* (group) {
        yield* bridgeSteps(group, ring.mobility.bridges, merged.surface.water, mats, data.elevation.waterY, ownRail(own), drivingLines(ring.mobility.roads));
        yield* supportSteps(group, own, terrainAt, [...ring.mobility.bikePaths, ...ring.mobility.roads.filter(roadIsFootpath)], mats);
      },
      function* (group) {
        if (!ring.surface.water.length) return;
        // Water around the region follows its own land, so it mirrors only the sky.
        const more = yield* mappedWaterSteps(own, { reflection: false, resolution: 640, bedColor: mats.riverbed, materialLayers: mats.detail });
        group.add(...more.meshes);
        parts.push({ update: (seconds, camera, reduced) => more.tick(reduced ? 0 : seconds, camera.zoom) });
        more.light(last);
        lights.push(more.light);
        yield;
        yield* bankJoinSteps(group, own, terrainAt, mats.wetBank, mats.brookWall);
        const shore = shoreDetails(own);
        yield;
        assembleShoreDetails(group, shore, terrainAt);
      },
      function* (group) {
        while (!woods) yield;
        const rows = treeRows(ring.vegetation.trees, woodland(merged), terrainAt);
        yield;
        const more = makeTrees(group, renderer, rows, planting.kit);
        lifetime.defer(more.dispose);
        parts.push({ update: (seconds, camera, reduced) => more.update(camera, reduced ? 0 : seconds), keepClear: more.keepClear });
      },
      group => buildingDetailSteps(group, near, replaced, faced),
      function* (group) { shops.add(yield* groundFloorSteps(group, near, terrainAt, replaced, faced)); },
      function* () { props.add('ring', [0, 0], yield* facadePropSteps(near.structures.buildings, replaced, faced, { ground: terrainAt, built: areaIndex(own.structures.buildings), street: streetIndex(near) })); },
      function* (group) {
        const more = yield* streetObjectSteps(group, nearStreet, roadAt, mats, [], () => false);
        more.light(last.glow);
        lights.push(profile => more.light(profile.glow));
      },
      group => fixtureSteps(group, nearStreet, roadAt, () => false),
      group => parkingSteps(group, near, terrainAt, mats.laneWhite, () => false),
    );
  }
  return {
    add,
    light(profile) {
      last = profile;
      for (const set of lights) set(profile);
    },
    keepClear(away) { for (const part of parts) part.keepClear?.(away); },
    update(seconds, camera, reduced) { for (const part of parts) part.update?.(seconds, camera, reduced); },
  };
}

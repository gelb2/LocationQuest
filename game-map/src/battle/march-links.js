import { configureEscortRoads, configureMarchField } from '../../../game-mode/src/escort/march/road-port.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { createFord, fordPace, restFord, waterUnder } from './ford.js';
import { crossing } from './navigation-graph.js';
import { nearbyRoadSpawns } from './road-spawn.js';

configureEscortRoads({ createFord, restFord, fordPace, waterUnder, nearbyRoadSpawns, crossing });
configureMarchField({
  get clock() { return field.clock; },
  get ford() { return field.ford; },
  deckAt: (x, z, y) => field.deckAt(x, z, y),
  waterBody: (x, z) => field.waterBody(x, z),
  water: (x, z) => field.water(x, z),
  height: (x, z, y) => field.height(x, z, y),
  ready2: (x, z) => field.ready2(x, z),
  near: (x, z, reach, into) => field.near(x, z, reach, into),
  gap: (building, x, z) => field.gap(building, x, z),
  touch: (building, x, z) => field.touch(building, x, z),
  breakInto: (building, dt, direction, point) => field.breakInto(building, dt, direction, point),
  seat: (unit, dt) => field.seat(unit, dt),
  get networks() { return field.networks; },
  roadsReady: () => field.roadsReady(),
  unseen: (point, reach) => field.unseen(point, reach),
  roadTo: (kind, position) => field.roadTo(kind, position),
  lanePath: (points, side) => field.lanePath(points, side),
});

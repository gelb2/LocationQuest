// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { Group } from 'three';
import { districtPalette } from '../mapped/spatial.js';
import windows from './factory/windows.json' with { type: 'json' };
import { pilotisItems, pilotisSteps } from './factory/pilotis.js';
import { buildingSteps, foundationSteps } from './buildings.js';
import { assembleRoadPaint } from './roads.js';
import { terrainSteps } from './terrain-mesh.js';
import { ownership } from './geometry.js';
import { reliefArrays } from './relief.js';
import { drain } from './steps.js';
import { tileGrounds } from './tile-grounds.js';
import { townSteps } from './old-town.js';
import { packGroupSteps } from './part-spans.js';

// Metres of wall under a tile's edge, where the far ground beyond lies lower than it.
export const tileSkirt = 30;

/** The arrays of a mesh's geometry, ready to go to the page without a copy. */
function arrays(mesh) {
  const { geometry } = mesh, out = {};
  for (const [name, attribute] of Object.entries(geometry.attributes)) out[name] = attribute.array;
  if (geometry.index) out.index = geometry.index.array;
  return out;
}

function packShell(mesh) {
  // Pillars and cars under a building on pilotis may come without a box.
  const geometry = mesh.geometry;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  return { key: mesh.material.key, name: mesh.name, cast: mesh.castShadow, receive: mesh.receiveShadow,
    owners: geometry.userData.owners, spans: geometry.userData.spans, arrays: arrays(mesh), box: [...min.toArray(), ...max.toArray()] };
}

export function townShells(data, terrainAt, town) {
  const group = new Group(), mats = Object.fromEntries(['hallRoof', 'hallTimber', 'fortress'].map(key => [key, { key, uuid: key }]));
  drain(townSteps(group, data, terrainAt, mats, town));
  if (town.packed) drain(packGroupSteps(group));
  return group.children.map(packShell);
}

/** The ground and the walls and roofs of a tile's buildings, worked out in the worker. `replaced` are the buildings the page models itself.
 * Materials are named by key: roof, tile, facade with its number, foundation, and the names of the street materials. */
export function tileShapes(data, replaced, owned = false, town) {
  const before = ownership.on;
  ownership.on = owned;
  try { return shapesOf(data, replaced, town); } finally { ownership.on = before; ownership.id = undefined; }
}

function shapesOf(data, replaced, town) {
  const { approach, terrainAt, roadAt } = tileGrounds(data), [west, north, east, south] = data.manifest.bounds;
  const inside = (x, z) => x >= west && x < east && z >= north && z < south;
  const ground = drain(terrainSteps(data.elevation, { key: 'ground' }, approach, undefined, inside, { shift: data.manifest.anchor, waterY: data.elevation.waterY, skirt: tileSkirt }));
  const meshes = [], cars = [], group = { add: mesh => meshes.push(mesh), cars };
  const key = (kind, count) => Array.from({ length: count }, (_, index) => ({ key: kind + ' ' + index }));
  const skip = new Set(replaced);
  // 필로티 건물은 벽을 둘째 층부터 올리고(pilotisItems), 비워진 1층의 기둥·안쪽 벽·차는 따로 짓는다.
  const raised = pilotisItems(data.structures.buildings);
  drain(buildingSteps(group, raised, { roof: { key: 'roof' }, facades: key('facade', districtPalette.length + windows.length), roofTile: { key: 'tile' } }, skip));
  ownership.id = undefined;
  drain(pilotisSteps(group, raised, { key: 'tile' }));
  drain(foundationSteps(group, data.structures.buildings, terrainAt, { key: 'foundation' }, skip));
  ownership.id = undefined;
  // Road paint. Kerbs and the railings between lanes come with the near parts of the page, square by square.
  assembleRoadPaint(group, data, roadAt, Object.fromEntries(['laneWhite', 'laneYellow', 'laneBlue'].map(name => [name, { key: name }])));
  const shells = meshes.map(packShell);
  const relief = drain(reliefArrays(data.elevation, { buildings: data.structures.buildings, lamps: data.street.lamps }));
  return { ground: arrays(ground), shells, relief, cars, town: town && townShells(data, terrainAt, town) };
}

/** Every array of the shapes, to hand over without copying. */
export function shapeBuffers({ relief, ground, shells, town = [] }) {
  return [...Object.values(relief), ...Object.values(ground),
    ...shells.concat(town).flatMap(shell => Object.values(shell.arrays))].map(array => array.buffer);
}

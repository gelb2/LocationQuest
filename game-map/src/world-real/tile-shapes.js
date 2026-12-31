// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { BufferAttribute, Color, Group } from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { districtPalette } from '../mapped/spatial.js';
import windows from './factory/windows.json' with { type: 'json' };
import { pilotisItems, pilotisSteps } from './factory/pilotis.js';
import { buildingSteps, foundationSteps } from './buildings.js';
import { assembleRoadPaint } from './roads.js';
import { terrainSteps } from './terrain-mesh.js';
import { ownership } from './geometry.js';
import { reliefArrays } from './relief.js';
import { drain } from './steps.js';
import laneColors from './lane-colors.json' with { type: 'json' };
import { tileGrounds } from './tile-grounds.js';
import { townSteps } from './old-town.js';
import { cellSpans, packGroupSteps } from './part-spans.js';
import { markWetCells } from './wet-cells.js';

// Metres of wall under a tile's edge, where the far ground beyond lies lower than it.
export const tileSkirt = 30;

/** 조각의 땅을 자른 변에 다는 벽(`terrainSteps`). 물 안인지는 변에서 5cm 안쪽에서 본다. */
export function tileEdge({ manifest: { anchor, bounds: [west, north, east, south] }, elevation: { waterY }, surface }) {
  const water = areaIndex(surface.water), within = (value, low, high) => Math.max(low + .05, Math.min(high - .05, value));
  return { shift: anchor, waterY, skirt: tileSkirt, wet: (x, z) => Boolean(water(within(x, west, east), within(z, north, south))) };
}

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
  return { key: mesh.material.key, name: mesh.name, cast: mesh.castShadow, receive: mesh.receiveShadow, ringed: mesh.userData.ringed,
    owners: geometry.userData.owners, ownerBoxes: geometry.userData.ownerBoxes, spans: geometry.userData.spans, arrays: arrays(mesh), box: [...min.toArray(), ...max.toArray()] };
}

export function townShells(data, terrainAt, town, packed) {
  const group = new Group(), mats = Object.fromEntries(['hallRoof', 'hallTimber', 'fortress', 'fortressCap'].map(key => [key, { key, uuid: key }]));
  drain(townSteps(group, data, terrainAt, mats, town));
  if (packed) drain(packGroupSteps(group));
  return group.children.map(packShell);
}

/** The ground and the walls and roofs of a tile's buildings, worked out in the worker. `replaced` are the buildings the page models itself.
 * Materials are named by key: roof, tile, facade with its number, foundation, and the names of the street materials. */
export function tileShapes(data, replaced, owned = false, town, packed = false, skipShells = false) {
  const before = ownership.on;
  ownership.on = owned;
  try { return shapesOf(data, replaced, town, packed, skipShells); } finally { ownership.on = before; ownership.id = undefined; }
}

/** 차선 세 색을 꼭짓점 색으로 바꿔 한 재질로 묶을 수 있게 한다. */
function paintLanes(meshes) {
  for (const mesh of meshes) {
    const hex = laneColors[mesh.material.key];
    if (!hex) continue;
    const [r, g, b] = new Color(hex).toArray().map(value => Math.round(value * 255)), colors = new Uint8Array(mesh.geometry.attributes.position.count * 4);
    for (let i = 0; i < colors.length; i += 4) { colors[i] = r; colors[i + 1] = g; colors[i + 2] = b; colors[i + 3] = 255; }
    mesh.geometry.setAttribute('color', new BufferAttribute(colors, 4, true));
    mesh.material = { key: 'lanes' };
  }
}

/** 재질이 같은 껍데기를 한 메시로 묶는다. 창 종류가 다른 벽은 터치 기기에서 재질이 하나다. */
function packShells(meshes) {
  const group = new Group();
  paintLanes(meshes);
  for (const mesh of meshes) {
    const [kind, number] = mesh.material.key.split(' '), key = kind === 'facade' && number >= districtPalette.length ? 'facade ' + districtPalette.length : mesh.material.key;
    mesh.material = { key, uuid: key };
    group.add(mesh);
  }
  drain(packGroupSteps(group, mesh => mesh.material.key));
  return group.children;
}

function shapesOf(data, replaced, town, packed, skipShells = false) {
  const { approach, terrainAt, roadAt } = tileGrounds(data), [west, north, east, south] = data.manifest.bounds;
  const inside = (x, z) => x >= west && x < east && z >= north && z < south;
  const ground = drain(terrainSteps(data.elevation, { key: 'ground' }, approach, undefined, inside, tileEdge(data)));
  if (skipShells) {
    const relief = drain(reliefArrays(data.elevation, { buildings: data.structures.buildings, lamps: data.street.lamps }));
    const groundSpans = packed ? markWetCells(cellSpans(ground.geometry), data.surface.water) : undefined;
    return { ground: arrays(ground), groundSpans, relief };
  }
  const meshes = [], cars = [], group = { add: mesh => meshes.push(mesh), cars };
  const key = (kind, count) => Array.from({ length: count }, (_, index) => ({ key: kind + ' ' + index }));
  const skip = new Set(replaced);
  // 필로티 건물은 벽을 둘째 층부터 올리고(pilotisItems), 비워진 1층의 기둥·안쪽 벽·차는 따로 짓는다.
  const raised = pilotisItems(data.structures.buildings);
  drain(buildingSteps(group, raised, { roof: { key: 'roof' }, facades: key('facade', districtPalette.length + windows.length), roofTile: { key: 'tile' } }, skip, terrainAt));
  ownership.id = undefined;
  drain(pilotisSteps(group, raised, { key: 'tile' }, { ground: terrainAt }));
  drain(foundationSteps(group, raised, terrainAt, { key: 'foundation' }, skip));
  ownership.id = undefined;
  // Road paint: lanes, crossings, humps and the lines of car parks. Kerbs and the railings between lanes come with the near parts of the page, square by square.
  assembleRoadPaint(group, data, roadAt, Object.fromEntries(['laneWhite', 'laneYellow', 'laneBlue'].map(name => [name, { key: name, userData: { thin: packed } }])), terrainAt);
  const shells = (packed ? packShells(meshes) : meshes).map(packShell);
  const relief = drain(reliefArrays(data.elevation, { buildings: data.structures.buildings, lamps: data.street.lamps }));
  const groundSpans = packed ? markWetCells(cellSpans(ground.geometry), data.surface.water) : undefined;
  return { ground: arrays(ground), groundSpans, shells, relief, cars, town: town && townShells(data, terrainAt, town, packed) };
}

/** Every array of the shapes, to hand over without copying. */
export function shapeBuffers({ relief, ground, shells = [], town = [] }) {
  return [...Object.values(relief), ...Object.values(ground),
    ...shells.concat(town).flatMap(shell => Object.values(shell.arrays))].map(array => array.buffer);
}

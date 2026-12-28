import { MeshStandardMaterial, Vector2 } from 'three';
import { GeometryBatch, addBatch } from '../geometry.js';
import { face, relief, wallArea, wallFrame } from './exterior-geometry.js';
import { sign } from './exterior-signs.js';
import { onConcrete } from '../materials.js';
import { staged } from '../stage-paint.js';
import { writeFar } from '../wall-far.js';

const buildingId = 'osm/way/750882342:0';
const sourceVersion = 3;

export function hospitalPlan(buildings) {
  const item = buildings.find(record => record.id === buildingId && record.sourceVersion === sourceVersion);
  if (!item) return undefined;
  const [, northeast, southeast, southwest] = item.ring;
  const east = wallFrame(northeast, southeast);
  const south = wallFrame(southeast, southwest);
  const floor = item.baseY;
  return {
    item, east, south, floor,
    lowerRoof: floor + item.heightM * .70,
    upperRoof: floor + item.heightM,
    view: {
      eye: east.at(east.length + 38, floor + 3.6, 27),
      target: east.at(east.length * .52, floor + 24, -4),
    },
  };
}

/** 멀어진 단계. 간판과 지붕의 그림 한 장만 읽고, 금속은 재질에 적은 몫으로 센다. */
const farHospital = shader => writeFar(shader, { declared: 'uniform float metalness;', bump: 1, paint: '#include <map_fragment>\nmetalShare = metalness;' });
/** 다른 재질의 먼 셰이더와 섞이지 않게 셰이더의 이름을 따로 준다. */
const faraway = materials => {
  for (const each of Object.values(materials)) staged(Object.assign(each, { customProgramCacheKey: () => 'hospital' }), 'landmark', farHospital);
  return materials;
};

export function hospitalMaterials({ map: concrete, normalMap }) {
  const material = (name, options) => new MeshStandardMaterial({ name, ...options });
  return faraway({
    stone: material('Hospital light cladding', { normalMap, normalScale: new Vector2(.26, .26),
      color: '#b9bfbf', roughness: .83 }),
    tower: material('Hospital concrete tower ends', { normalMap, normalScale: new Vector2(.28, .28),
      color: '#c2b59f', roughness: .81 }),
    roof: material('Hospital roofs', { map: concrete, color: onConcrete('#727d80'), roughness: .93 }),
    frame: material('Hospital window frames', { color: '#355a5d', roughness: .59 }),
    glass: material('Hospital teal glazing', { color: '#5e989b', metalness: .31, roughness: .25 }),
    darkGlass: material('Hospital dark spandrels', { color: '#30575e', metalness: .21, roughness: .42 }),
    fins: material('Hospital metal fins', { color: '#8ba7ab', metalness: .27, roughness: .53 }),
    name: sign('Hospital street lettering', '참조은병원', '#c6d2d3', '#243e63', '700 105px sans-serif'),
    cross: sign('Hospital south sign', '+', '#be4159', '#eeeae2', '700 206px sans-serif',
      { width: 256, height: 256 }),
  });
}

function ribbon(batches, wall, from, to, bottom, top, outset, count, floorIndex) {
  const { frame, glass, darkGlass } = batches;
  face(frame, wall, from, to, bottom, top, outset);
  const width = (to - from) / count;
  for (let i = 0; i < count; i++) {
    const left = from + i * width + .051;
    const pane = (i + floorIndex * 3) % 9 === 4 ? darkGlass : glass;
    face(pane, wall, left, left + width - .103, bottom + .042, top - .042, outset + .044);
  }
}

export function hospitalMeshes(group, plan, materials) {
  const { item, east, south, floor, lowerRoof, upperRoof } = plan;
  const batches = Object.fromEntries(Object.keys(materials).map(name => [name, new GeometryBatch()]));
  const { stone, tower, roof, fins, name, cross } = batches;
  stone.walls(item, floor - 2.7, lowerRoof);
  roof.floor(item, () => lowerRoof);
  for (let level = 0; level < 7; level++) {
    const bottom = floor + 1.0 + level * 4.27;
    ribbon(batches, east, east.length * .06, east.length * .93, bottom, bottom + 1.91, .055, 28, level);
  }
  for (let level = 0; level < 5; level++) {
    const bottom = floor + 1.6 + level * 4.4;
    ribbon(batches, south, south.length * .25, south.length * .86, bottom, bottom + 1.71, .05, 14, level);
  }

  const left = east.length * .074, right = east.length * .91;
  const setback = -7.2;
  const towerPlan = wallArea(east, left, right, -34.6, setback);
  tower.walls(towerPlan, lowerRoof, upperRoof);
  roof.floor(towerPlan, () => upperRoof);
  for (let level = 0; level < 4; level++) {
    const bottom = lowerRoof + .29 + level * 3.71;
    ribbon(batches, east, left + .15, right - .23, bottom, bottom + 2.98, setback + .067, 26, level);
  }
  relief(tower, east, east.length * .74, east.length * .91, lowerRoof, upperRoof - 2.2, -40.3, -30.6);

  const frameStart = east.length * .39, frameEnd = east.length * .65;
  relief(fins, east, frameStart, frameStart + .55, floor, floor + 12.2, -.05, .96);
  relief(fins, east, frameEnd - .55, frameEnd, floor, floor + 12.2, -.05, .96);
  relief(fins, east, frameStart, frameEnd, floor + 11.73, floor + 12.2, -.05, 1.38);
  relief(stone, east, frameStart + .51, frameEnd - .51, floor + 6, floor + 11.75, -.07, .79);
  for (let u = frameStart + .85; u < frameEnd - .56; u += .31) {
    relief(fins, east, u, u + .11, floor + 6.13, floor + 11.71, .81, .95);
  }
  face(name, east, frameStart + 1.2, frameEnd - 1.2, floor + 7.2, floor + 10.6, 1);
  face(name, east, east.length * .31, east.length * .90, lowerRoof - 3.79, lowerRoof - .57, .1);
  relief(stone, south, .14, 9.2, lowerRoof - 24, lowerRoof + .1, -.04, .38);
  face(cross, south, .2, 9.15, lowerRoof - 8.5, lowerRoof + .04, .42);

  for (const [key, batch] of Object.entries(batches)) {
    addBatch(group, batch, materials[key], { cast: ['stone', 'tower', 'roof'].includes(key) });
  }
}

import { GeometryBatch, addBatch } from '../geometry.js';
import { face, relief, wallArea, wallFrame } from './exterior-geometry.js';

const buildingId = 'osm/way/1574990981:0';

export function gaTowerPlan(buildings) {
  const item = buildings.find(record => record.id === buildingId && record.sourceVersion === 1);
  if (!item) return undefined;
  const [northwest, northeast, southeast, southTip, southwest, west] = item.ring;
  const sides = {
    north: wallFrame(northwest, northeast),
    east: wallFrame(northeast, southeast),
    corner: wallFrame(southeast, southTip),
    south: wallFrame(southTip, southwest),
    rearSouth: wallFrame(southwest, west),
    rearNorth: wallFrame(west, northwest),
  };
  // The sampled street-facing sidewalk is higher than the footprint's base sample.
  const floor = item.baseY + 1.1;
  const roof = floor + item.heightM;
  const podium = [0, 6, 11, 16];
  const regularHeight = (item.heightM - podium.at(-1) - 2.4) / 10;
  const floors = [...podium, ...Array.from({ length: 10 }, (_, index) => podium.at(-1) + (index + 1) * regularHeight)];
  return {
    item, sides, floor, roof, floors,
    views: {
      ga: { eye: [38, floor + 22, 351], target: [-9, floor + 32, 249] },
      'ga-shop': { eye: sides.east.at(21, floor + 2.8, 29), target: sides.east.at(10, floor + 5.2) },
    },
  };
}

function glazing(batches, wall, from, to, bottom, top, columns, floorIndex) {
  face(batches.frames, wall, from, to, bottom, top, .068);
  const pitch = (to - from) / columns;
  for (let column = 0; column < columns; column++) {
    const left = from + pitch * column;
    const glass = (column * 5 + floorIndex * 3) % 13 < 3 ? batches.reflectiveGlass : batches.glass;
    face(glass, wall, left + .045, left + pitch - .045, bottom + .055, top - .055, .09);
  }
}

function storefront(batches, wall, floor) {
  const { frames, stone, ribbedMetal, shopName } = batches;
  const left = 1.4, divider = 11.2, right = 18.2;
  glazing(batches, wall, left, divider, floor + .23, floor + 3.69, 5, 0);
  glazing(batches, wall, divider + .72, right, floor + .23, floor + 3.69, 3, 1);
  relief(stone, wall, divider, divider + .72, floor, floor + 3.78, 0, .16);
  relief(frames, wall, left - .07, right + .07, floor + 3.66, floor + 3.82, 0, .23);
  relief(frames, wall, left - .07, right + .07, floor + 5.23, floor + 5.37, 0, .29);
  const ribs = (right - left) / .105;
  face(ribbedMetal, wall, left, right, floor + 3.82, floor + 5.23, .18,
    [[ribs, 0], [0, 0], [0, 1], [ribs, 1]]);
  face(shopName, wall, left + 3.2, right - 3.2, floor + 4.12, floor + 4.96, .204);
  glazing(batches, wall, right + .72, wall.length - .82, floor + .34, floor + 4.44, 8, 2);
}

function towerFacade(batches, wall, floor, roof, floors, cornerGlass) {
  const { stone, frames } = batches;
  const start = cornerGlass ? .11 : .62;
  const end = wall.length - (cornerGlass ? .12 : 1.05);
  const columns = Math.max(2, Math.round((end - start) / (cornerGlass ? 2.14 : 2.6)));
  if (cornerGlass) face(frames, wall, start, end, floor + 1.05, roof - 1.2, .027);
  for (let index = 1; index < floors.length - 1; index++) {
    const bottom = floor + floors[index];
    const next = floor + floors[index + 1];
    const glassTop = next - (cornerGlass ? .37 : 1.38);
    glazing(batches, wall, start, end, bottom + .35, glassTop, columns, index);
    face(stone, wall, start, end, glassTop + .05, glassTop + (cornerGlass ? .31 : .17), .113);
  }
  relief(stone, wall, 0, wall.length, roof - .75, roof, -.13, .16);
}

export function gaTowerMeshes(group, plan, materials) {
  const { item, sides, floor, roof, floors } = plan;
  const batches = Object.fromEntries(Object.keys(materials).map(name => [name, new GeometryBatch()]));
  const { stone, roofSurface, frames } = batches;
  stone.walls(item, floor - 2.5, roof - .75);
  roofSurface.floor(item, () => roof - 1.6);

  towerFacade(batches, sides.east, floor, roof, floors, false);
  towerFacade(batches, sides.corner, floor, roof, floors, true);
  towerFacade(batches, sides.south, floor, roof - .65, floors, false);
  towerFacade(batches, sides.north, floor, roof, floors, false);
  storefront(batches, sides.east, floor);
  glazing(batches, sides.corner, 1.2, sides.corner.length - .66, floor + .35, floor + 4.41, 11, 0);
  relief(frames, sides.corner, sides.corner.length - .65, sides.corner.length - .06,
    floor, roof + .34, -.12, .37);

  const serviceCore = wallArea(sides.east, 5, 15, -17, -8);
  stone.walls(serviceCore, roof - 1.6, roof + 1.15);
  roofSurface.floor(serviceCore, () => roof + 1.15);
  for (const [key, batch] of Object.entries(batches)) {
    addBatch(group, batch, materials[key], { cast: key === 'stone' || key === 'frames' });
  }
}

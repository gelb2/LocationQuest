import { GeometryBatch, addBatch } from '../geometry.js';
import { face, relief, wallArea, wallFrame } from './exterior-geometry.js';
import { towerBoards } from './ga-tower-boards.js';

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
      'ga-north': { eye: [39, floor + 30, 150], target: [-9, floor + 31, 249] },
      'ga-shop': { eye: sides.east.at(-11, floor + 4.2, 25), target: sides.east.at(10, floor + 5.2) },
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

function towerFacade(batches, wall, floor, roof, floors, start, end, curtain) {
  const { stone, frames } = batches;
  const columns = Math.max(2, Math.round((end - start) / (curtain ? 1.42 : 1.72)));
  if (curtain) face(frames, wall, start, end, floor + 5.45, roof - 1.47, .027);
  for (let index = 1; index < floors.length - 1; index++) {
    const bottom = floor + floors[index];
    const next = floor + floors[index + 1];
    const glassTop = next - (curtain ? .37 : 1.38);
    glazing(batches, wall, start, end, bottom + .35, glassTop, columns, index);
    face(stone, wall, start, end, glassTop + .05, glassTop + (curtain ? .22 : .17), .113);
  }
}

function southShaft(batches, wall, floor, roof, floors) {
  const { stone, frames } = batches;
  relief(stone, wall, 2.7, wall.length - .25, floor, roof - 1.4, -.1, .43);
  relief(stone, wall, .15, 2.66, floor + 1, roof + .82, -.1, .53);
  for (const level of floors.slice(1, -1)) {
    const y = floor + level + 1.12;
    face(frames, wall, .63, 2.26, y, y + 1.38, .545);
    face(stone, wall, 1.32, 1.5, y, y + 1.38, .56);
    face(stone, wall, .63, 2.26, y + .59, y + .72, .56);
  }
}

function roofFrame(stone, frames, wall, start, end, roof) {
  face(frames, wall, start, end, roof - 2.23, roof - .48, .032);
  relief(stone, wall, start, end, roof - .46, roof, -.08, .32);
  const bay = (end - start) / 4;
  for (let i = 0; i <= 4; i++) {
    const post = Math.min(start + i * bay, end - .46);
    relief(stone, wall, post, post + .46, roof - 2.23, roof - .44, -.08, .33);
  }
}

export function gaTowerMeshes(group, plan, materials) {
  const { item, sides, floor, roof, floors } = plan;
  const batches = Object.fromEntries(Object.keys(materials).map(name => [name, new GeometryBatch()]));
  const { stone, plinth, roofSurface, frames } = batches;
  stone.walls(item, floor - 2.5, roof - .75);
  roofSurface.floor(item, () => roof - 1.6);

  const { east, corner, north, south } = sides;
  const seam = east.length * .57;
  towerFacade(batches, east, floor, roof, floors, .65, seam - .31, false);
  towerFacade(batches, east, floor, roof, floors, seam + .36, east.length - .075, true);
  towerFacade(batches, corner, floor, roof, floors, .075, corner.length - .84, true);
  towerFacade(batches, north, floor, roof, floors, .6, north.length - .71, false);
  for (const rear of [sides.rearSouth, sides.rearNorth]) {
    if (rear.length > 4) towerFacade(batches, rear, floor, roof, floors, .7, rear.length - .7, false);
  }
  relief(frames, east, seam - .31, seam + .36, floor + 5.47, roof - .52, -.05, .29);
  southShaft(batches, south, floor, roof, floors);
  roofFrame(stone, frames, east, .15, east.length - .06, roof);
  roofFrame(stone, frames, corner, .06, corner.length - .55, roof);
  face(plinth, corner, .08, corner.length - .12, floor - .15, floor + 5.44, .037);
  face(plinth, east, seam, east.length - .06, floor - .15, floor + 5.44, .037);
  relief(plinth, corner, 0, corner.length - .13, floor + 4.67, floor + 5.56, -.04, .24);
  relief(plinth, east, seam, east.length, floor + 4.67, floor + 5.56, -.04, .24);
  storefront(batches, east, floor);
  glazing(batches, corner, 1.2, corner.length - .66, floor + .35, floor + 4.41, 11, 0);
  relief(frames, corner, corner.length - .65, corner.length - .06,
    floor, roof + .34, -.12, .37);
  towerBoards(batches.tenantBoards, plan);

  const serviceCore = wallArea(sides.east, 5, 15, -17, -8);
  stone.walls(serviceCore, roof - 1.6, roof + 1.15);
  roofSurface.floor(serviceCore, () => roof + 1.15);
  for (const [key, batch] of Object.entries(batches)) {
    addBatch(group, batch, materials[key], { cast: key === 'stone' || key === 'frames' });
  }
}

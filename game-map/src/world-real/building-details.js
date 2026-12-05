import * as THREE from 'three';
import { drain } from './steps.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { buildingStyle, districtPalette, hashId, isTower } from '../mapped/spatial.js';
import { tiledRoof } from './buildings.js';
import { storeys } from '../mapped/facade-grid.js';
import { PaintedBatch, addBatch } from './geometry.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';

function box(batch, x, z, width, depth, turn, low, high) {
  const c = Math.cos(turn), s = Math.sin(turn);
  const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => {
    const a = u * width / 2, b = v * depth / 2;
    return [x + a * c - b * s, z + a * s + b * c];
  });
  const shape = { ring, holes: [] };
  batch.walls(shape, low, high);
  batch.floor(shape, () => high);
}

/** A round tank on a low stand. */
function tank(batch, x, z, radius, low, high) {
  const ring = Array.from({ length: 11 }, (_, side) => [x + Math.cos(side * Math.PI / 5) * radius, z + Math.sin(side * Math.PI / 5) * radius]);
  const shape = { ring, holes: [] };
  batch.walls(shape, low, high);
  batch.floor(shape, () => high);
}

/** Gas pipes and the outdoor halves of air conditioners, hung between the windows. */
function wallServices(batches, item, seed, roofY, faced) {
  const { count, height } = storeys(item);
  for (let index = 1; index < item.ring.length; index++) {
    const wall = wallFrame(item.ring[index - 1], item.ring[index]), key = hashId(item.id + index);
    if (wall.length < 5 || faced(wall)) continue;
    if (key % 3 === 0) relief(batches.pipe, wall, .34, .39, item.baseY, roofY - .6, 0, .07);
    if (key % 4 > 1 || item.heightM > 34) continue;
    for (let storey = item.shops?.length ? 2 : 1; storey < count; storey++) for (let bay = key % 3; bay * 2.344 + 3 < wall.length; bay += 2 + (key >>> storey) % 3) {
      const left = bay * 2.344 + 2.02, low = item.baseY + storey * height + .42;
      relief(batches.unit, wall, left, left + .72, low, low + .56, .06, .36);
      face(batches.fan, wall, left + .10, left + .50, low + .08, low + .48, .365);
    }
  }
}

/** Parapets, pipes and what stands on the roofs. */
export const assembleBuildingDetails = (...args) => drain(buildingDetailSteps(...args));

/** Roof furniture and wall services, one building a step. */
export function* buildingDetailSteps(group, data, replaced, faced) {
  const trims = new PaintedBatch({ textured: false });
  const copings = districtPalette.map(({ facade }) => trims.in('#' + new THREE.Color(facade).lerp(new THREE.Color('#b9b5aa'), .45).getHexString()));
  const batches = { ledge: trims.in('#aaa69b'), door: trims.in('#6b6860'), hut: trims.in('#b9aa95'), tank: trims.in('#c9a53c'), unit: trims.in('#c4c7c4'), pot: trims.in('#8a5a41'), leaf: trims.in('#5d7c3d'), tarp: trims.in('#2c5f9e'), solar: trims.in('#1c2740'), pipe: trims.in('#c8a02c'), fan: trims.in('#4b5052') };
  for (const item of data.structures.buildings) {
    yield;
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM;
    const tiled = Boolean(tiledRoof(item));
    let longest;
    for (let index = 1; index < item.ring.length; index++) {
      const wall = wallFrame(item.ring[index - 1], item.ring[index]);
      if (wall.length < .6) continue;
      if (!longest || wall.length > longest.length) longest = wall;
      if (!tiled) relief(copings[buildingStyle(item)], wall, 0, wall.length, roofY - .18, roofY + .84, -.16, .06);
      if (!tiled && wall.length > 1.2) relief(batches.ledge, wall, 0, wall.length, roofY + .84, roofY + .90, -.20, .10);
      else relief(batches.ledge, wall, 0, wall.length, roofY - .12, roofY + .06, -.1, .38);
    }
    if (longest && item.heightM > 4.5) wallServices(batches, item, seed, roofY, faced);
    const [x, z] = item.point;
    // Lift housings stand above the roofs of apartment towers.
    if (longest && isTower(item) && containsPoint(item, item.point)) {
      const [ox, , oz] = longest.at(0, 0, 0), [tx, , tz] = longest.at(1, 0, 0), turn = Math.atan2(tz - oz, tx - ox);
      box(batches.hut, x, z, 6.4, 4.6, turn, roofY - .1, roofY + 4.4);
      box(batches.ledge, x, z, 7.2, 5.4, turn, roofY + 4.4, roofY + 4.75);
    }
    if (tiled || !longest || longest.length < 8 || item.heightM > 40 || !containsPoint(item, item.point)) continue;
    const [ox, , oz] = longest.at(0, 0, 0), [tx, , tz] = longest.at(1, 0, 0);
    const turn = Math.atan2(tz - oz, tx - ox);
    const fits = (dx, dz) => [[1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]].every(([u, v]) => containsPoint(item, [x + dx + u, z + dz + v]));
    const c = Math.cos(turn), si = Math.sin(turn), at = (u, v) => [x + u * c - v * si, z + u * si + v * c];
    const open = (u, v) => [[1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1]].every(([du, dv]) => containsPoint(item, at(u + du, v + dv)));
    if (seed % 5 && fits(0, 0)) {
      const wide = 3 + seed % 3 * .5;
      box(batches.hut, x, z, wide, 2.8, turn, roofY - .1, roofY + 2.35);
      // The stair head has a flat slab that sticks out and a steel door.
      box(batches.ledge, x, z, wide + .5, 3.3, turn, roofY + 2.35, roofY + 2.55);
      box(batches.door, ...at(wide * .22, 1.4), .95, .1, turn, roofY, roofY + 2);
    }
    const side = [4.2, 0];
    if (seed % 3 && open(...side)) {
      const [tx, tz] = at(...side);
      box(batches.ledge, tx, tz, 1.9, 1.9, turn, roofY, roofY + .35);
      tank(batches.tank, tx, tz, .95, roofY + .35, roofY + 1.95);
    }
    // What people keep on their roofs: planters, a tarpaulin, solar panels, an aerial and the pipes between them.
    const thing = (seed >>> 9) % 5, corner = [1.5, 4.6];
    if (thing === 0 && open(...corner)) for (let row = 0; row < 3; row++) {
      box(batches.pot, ...at(corner[0], corner[1] - 1 + row * .8), 2.1, .42, turn, roofY, roofY + .34);
      box(batches.leaf, ...at(corner[0], corner[1] - 1 + row * .8), 1.9, .34, turn, roofY + .3, roofY + .72 + row * .12);
    }
    if (thing === 1 && open(...corner)) box(batches.tarp, ...at(...corner), 2.6, 1.7, turn, roofY, roofY + .9);
    if (thing === 2) for (let panel = 0; panel < 4; panel++) if (open(-1.6 + panel * 1.7, 4.4)) {
      const [px, pz] = at(-1.6 + panel * 1.7, 4.4), y = roofY + .5, along = [c * .78, si * .78], up = [-si * .85, c * .85];
      const spots = [[-1, -1, 0], [1, -1, 0], [1, 1, .75], [-1, 1, .75]].map(([u, v, lift]) => [px + along[0] * u + up[0] * v, y + lift, pz + along[1] * u + up[1] * v]);
      for (const order of [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]]) batches.solar.triangle(...order.map(index => spots[index]));
    }
    if (thing > 2 && open(2.6, -3.2)) {
      box(batches.unit, ...at(2.6, -3.2), .05, .05, turn, roofY, roofY + 2.6);
      for (const height of [1.9, 2.2, 2.5]) box(batches.unit, ...at(2.6, -3.2), 1.1, .03, turn, roofY + height, roofY + height + .03);
    }
    if (open(-2.4, 2.8)) box(batches.unit, ...at(-2.4, 2.8), .12, 4.2, turn, roofY + .06, roofY + .18);
    // Condensers stand in a row behind the parapet, one for every few shops or floors.
    const units = Math.min(6, 1 + (seed >>> 4) % 3 + Math.floor((item.shops?.length ?? 0) / 4));
    for (let unit = 0; unit < units; unit++) {
      const spot = [-4.2 - unit % 2 * 1.15, (unit >> 1) * 1.5 - 1.2];
      if (open(...spot)) box(batches.unit, ...at(...spot), .92, .38, turn, roofY + .12, roofY + .98);
    }
  }
  const mesh = addBatch(group, trims, new THREE.MeshStandardMaterial({ name: 'Building trims', vertexColors: true, roughness: .86 }), { cast: true });
  if (mesh) mesh.name = 'Building trims';
}

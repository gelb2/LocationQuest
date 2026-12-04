import * as THREE from 'three';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { hashId } from '../mapped/spatial.js';
import { tiledRoof } from './buildings.js';
import { PaintedBatch, addBatch } from './geometry.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';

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

/** Parapets and what stands on the roofs. */
export function assembleBuildingDetails(group, data, replaced) {
  const trims = new PaintedBatch();
  const batches = { ledge: trims.in('#b5b0a3'), door: trims.in('#6b6860'), hut: trims.in('#b9aa95'), tank: trims.in('#c9a53c'), unit: trims.in('#c4c7c4') };
  for (const item of data.structures.buildings) {
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM;
    const tiled = Boolean(tiledRoof(item));
    let longest;
    for (let index = 1; index < item.ring.length; index++) {
      const wall = wallFrame(item.ring[index - 1], item.ring[index]);
      if (wall.length < .6) continue;
      if (!longest || wall.length > longest.length) longest = wall;
      if (!tiled) relief(batches.ledge, wall, 0, wall.length, roofY - .18, roofY + .72, -.22, .10);
      else relief(batches.ledge, wall, 0, wall.length, roofY - .12, roofY + .06, -.1, .38);
    }
    const [x, z] = item.point;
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

import * as THREE from 'three';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { hashId } from '../mapped/spatial.js';
import { tiledRoof } from './buildings.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { roadIsFootpath } from './road-edges.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';

const signCell = { width: 176, height: 32, columns: 23, rows: 64 };
const boards = [['#f4f1e6', '#1e5a3a'], ['#a63a2c', '#fbf0d8'], ['#33363c', '#f2e3d2'], ['#e0a526', '#3d2413'], ['#23518f', '#f1f4f8'],
  ['#2d7f9a', '#eef7f8'], ['#eceae2', '#9b2c24'], ['#2f7d4f', '#fdf6d6'], ['#55606a', '#f6e6a0'], ['#f7f5ee', '#27406b']];

/** Every sign carries the registered name of a shop in that building. */
function signMaterial(names, compact) {
  const ratio = compact ? .5 : 1, canvas = document.createElement('canvas');
  canvas.width = 4096 * ratio;
  canvas.height = 2048 * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 23px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  for (const [name, index] of names) {
    const [board, ink] = boards[hashId(name) % boards.length];
    const x = index % signCell.columns * signCell.width, y = Math.floor(index / signCell.columns) * signCell.height;
    ctx.fillStyle = board;
    ctx.fillRect(x, y, signCell.width, signCell.height);
    ctx.fillStyle = ink;
    ctx.fillText(name, x + signCell.width / 2, y + 17, signCell.width - 12);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ name: 'Shop signs', map, roughness: .62, emissiveMap: map, emissive: '#fff', emissiveIntensity: 0 });
}

function signUv(index) {
  const column = index % signCell.columns, row = Math.floor(index / signCell.columns);
  const left = (column + .01) * signCell.width / 4096, right = (column + .99) * signCell.width / 4096;
  const top = 1 - (row + .05) * signCell.height / 2048, bottom = 1 - (row + .95) * signCell.height / 2048;
  return [[right, bottom], [left, bottom], [left, top], [right, top]];
}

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

export function assembleBuildingDetails(group, data, ground, replaced, compact) {
  const names = new Map();
  const signOf = name => {
    if (!names.has(name) && names.size < signCell.columns * signCell.rows) names.set(name, names.size);
    return names.get(name);
  };
  const batches = { ledge: new GeometryBatch(), glass: new GeometryBatch(), frame: new GeometryBatch(), sign: new GeometryBatch(),
    hut: new GeometryBatch(), tank: new GeometryBatch(), unit: new GeometryBatch() };
  const roads = data.mobility.roads.filter(road => !roadIsFootpath(road)).map(road => {
    const xs = road.ring.map(point => point[0]), zs = road.ring.map(point => point[1]);
    return { road, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
  });
  const onRoad = (x, z) => roads.some(({ road, west, east, north, south }) =>
    x >= west && x <= east && z >= north && z <= south && containsPoint(road, [x, z]));

  for (const item of data.structures.buildings) {
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM;
    const shops = item.shops ?? [];
    const tiled = Boolean(tiledRoof(item));
    let longest, fronts = 0;
    for (let index = 1; index < item.ring.length; index++) {
      const wall = wallFrame(item.ring[index - 1], item.ring[index]);
      if (wall.length < .6) continue;
      if (!longest || wall.length > longest.length) longest = wall;
      if (!tiled) relief(batches.ledge, wall, 0, wall.length, roofY - .18, roofY + .72, -.22, .10);
      else relief(batches.ledge, wall, 0, wall.length, roofY - .12, roofY + .06, -.1, .38);
      if (wall.length < 4.2 || !shops.length) continue;
      const [mx, , mz] = wall.at(wall.length / 2, 0, 0);
      if (![3, 6, 10, 14].some(reach => onRoad(...wall.at(wall.length / 2, 0, reach).filter((_, axis) => axis !== 1)))) continue;
      const floor = Math.max(ground(mx, mz), item.baseY - 1.2), bays = Math.max(1, Math.round(wall.length / 4.6));
      if (floor + 3.4 > roofY) continue;
      const width = wall.length / bays, street = shops.filter(([storey]) => storey === 1);
      face(batches.frame, wall, .12, wall.length - .12, floor - .4, floor + 2.75, .05);
      for (let bay = 0; bay < bays; bay++) {
        const left = bay * width, shop = street[(bay + fronts) % Math.max(street.length, bays)];
        for (let pane = 0; pane < 3; pane++) {
          face(batches.glass, wall, left + .22 + pane * (width - .4) / 3, left + .14 + (pane + 1) * (width - .4) / 3,
            floor + .28, floor + 2.6, .085);
        }
        const board = (name, low) => {
          const sign = signOf(name);
          if (sign === undefined) return;
          relief(batches.frame, wall, left + .14, left + width - .14, low, low + .8, 0, .24);
          face(batches.sign, wall, left + .18, left + width - .18, low + .04, low + .76, .262, signUv(sign));
        };
        if (shop) board(shop[1], floor + 2.75);
        for (let storey = 2; storey <= 5; storey++) {
          const upstairs = shops.filter(([level]) => level === storey)[bay + fronts];
          const low = floor + 2.75 + (storey - 1) * 3.2;
          if (upstairs && low + 1 < roofY) board(upstairs[1], low);
        }
      }
      fronts += bays;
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
      box(batches.frame, ...at(wide * .22, 1.4), .95, .1, turn, roofY, roofY + 2);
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
  const plain = (name, color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ name, color, roughness, metalness });
  const materials = { ledge: plain('Parapets', '#b5b0a3', .88), glass: plain('Shop glass', '#33484d', .22, .3),
    frame: plain('Shop frames', '#6b6860', .7), sign: signMaterial(names, compact), hut: plain('Roof stair heads', '#b9aa95', .9),
    tank: plain('Roof water tanks', '#c9a53c', .6), unit: plain('Roof units', '#c4c7c4', .55, .2) };
  for (const [name, batch] of Object.entries(batches)) {
    const mesh = addBatch(group, batch, materials[name], { cast: ['ledge', 'hut', 'tank'].includes(name) });
    if (mesh) mesh.name = materials[name].name;
    else materials[name].dispose();
  }
  return dusk => {
    materials.sign.emissiveIntensity = dusk ? .55 : 0;
    materials.glass.emissive.set(dusk ? '#7d5a33' : '#000');
  };
}

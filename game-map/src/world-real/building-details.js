import * as THREE from 'three';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { roadIsFootpath } from './road-edges.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';

// Generic trades only. The signs do not name the businesses in these buildings.
const trades = [
  ['약국', '#f4f1e6', '#1e7a46'], ['식당', '#a63a2c', '#fbf0d8'], ['미용실', '#33363c', '#f2d9c8'], ['분식', '#e0a526', '#4a2a16'],
  ['부동산', '#23518f', '#f1f4f8'], ['세탁소', '#2d7f9a', '#eef7f8'], ['카페', '#4b382a', '#efe1c6'], ['슈퍼', '#2f7d4f', '#fdf6d6'],
  ['문구', '#c8553a', '#fff6e8'], ['안경', '#eceae2', '#27406b'], ['철물', '#55606a', '#f3d04e'], ['치킨', '#c23b22', '#ffe6a8'],
];

function signMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64 * trades.length;
  const ctx = canvas.getContext('2d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 42px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  for (const [index, [label, board, ink]] of trades.entries()) {
    ctx.fillStyle = board;
    ctx.fillRect(0, index * 64, 256, 64);
    ctx.fillStyle = ink;
    ctx.fillText(label, 128, index * 64 + 34);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ name: 'Shop signs', map, roughness: .62 });
}

function signUv(index) {
  const top = 1 - (index + .04) / trades.length, bottom = 1 - (index + .96) / trades.length;
  return [[1, bottom], [0, bottom], [0, top], [1, top]];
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

export function assembleBuildingDetails(group, data, ground, replaced) {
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
    let longest;
    for (let index = 1; index < item.ring.length; index++) {
      const wall = wallFrame(item.ring[index - 1], item.ring[index]);
      if (wall.length < .6) continue;
      if (!longest || wall.length > longest.length) longest = wall;
      relief(batches.ledge, wall, 0, wall.length, roofY - .18, roofY + .72, -.22, .10);
      if (wall.length < 5 || item.heightM > 26) continue;
      const [mx, , mz] = wall.at(wall.length / 2, 0, 0);
      if (![4, 8, 12].some(reach => onRoad(...wall.at(wall.length / 2, 0, reach).filter((_, axis) => axis !== 1)))) continue;
      const floor = Math.max(ground(mx, mz), item.baseY - 1.2), bays = Math.max(1, Math.round(wall.length / 4.6));
      if (floor + 3.7 > roofY) continue;
      const width = wall.length / bays;
      face(batches.frame, wall, .12, wall.length - .12, floor - .4, floor + 2.75, .05);
      for (let bay = 0; bay < bays; bay++) {
        const left = bay * width, trade = (seed + bay * 5 + index * 3) % trades.length;
        for (let pane = 0; pane < 3; pane++) {
          face(batches.glass, wall, left + .22 + pane * (width - .4) / 3, left + .14 + (pane + 1) * (width - .4) / 3,
            floor + .28, floor + 2.6, .085);
        }
        relief(batches.frame, wall, left + .14, left + width - .14, floor + 2.75, floor + 3.6, 0, .24);
        face(batches.sign, wall, left + .18, left + width - .18, floor + 2.80, floor + 3.56, .262, signUv(trade));
      }
    }
    const [x, z] = item.point;
    if (!longest || longest.length < 8 || item.heightM > 40 || !containsPoint(item, item.point)) continue;
    const [ox, , oz] = longest.at(0, 0, 0), [tx, , tz] = longest.at(1, 0, 0);
    const turn = Math.atan2(tz - oz, tx - ox);
    const fits = (dx, dz) => [[1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]].every(([u, v]) => containsPoint(item, [x + dx + u, z + dz + v]));
    if (seed % 5 && fits(0, 0)) box(batches.hut, x, z, 3 + seed % 3 * .5, 2.8, turn, roofY - .1, roofY + 2.5);
    const side = [Math.cos(turn) * 4.2, Math.sin(turn) * 4.2];
    if (seed % 3 && fits(...side)) box(batches.tank, x + side[0], z + side[1], 1.7, 1.7, turn + .4, roofY + .3, roofY + 1.9);
    if (seed % 2 && fits(-side[0], -side[1])) box(batches.unit, x - side[0], z - side[1], 2.1, .85, turn, roofY + .1, roofY + 1.1);
  }
  const plain = (name, color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ name, color, roughness, metalness });
  const materials = { ledge: plain('Parapets', '#b5b0a3', .88), glass: plain('Shop glass', '#33484d', .22, .3),
    frame: plain('Shop frames', '#6b6860', .7), sign: signMaterial(), hut: plain('Roof stair heads', '#b9aa95', .9),
    tank: plain('Roof water tanks', '#c9a53c', .6), unit: plain('Roof units', '#c4c7c4', .55, .2) };
  for (const [name, batch] of Object.entries(batches)) {
    const mesh = addBatch(group, batch, materials[name], { cast: ['ledge', 'hut', 'tank'].includes(name) });
    if (mesh) mesh.name = materials[name].name;
    else materials[name].dispose();
  }
}

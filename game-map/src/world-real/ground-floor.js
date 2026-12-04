import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { hashId } from '../mapped/spatial.js';
import { GeometryBatch, PaintedBatch, addBatch } from './geometry.js';
import { interiorMaterial, roomKinds } from './shop-interior.js';
import { face, relief, wallFrame } from './street-buildings/exterior-geometry.js';

const signCell = { width: 176, height: 32, columns: 23, rows: 64 };
const boards = [['#f4f1e6', '#1e5a3a'], ['#a63a2c', '#fbf0d8'], ['#33363c', '#f2e3d2'], ['#e0a526', '#3d2413'], ['#23518f', '#f1f4f8'],
  ['#2d7f9a', '#eef7f8'], ['#eceae2', '#9b2c24'], ['#2f7d4f', '#fdf6d6'], ['#55606a', '#f6e6a0'], ['#f7f5ee', '#27406b']];
const business = /근린|판매|업무|의료|숙박|위락|문화|운동|자동차/;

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

/** Cloth in the two colours of a sign board. */
function awning(trims, wall, from, to, height, seed) {
  const cloth = boards[seed % boards.length].map(ink => trims.in(ink)), count = Math.max(2, Math.round((to - from) / .42));
  for (let stripe = 0; stripe < count; stripe++) {
    const [left, right] = [stripe, stripe + 1].map(step => from + (to - from) * step / count);
    const [a, b, c, d, e, f] = [wall.at(left, height, .26), wall.at(right, height, .26), wall.at(left, height - .42, 1.12), wall.at(right, height - .42, 1.12), wall.at(left, height - .62, 1.12), wall.at(right, height - .62, 1.12)];
    for (const triangle of [[a, c, b], [b, c, d], [c, e, d], [d, e, f]]) cloth[stripe % 2].triangle(...triangle);
  }
}

/** The walls that look onto a street: a short step out of them reaches a recorded street before another building. */
function streetWalls(item, street, built) {
  const walls = [];
  for (let index = 1; index < item.ring.length; index++) {
    const wall = wallFrame(item.ring[index - 1], item.ring[index]);
    if (wall.length < 2.6) continue;
    for (const reach of [.8, 2, 3.5, 5.5, 8]) {
      const [x, , z] = wall.at(wall.length / 2, 0, reach);
      if (built(x, z)) break;
      if (!street(x, z)) continue;
      walls.push({ wall, reach });
      break;
    }
  }
  return walls.sort((a, b) => b.wall.length - a.wall.length);
}

/** Kept apart from the assembly, so the parts it collected can be released. */
const shopLights = ({ sign, glass }) => dusk => {
  sign.emissiveIntensity = dusk ? .55 : 0;
  glass.userData.dusk.value = dusk ? 1 : 0;
};

/** Shop fronts, doors, steps, awnings and signs at street level. The register gives the use and the shop names; the parts are drawn. */
export function assembleGroundFloors(group, data, ground, replaced, compact) {
  const names = new Map();
  const signOf = name => {
    if (!names.has(name) && names.size < signCell.columns * signCell.rows) names.set(name, names.size);
    return names.get(name);
  };
  const trims = new PaintedBatch(), batches = { glass: new GeometryBatch(), sign: new GeometryBatch(), frame: trims.in('#4d5254'), pier: trims.in('#918b80'), door: trims.in('#5b4a3f'), step: trims.in('#8f8c84') };
  const rooms = [];
  const buildings = data.structures.buildings, built = areaIndex(buildings);
  const street = areaIndex([...data.street.roadSurfaces, ...data.street.parkingLots, ...data.mobility.roads.filter(road => !road.recorded)]);

  const pane = (wall, from, to, low, high, floor, left, width, seed, kind) => {
    face(batches.glass, wall, from, to, low, high, .085, [[from - left, low - floor], [to - left, low - floor], [to - left, high - floor], [from - left, high - floor]]);
    for (let corner = 0; corner < 6; corner++) rooms.push(seed % 997, width, kind);
  };
  const entrance = (wall, middle, floor, seed, glazed) => {
    const half = glazed ? .95 : .62;
    relief(batches.pier, wall, middle - half - .28, middle + half + .28, floor - .3, floor + 2.75, 0, .07);
    if (glazed) pane(wall, middle - half, middle + half, floor + .06, floor + 2.3, floor, middle - half, half * 2, seed, roomKinds.hall);
    else face(batches.door, wall, middle - half + .1, middle + half - .1, floor + .06, floor + 2.15, .09);
    relief(batches.frame, wall, middle - half, middle - half + .07, floor, floor + 2.36, .1, .2);
    relief(batches.frame, wall, middle + half - .07, middle + half, floor, floor + 2.36, .1, .2);
    if (glazed) relief(batches.frame, wall, middle - .035, middle + .035, floor, floor + 2.36, .1, .18);
    relief(batches.step, wall, middle - half - .3, middle + half + .3, floor + 2.5, floor + 2.62, 0, .95);
    relief(batches.step, wall, middle - half, middle + half, floor - .3, floor + .16, 0, .42);
    relief(batches.step, wall, middle - half, middle + half, floor - .3, floor + .07, .42, .74);
  };

  for (const item of buildings) {
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM, shops = item.shops ?? [];
    const fronts = streetWalls(item, street, built);
    if (!fronts.length || item.heightM < 2.6) continue;
    const trading = shops.length > 0 || business.test(item.use ?? '') || ['retail', 'commercial'].includes(item.role);
    const levelOf = wall => Math.max(...[.1, .5, .9].map(part => wall.at(wall.length * part, 0, .3)).map(([x, , z]) => ground(x, z)), item.baseY - 1.2);
    if (!trading) {
      const { wall } = fronts[0], floor = levelOf(wall);
      const raised = (item.floors ?? 1) >= 4 && (item.year ?? 0) >= 2002 && wall.length > 6;
      if (raised) {
        // Newer villas stand on pillars with parking behind them.
        const from = 2.6, count = Math.max(1, Math.round((wall.length - from - .3) / 2.7)), width = (wall.length - from - .3) / count;
        face(batches.pier, wall, .05, wall.length - .05, floor - .4, floor + 2.85, .04);
        pane(wall, from, wall.length - .3, floor, floor + 2.5, floor, from, wall.length - .3 - from, seed, roomKinds.parking);
        for (let post = 0; post <= count; post++) relief(batches.pier, wall, from + post * width - .2, from + post * width + .2, floor - .3, floor + 2.6, 0, .22);
        entrance(wall, 1.25, floor, seed, true);
      } else if (floor + 2.7 < roofY + 1) entrance(wall, Math.min(wall.length - 1.1, Math.max(1.1, wall.length * (.25 + seed % 50 / 100))), floor, seed, (item.floors ?? 1) > 2);
      continue;
    }
    const street1 = shops.filter(([storey]) => storey === 1);
    let shown = 0;
    for (const [side, { wall, reach }] of fronts.slice(0, 3).entries()) {
      const floor = levelOf(wall), first = (item.floors ?? 1) > 1 && side === 0 && wall.length > 7 ? 2.3 : 0;
      if (floor + 3.1 > roofY + .4) continue;
      const span = wall.length - first, bays = Math.max(1, Math.round(span / 4.5)), width = span / bays;
      face(batches.pier, wall, .03, wall.length - .03, floor - .5, floor + 2.95, .045);
      if (first) entrance(wall, first / 2, floor, seed, true);
      for (let bay = 0; bay < bays; bay++) {
        const left = first + bay * width, key = seed + shown * 37, shop = street1[(shown++) % Math.max(street1.length, 1)];
        const from = left + .24, to = left + width - .24, door = key % 3, pitch = (to - from) / 3;
        pane(wall, from, to, floor + .12, floor + 2.62, floor, from, to - from, key, roomKinds.shop);
        relief(batches.pier, wall, left - .02, left + .24, floor - .4, floor + 2.95, 0, .17);
        relief(batches.pier, wall, left + width - .24, left + width + .02, floor - .4, floor + 2.95, 0, .17);
        for (let mullion = 0; mullion <= 3; mullion++) relief(batches.frame, wall, from + mullion * pitch - .035, from + mullion * pitch + .035, floor, floor + 2.66, .06, .15);
        relief(batches.frame, wall, from, to, floor + 2.12, floor + 2.18, .06, .14);
        // Low panels beside the door, a threshold under it and its handle.
        for (let part = 0; part < 3; part++) if (part !== door) relief(batches.frame, wall, from + part * pitch, from + (part + 1) * pitch, floor - .3, floor + .42, .05, .13);
        relief(batches.step, wall, from + door * pitch - .1, from + (door + 1) * pitch + .1, floor - .3, floor + .10, 0, .42);
        relief(batches.frame, wall, from + (door + .8) * pitch, from + (door + .8) * pitch + .04, floor + .85, floor + 1.45, .15, .2);
        const board = (name, low) => {
          const sign = signOf(name);
          if (sign === undefined) return;
          relief(batches.frame, wall, left + .10, left + width - .10, low, low + .8, 0, .24);
          face(batches.sign, wall, left + .14, left + width - .14, low + .04, low + .76, .262, signUv(sign));
        };
        if (shop && shown <= Math.max(street1.length, bays)) board(shop[1], floor + 2.78);
        else relief(batches.frame, wall, left + .10, left + width - .10, floor + 2.78, floor + 3.34, 0, .2);
        if (key % 5 < 2 && reach < 6) awning(trims, wall, left + .2, left + width - .2, floor + 2.76, key >>> 3);
        for (let storey = 2; storey <= 5; storey++) {
          const upstairs = side ? undefined : shops.filter(([level]) => level === storey)[bay];
          const low = floor + 2.78 + (storey - 1) * 3.2;
          if (upstairs && low + 1 < roofY) board(upstairs[1], low);
        }
      }
    }
  }
  const materials = { trim: new THREE.MeshStandardMaterial({ name: 'Shop trims', vertexColors: true, roughness: .78, side: THREE.DoubleSide }), glass: interiorMaterial(), sign: signMaterial(names, compact) };
  for (const [name, batch] of [['trim', trims], ['glass', batches.glass], ['sign', batches.sign]]) {
    const mesh = addBatch(group, batch, materials[name], { cast: name === 'trim' });
    if (!mesh) { materials[name].dispose(); continue; }
    mesh.name = materials[name].name;
    if (name === 'glass') mesh.geometry.setAttribute('room', new THREE.Float32BufferAttribute(rooms, 3));
  }
  return shopLights(materials);
}

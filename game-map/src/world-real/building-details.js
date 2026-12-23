import * as THREE from 'three';
import { drain } from './steps.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { hashId, isTower } from '../mapped/spatial.js';
import { paletteOf } from './factory/exterior.js';
import { drawHanokEaves, hanokEave } from './factory/hanok-eaves.js';
import { gable, lowHome } from './residential-roofs.js';
import { homeFixtures, placeRoof, roofLists } from './roof-props.js';
import { tiledRoof } from './buildings.js';
import { PaintedBatch, addBatch, ownership } from './geometry.js';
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

/** 인스턴스 묶음이 없는 곳(전투에서 떼어 낸 건물)의 저층 주택 옥상. 자리는 homeFixtures, 치수와 색은 roof-props 의 모형과 같다. */
function homeBoxes(trims, item, longest, seed) {
  const y = item.baseY + item.heightM, wall = trims.in('#b3ab9e'), cap = trims.in('#dfdace');
  for (let i = 1; i < item.ring.length; i++) {
    const edge = wallFrame(item.ring[i - 1], item.ring[i]);
    if (edge.length < .1) continue;
    relief(wall, edge, 0, edge.length, y, y + .69, -.08, .08, false);
    relief(cap, edge, 0, edge.length, y + .69, y + .78, -.11, .11);
  }
  homeFixtures(item, longest, seed, (kind, x, z, angle) => {
    // 인스턴스의 x 축은 (sin, -cos), z 축은 (cos, sin) 이다.
    const c = Math.sin(angle), s = -Math.cos(angle), turn = Math.atan2(s, c);
    const put = (color, u, v, w, d, low, high) => box(trims.in(color), x + u * c - v * s, z + u * s + v * c, w, d, turn, y + low, y + high);
    if (kind === 'stair') {
      put('#c0b3a3', 0, 0, 3, 2.4, 0, 2.25);
      put('#dad7cf', 0, 0, 3.32, 2.7, 2.25, 2.43);
      put('#626768', .45, 1.2, .94, .08, 0, 2);
    } else if (kind === 'cistern') {
      put('#aaa79e', 0, 0, 1.8, 1.8, 0, .25);
      tank(trims.in('#c49b58'), x, z, .84, y + .25, y + 1.7);
      tank(trims.in('#b5a17a'), x, z, .35, y + 1.7, y + 1.86);
    } else {
      put('#dedbd1', 0, 0, 1, .52, 0, .83);
      put('#535a60', -.1, .27, .62, .04, .11, .73);
    }
  });
}

/** 저층 주택 한 채가 인스턴스로 놓는 옥상 물건(조각 안 좌표). 그 밖의 건물은 아무것도 주지 않는다. */
export function homeRoofLists(item) {
  if (item.settings?.roof?.shape && item.settings.roof.shape !== 'flat' || gable(item) || tiledRoof(item) || !lowHome(item)) return;
  const longest = longestWall(item);
  if (!longest) return;
  const lists = roofLists();
  placeRoof(lists, item, longest, hashId(item.id));
  for (const kind in lists) lists[kind] = new Float32Array(lists[kind]);
  return lists;
}

function longestWall(item) {
  let longest;
  for (let index = 1; index < item.ring.length; index++) {
    const wall = wallFrame(item.ring[index - 1], item.ring[index]);
    if (wall.length >= .6 && (!longest || wall.length > longest.length)) longest = wall;
  }
  return longest;
}

/** Gas pipes up the walls. Condensers, hoods and guards hang on the windows as instanced props ([wall props](facade-props.js)). */
function wallServices(batches, item, seed, roofY, faced) {
  for (let index = 1; index < item.ring.length; index++) {
    const wall = wallFrame(item.ring[index - 1], item.ring[index]), key = hashId(item.id + index);
    if (wall.length < 5 || faced(wall)) continue;
    if (key % 3 === 0) relief(batches.pipe, wall, .34, .39, item.baseY, roofY - .6, 0, .07);
  }
}

const _tmpCoping = new THREE.Color(), copingTint = new THREE.Color('#b9b5aa');

/** Parapets, pipes and what stands on the roofs. */
export const assembleBuildingDetails = (...args) => drain(buildingDetailSteps(...args));

/** Roof furniture and wall services, one building a step. */
export function* buildingDetailSteps(group, data, replaced, faced, roofs) {
  const trims = new PaintedBatch({ textured: false });
  const copings = new Map(), copingFor = ({ facade }) => copings.get(facade) ?? (copings.set(facade, trims.in('#' + _tmpCoping.set(0xffffff).set(facade).lerp(copingTint, .45).getHexString())), copings.get(facade));
  const batches = { ledge: trims.in('#aaa69b'), door: trims.in('#6b6860'), hut: trims.in('#b9aa95'), tank: trims.in('#c9a53c'), unit: trims.in('#c4c7c4'), pot: trims.in('#8a5a41'), leaf: trims.in('#5d7c3d'), tarp: trims.in('#2c5f9e'), solar: trims.in('#1c2740'), pipe: trims.in('#c8a02c'), fan: trims.in('#4b5052') };
  for (const item of data.structures.buildings) {
    yield;
    ownership.id = item.id;
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM;
    // 설정의 지붕이 평지붕이 아니면(맞배·모임·한옥·돔 …) 지붕 위에 계단실·물탱크를 얹지 않는다.
    const sloped = Boolean(item.settings?.roof?.shape && item.settings.roof.shape !== 'flat'), tiled = Boolean(sloped || gable(item) || tiledRoof(item)), home = !tiled && lowHome(item);
    // 한옥(설정의 지붕이 hanok)은 처마를 0.9~1.2 m 빼고 서까래와 기와 골을 낸다.
    if (hanokEave(item)) drawHanokEaves(trims, item, roofY);
    const longest = longestWall(item);
    for (let index = 1; !home && index < item.ring.length; index++) {
      const wall = wallFrame(item.ring[index - 1], item.ring[index]);
      if (wall.length < .6) continue;
      // 설정이 있는 건물의 난간벽은 벽 마감 그대로 buildings.js가 벽과 함께 올린다. 여기서는 갓돌만 얹는다.
      const parapet = item.settings?.facade ? Math.min(item.settings.roof?.parapetM ?? .9, Math.max(.45, item.heightM * .12)) : .84;
      if (!tiled && !item.settings?.facade) relief(copingFor(paletteOf(item)), wall, 0, wall.length, roofY - .18, roofY + .84, -.16, .06);
      if (!tiled && wall.length > 1.2) relief(batches.ledge, wall, 0, wall.length, roofY + parapet, roofY + parapet + .06, -.20, .10);
      else relief(batches.ledge, wall, 0, wall.length, roofY - .12, roofY + .06, -.1, .38);
    }
    if (longest && item.heightM > 4.5) wallServices(batches, item, seed, roofY, faced);
    if (home && longest) {
      if (roofs) placeRoof(roofs, item, longest, seed);
      else homeBoxes(trims, item, longest, seed);
      continue;
    }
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
    const c = Math.cos(turn), si = Math.sin(turn), at = (u, v) => [x + u * c - v * si, z + u * si + v * c];
    const open = (u, v) => [[1.1, 1.1], [-1.1, 1.1], [1.1, -1.1], [-1.1, -1.1]].every(([du, dv]) => containsPoint(item, at(u + du, v + dv)));
    const wide = stairWidth(item, seed);
    if (wide) {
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
  const prepared = group.addCutBatch && group.cutTrims;
  if (prepared) for (let i = 0; i < 4; i++) Math.random(); // 원 재질 UUID와 같은 난수 순서
  const mesh = addBatch(group, trims, prepared || new THREE.MeshStandardMaterial({ name: 'Building trims', vertexColors: true, roughness: .86 }), { cast: true });
  if (mesh) mesh.name = 'Building trims';
}

function stairWidth(item, seed) {
  const [x, z] = item.point;
  return seed % 5 && [[1.6, 1.6], [-1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]]
    .every(([u, v]) => containsPoint(item, [x + u, z + v])) ? 3 + seed % 3 * .5 : 0;
}

// The wide camera sees the silhouettes of lift and stair housings and water tanks.
// One instanced box mesh per tile replaces the detailed props until the camera comes down.
export function* roofSkylineSteps(buildings, replaced) {
  const units = [];
  for (let i = 0; i < buildings.length; i++) {
    if (i && i % 100 === 0) yield;
    const item = buildings[i];
    if (replaced.has(item.id) || item.roof === 'hanok' || (item.settings?.roof?.shape && item.settings.roof.shape !== 'flat') || gable(item) || tiledRoof(item)) continue;
    let longest;
    for (let j = 1; j < item.ring.length; j++) {
      const wall = wallFrame(item.ring[j - 1], item.ring[j]);
      if (wall.length >= .6 && (!longest || wall.length > longest.length)) longest = wall;
    }
    if (!longest) continue;
    const [x, z] = item.point, seed = hashId(item.id), y = item.baseY + item.heightM;
    if (lowHome(item)) {
      homeFixtures(item, longest, seed, (kind, u, v, angle) => {
        if (kind === 'stair') units.push([u, y, v, Math.PI / 2 - angle, 3.32, 2.43, 2.7, 0xdad7cf]);
        if (kind === 'cistern') units.push([u, y, v, Math.PI / 2 - angle, 1.76, 1.86, 1.76, 0xc49b58]);
      });
      continue;
    }
    if (!containsPoint(item, item.point)) continue;
    const [a, , b] = longest.at(0, 0), [u, , v] = longest.at(1, 0), angle = Math.atan2(b - v, u - a);
    if (isTower(item)) units.push([x, y, z, angle, 7.2, 4.75, 5.4, 0xbbb9b2]);
    else if (longest.length >= 8 && item.heightM <= 40) {
      const wide = stairWidth(item, seed);
      if (wide) units.push([x, y, z, angle, wide + .5, 2.55, 3.3, 0xc5bbaa]);
    }
  }
  if (!units.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ roughness: .86 }), units.length);
  mesh.name = 'Roof skyline';
  mesh.castShadow = mesh.receiveShadow = true;
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), color = new THREE.Color();
  for (let i = 0; i < units.length; i++) {
    const [x, y, z, angle, w, h, d, tint] = units[i];
    mesh.setMatrixAt(i, matrix.makeRotationY(angle).scale(scale.set(w, h, d)).setPosition(x, y + h / 2, z));
    mesh.setColorAt(i, color.setHex(tint));
  }
  return mesh;
}

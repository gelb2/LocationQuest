import * as THREE from 'three';
import { drain } from './steps.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { storeys } from '../mapped/facade-grid.js';
import { hashId, isTower } from '../mapped/spatial.js';
import { drawHanokEaves, hanokEave } from './factory/hanok-eaves.js';
import { gable, lowHome, tiledRoof } from '../mapped/roof-forms.js';
import { homeFixtures, placeRoof, propModels, roofLists, roofShapes, roundWidths } from './roof-props.js';
import { planRoof, ringArea, roofTints, unitCount, wallColor, wallTint } from './roof-plan.js';
import { solidOf } from './prop-cells.js';
import { coverStep } from './prop-sets.js';
import { PaintedBatch, addBatch, ownership } from './geometry.js';
import { detailLayer } from './detail-range.js';
import { patchMaterial } from './lod.js';
import { touch } from './picture-size.js';
import { staged } from './stage-paint.js';
import { keepThin, markLedge } from './thin-parts.js';
import { farColour } from './wall-far.js';
import { packSteps } from './part-spans.js';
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

const _shade = new THREE.Color();
/** 옥상 물건 하나를 합친 도형으로 짓는다. 자리와 방향은 인스턴스와 같다: x 축은 (sin, -cos), z 축은 (cos, sin). */
function fixtureBoxes(trims, kind, x, y, z, angle, sx = 1, sy = 1, tint = 0) {
  const c = Math.sin(angle), s = -Math.cos(angle), turn = Math.atan2(s, c), { boxes, drums = [] } = roofShapes[kind];
  const paint = color => trims.in(_shade.set(0xffffff).set(color).multiply(roofTints[tint]));
  for (const [w, h, d, u, middle, v, color] of boxes) box(paint(color), x + u * sx * c - v * s, z + u * sx * s + v * c, w * sx, d, turn, y + (middle - h / 2) * sy, y + (middle + h / 2) * sy);
  for (const [radius, h, middle, color] of drums) tank(paint(color), x, z, radius, y + (middle - h / 2) * sy, y + (middle + h / 2) * sy);
}

/** 인스턴스 묶음이 없는 곳(전투에서 떼어 낸 건물)의 저층 주택 옥상. */
function homeBoxes(trims, item, seed) {
  const y = item.baseY + item.heightM, tint = roofTints[wallTint(item)], wall = trims.in(_shade.copy(tint)), cap = trims.in(_shade.set('#e4e4e4').multiply(tint));
  for (let i = 1; i < item.ring.length; i++) {
    const edge = wallFrame(item.ring[i - 1], item.ring[i]);
    if (edge.length < .1) continue;
    relief(wall, edge, 0, edge.length, y, y + .69, -.08, .08, false);
    relief(cap, edge, 0, edge.length, y + .69, y + .78, -.11, .11);
  }
  homeFixtures(item, seed, (kind, x, z, angle, sx, sy, lift, color) => fixtureBoxes(trims, kind, x, y + lift, z, angle, sx, sy, color));
}

/** 저층 주택이 아닌 건물의 승강기탑·계단실·물탱크·실외기·흡출기. `add(kind, x, z, angle, sx, sy, lift, tint)` 로 알리고 [놓은 자리](roof-plan.js)를 돌려준다. */
export function flatFixtures(item, seed, tiled, add, fill = true) {
  if (tiled && !isTower(item)) return;
  let placed = 0;
  const put = (kind, x, z, angle, sx = 1, sy = 1, lift = 0, tint = 0) => { placed++; add(kind, x, z, angle, sx, sy, lift, tint); };
  const plan = planRoof(item, seed, put, { fill });
  if (tiled || !plan.row) return;
  // 실외기는 계단실이 붙은 벽을 따라 난간 뒤에 줄지어 선다. 2005년 뒤에 지은 넓은 건물은 큰 실외기를 쓴다.
  if (item.heightM <= 40) {
    const large = plan.area > 400 && item.year >= 2005, wide = large ? 1.35 : 1;
    plan.row(unitCount(item, plan.area), large ? 1.7 : 1.35, .85, .6, (x, z, axis) => put('unit', x, z, Math.atan2(axis[0], -axis[1]), wide, large ? 1.8 : 1));
  }
  // `fill` 이 false 인 곳(장소 둘레 장면)은 합친 도형만 그려 빈 지붕을 더 채우지 않는다.
  if (!fill) return plan;
  // 좁거나 굽은 지붕에도 실외기 한 대는 놓는다.
  if (!placed && containsPoint(item, item.point)) put('unit', item.point[0], item.point[1], 0);
  plan.row((seed >>> 6) % 3, .9, 2.4, .25, (x, z, axis) => put('fan', x, z, Math.atan2(axis[0], -axis[1])));
  return plan;
}

const slopedRoof = item => Boolean(item.settings?.roof?.shape && item.settings.roof.shape !== 'flat');
/** 지붕이 기울었거나 기와를 얹은 건물. */
export const tiledOver = item => Boolean(slopedRoof(item) || gable(item) || tiledRoof(item));

/** 한 채가 인스턴스로 놓는 옥상 물건(조각 안 좌표). 놓는 것이 없으면 아무것도 주지 않는다. */
export function rooftopLists(item) {
  const longest = longestWall(item);
  if (!longest) return;
  const lists = roofLists(), seed = hashId(item.id), tiled = tiledOver(item);
  if (!tiled && lowHome(item)) placeRoof(lists, item, seed);
  else flatFixtures(item, seed, tiled, (kind, x, z, angle, sx, sy, lift, tint) => lists[kind].push(x, item.baseY + item.heightM + lift, z, angle, sx, sy, tint));
  if (Object.values(lists).every(list => !list.length)) return;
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

const copingTint = new THREE.Color('#b9b5aa');

/** Parapets, pipes and what stands on the roofs. */
export const assembleBuildingDetails = (...args) => drain(buildingDetailSteps(...args));

/** Roof furniture and wall services, one building a step. */
export function* buildingDetailSteps(group, data, replaced, faced, roofs, cover, thin = touch) {
  const trims = new PaintedBatch({ textured: false });
  // 갓돌은 건물마다 자기 벽 색을 따른다. 설정이 있는 건물은 화면에 보이는 벽 색 그대로고, 나머지는 돌색을 섞는다.
  const copings = new Map(), copingFor = item => {
    const color = wallColor(item);
    if (!item.settings?.facade) color.lerp(copingTint, .45);
    const key = color.getHex();
    if (!copings.has(key)) copings.set(key, trims.in(color));
    return copings.get(key);
  };
  const batches = { unit: trims.in('#c4c7c4'), pot: trims.in('#8a5a41'), leaf: trims.in('#5d7c3d'), tarp: trims.in('#2c5f9e'), solar: trims.in('#1c2740'), pipe: trims.in('#c8a02c'), fan: trims.in('#4b5052') };
  for (const item of data.structures.buildings) {
    yield;
    ownership.id = item.id;
    if (replaced.has(item.id)) continue;
    const seed = hashId(item.id), roofY = item.baseY + item.heightM;
    // 설정의 지붕이 평지붕이 아니면(맞배·모임·한옥·돔 …) 지붕 위에 계단실·물탱크를 얹지 않는다.
    const tiled = tiledOver(item), home = !tiled && lowHome(item);
    // 한옥(설정의 지붕이 hanok)은 처마를 0.9~1.2 m 빼고 서까래와 기와 골을 낸다.
    if (hanokEave(item)) drawHanokEaves(trims, item, roofY);
    const longest = longestWall(item), ledge = copingFor(item);
    for (let index = 1; !home && index < item.ring.length; index++) {
      const wall = wallFrame(item.ring[index - 1], item.ring[index]);
      if (wall.length < .6) continue;
      // 설정이 있는 건물의 난간벽은 벽 마감 그대로 buildings.js가 벽과 함께 올린다. 여기서는 갓돌만 얹는다.
      const parapet = item.settings?.facade ? Math.min(item.settings.roof?.parapetM ?? .9, Math.max(.45, item.heightM * .12)) : .84;
      if (!tiled && !item.settings?.facade) relief(ledge, wall, 0, wall.length, roofY - .18, roofY + .84, -.16, .06);
      const coping = !tiled && wall.length > 1.2, first = trims.positions.length / 3;
      if (coping) relief(ledge, wall, 0, wall.length, roofY + parapet, roofY + parapet + .06, -.20, .10);
      else relief(ledge, wall, 0, wall.length, roofY - .12, roofY + .06, -.1, .38);
      if (!thin) continue;
      const across = coping ? -.05 : .14, middle = wall.at(0, coping ? roofY + parapet + .03 : roofY - .03, across), beyond = wall.at(0, 0, across + 1);
      markLedge(trims, first, coping ? 'coping' : 'eave', [beyond[0] - middle[0], beyond[2] - middle[2]], middle);
    }
    // 돌림띠: 오래된 석조 건물과 종교 시설(설정의 trims.cornice)은 1층 위와 지붕 아래에 돌을 내밀어 두른다.
    if (item.settings?.trims?.cornice === true && !hanokEave(item)) {
      const stone = copingFor(item), { count, height } = storeys(item);
      for (let index = 1; index < item.ring.length; index++) {
        const wall = wallFrame(item.ring[index - 1], item.ring[index]);
        if (wall.length < 1.2) continue;
        if (count > 1 && !item.pilotis) relief(stone, wall, 0, wall.length, item.baseY + height, item.baseY + height + .22, -.05, .14, true, true, false);
        if (!tiled) relief(stone, wall, 0, wall.length, roofY - .5, roofY - .16, -.05, .3, true, true, false);
      }
    }
    if (longest && item.heightM > 4.5) wallServices(batches, item, seed, roofY, faced);
    // 가림 번호는 색 번호 위에 얹는다(facade-props.js).
    const placed = roofs && cover && Object.values(roofs).map(list => list.length);
    if (home && longest) {
      if (roofs) placeRoof(roofs, item, seed);
      else homeBoxes(trims, item, seed);
    }
    const plan = !home && longest ? flatFixtures(item, seed, tiled, roofs
      ? (kind, x, z, angle, sx, sy, lift, tint) => roofs[kind].push(x, roofY + lift, z, angle, sx, sy, tint)
      : (kind, x, z, angle, sx, sy, lift, tint) => fixtureBoxes(trims, kind, x, roofY + lift, z, angle, sx, sy, tint), roofs !== false) : undefined;
    if (placed) {
      let owner, kind = 0;
      for (const list of Object.values(roofs)) for (let at = placed[kind++]; at < list.length; at += 7) list[at + 6] += coverStep * (owner ??= cover(item.id));
    }
    if (plan && item.heightM <= 40 && longest.length >= 8) roofGoods(batches, item, plan, seed, roofY);
  }
  const prepared = group.addCutBatch && group.cutTrims;
  if (prepared) for (let i = 0; i < 4; i++) Math.random(); // 원 재질 UUID와 같은 난수 순서
  const paint = prepared || staged(new THREE.MeshStandardMaterial({ name: 'Building trims', vertexColors: true, roughness: .86 }), 'trim', farColour());
  const mesh = addBatch(group, trims, prepared || !thin ? paint : keepThin(paint, 'ledges'), { cast: true });
  if (mesh) mesh.name = 'Building trims';
}

/** 사람들이 옥상에 두는 것: 화분, 천막, 태양광 판, 안테나, 배관. 계단실과 실외기가 비워 둔 벽 쪽에 놓고, 넓은 옥상에는 여러 줄을 놓는다. */
function roofGoods(batches, item, { area, housing, row }, seed, roofY) {
  const props = item.settings?.roof?.props, garden = props?.includes('garden'), turnOf = axis => Math.atan2(axis[1], axis[0]);
  const thing = garden ? 0 : props?.includes('solar') ? 2 : (seed >>> 9) % 5, rows = garden ? 6 : 2;
  if (thing === 0) row(rows, 2.5, 1.5, 1.05, (x, z, axis) => {
    box(batches.pot, x, z, 2.1, .42, turnOf(axis), roofY, roofY + .34);
    box(batches.leaf, x, z, 1.9, .34, turnOf(axis), roofY + .3, roofY + .84);
  });
  if (thing === 1 && area < 400) row(1, 3, 1.6, 1.3, (x, z, axis) => box(batches.tarp, x, z, 2.6, 1.7, turnOf(axis), roofY, roofY + .9));
  if (thing === 2) row(props?.includes('solar') ? 10 : rows + 1, 1.7, 1.7, .85, (x, z, [c, s]) => {
    const y = roofY + .5, along = [c * .78, s * .78], up = [-s * .85, c * .85];
    const spots = [[-1, -1, 0], [1, -1, 0], [1, 1, .75], [-1, 1, .75]].map(([u, v, lift]) => [x + along[0] * u + up[0] * v, y + lift, z + along[1] * u + up[1] * v]);
    for (const order of [[0, 1, 2], [0, 2, 3], [0, 2, 1], [0, 3, 2]]) batches.solar.triangle(...order.map(index => spots[index]));
  });
  if (!housing) return;
  const { x, z, axis: [c, s], long, top } = housing, turn = turnOf(housing.axis);
  // 안테나는 계단실 지붕의 끝에 선다.
  if (thing > 2 && item.floors <= 5) {
    const [u, v] = [x - c * (long / 2 - .3), z - s * (long / 2 - .3)], y = roofY + top;
    box(batches.unit, u, v, .05, .05, turn, y, y + 2.6);
    for (const height of [2, 2.5]) box(batches.unit, u, v, 1.1, .03, turn, y + height, y + height + .03);
  }
  if (area < 200) return;
  // 배관은 넓은 옥상에서 계단실 옆면을 따라 바닥에 깔린다.
  const off = housing.deep / 2 + .15, [nx, nz] = housing.edge.n;
  box(batches.unit, x + nx * off, z + nz * off, long, .12, turn, roofY + .06, roofY + .18);
}

// The wide camera sees the silhouettes of lift and stair housings and water tanks.
// One mesh of plain boxes per tile replaces the detailed props until the camera comes down. Its boxes stand in 32m squares (part-spans.js), so only those in view and the sides that face the camera are sent.
// 위에서 볼 때만 서고, 원근 카메라에서는 옥상 물건 묶음이 그리는 거리 밖만 그린다. 땅에서 볼 때와 전투에서는 조각이 끈다(tile-world.js).

/** 옥상 물건 묶음이 고른 눈의 자리와, 그 자리에서 계단실·탑과 물탱크를 비켜 주는 거리(m). 거리 0은 모든 상자를 그린다. */
export const skylineEye = { value: new THREE.Vector3() }, skylineFrom = { value: new THREE.Vector2() };

/** 재질이 조각보다 오래 남으므로 조각의 자료를 붙들지 않게 밖에 둔다. `seat` 는 상자의 가운데 바닥이고 색의 넷째 값이 1보다 작으면 물탱크다. 상자를 통째로 감추거나 그린다. */
function nearSkyline(shader) {
  Object.assign(shader.uniforms, { skylineEye, skylineFrom });
  shader.vertexShader = 'uniform vec3 skylineEye;\nuniform vec2 skylineFrom;\nattribute vec3 seat;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  if (distance((modelMatrix * vec4(seat, 1.)).xyz, skylineEye) < (color.a < .75 ? skylineFrom.y : skylineFrom.x)) transformed = vec3(0.);`);
}

/** 상자 `units` 를 삼각형으로 짓는다. 지붕에 닿은 밑면은 뺀다. 전투에서는 건물마다 주인을 적어, 무너지면 다른 장식과 함께 그 건물의 상자만 지워진다. */
function* skylineBoxSteps(units, homes) {
  const plain = new THREE.BoxGeometry(), { position: at, normal: turned } = plain.attributes, under = 3, order = [];
  for (let i = 0; i < plain.index.count; i++) if (Math.floor(i / 6) !== under) order.push(plain.index.getX(i));
  const corners = order.length, count = units.length * corners, owners = [], color = new THREE.Color();
  const position = new Float32Array(count * 3), normal = new Int8Array(count * 4), paint = new Uint8Array(count * 4), seat = new Float32Array(count * 3);
  const build = (i, end) => { for (let v = i * corners; i < end; i++) {
    const [x, y, z, angle, w, h, d, tint, kind] = units[i], [r, g, b] = skylineTone(kind), c = Math.cos(angle), s = Math.sin(angle);
    color.copy(tint);
    if (owners.at(-1)?.[0] === homes[i]) owners.at(-1)[2] += corners;
    else owners.push([homes[i], v, corners]);
    for (const corner of order) {
      const px = at.getX(corner) * w, pz = at.getZ(corner) * d, nx = turned.getX(corner), nz = turned.getZ(corner);
      position[v * 3] = x + px * c + pz * s; position[v * 3 + 1] = y + (at.getY(corner) + .5) * h; position[v * 3 + 2] = z - px * s + pz * c;
      normal[v * 4] = Math.round((nx * c + nz * s) * 127); normal[v * 4 + 1] = turned.getY(corner) * 127; normal[v * 4 + 2] = Math.round((nz * c - nx * s) * 127);
      paint[v * 4] = Math.round(color.r * r * 255); paint[v * 4 + 1] = Math.round(color.g * g * 255); paint[v * 4 + 2] = Math.round(color.b * b * 255); paint[v * 4 + 3] = kind === 'cistern' ? 128 : 255;
      seat[v * 3] = x; seat[v * 3 + 1] = y; seat[v * 3 + 2] = z;
      v++;
    }
  } };
  for (let i = 0; i < units.length; i += 200) { build(i, Math.min(units.length, i + 200)); yield; }
  plain.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
  geometry.setAttribute('color', new THREE.BufferAttribute(paint, 4, true));
  geometry.setAttribute('seat', new THREE.BufferAttribute(seat, 3));
  if (ownership.on) geometry.userData.owners = owners;
  return geometry;
}

/** 먼 상자의 가로·높이·세로. 가까운 물건과 같은 자리에서 같은 배로 늘인다. */
const skylineSizes = { tower: [6.7, 4.75, 4.9], stair: [3.12, 2.43, 2.7], cistern: [roundWidths.cistern, 1.86, roundWidths.cistern] };
/** 벽 색에 곱하는 밝기. 옥상 물건 묶음의 상자와 같은 값이라 묶음에서 먼 상자로 넘어갈 때 색이 바뀌지 않는다. */
const tones = {}, skylineTone = kind => tones[kind] ??= solidOf(propModels[kind]()).tone;
/** 계단실과 승강기탑을 한 상자로 세울 때의 높이와 깊이. */
const joined = [3.4, 3.6];
export function* roofSkylineSteps(buildings, replaced) {
  const units = [], homes = [];
  const keep = (...unit) => { units.push(unit); homes.push(id); };
  let id;
  for (let i = 0; i < buildings.length; i++) {
    if (i && i % 40 === 0) yield;
    const item = buildings[i];
    if (replaced.has(item.id) || item.roof === 'hanok' || (item.settings?.roof?.shape && item.settings.roof.shape !== 'flat') || gable(item) || tiledRoof(item)) continue;
    if (!longestWall(item)) continue;
    id = item.id;
    const seed = hashId(id), y = item.baseY + item.heightM, home = lowHome(item), small = Math.abs(ringArea(item.ring)) < 100;
    const add = (kind, x, z, angle, sx, sy, lift, tint) => {
      const size = skylineSizes[kind];
      // 작은 건물의 계단실(길이 3.8m 아래)과 저층 주택이 아닌 건물의 물탱크(폭 1.8m)는 멀리서 세우지 않는다.
      if (size && (kind !== 'cistern' || home) && (kind !== 'stair' || !small)) keep(x, y + lift, z, Math.PI / 2 - angle, size[0] * sx, size[1] * sy, size[2], roofTints[tint], kind);
    };
    if (home) { homeFixtures(item, seed, add); continue; }
    const from = units.length, { housing } = flatFixtures(item, seed, false, add) ?? {};
    if (!housing?.reach || small) continue;
    // 계단실과 거기 붙은 승강기탑은 멀리서 한 상자로 세운다. 처음 놓은 둘이 그 둘이다.
    const { x, z, axis, edge: { n }, long, reach } = housing, [, , , angle, , , , tint] = units[from], along = reach / 2, back = (joined[1] - 2.4) / 2;
    units.splice(from, 2, [x + axis[0] * along + n[0] * back, y, z + axis[1] * along + n[1] * back, angle, long + reach, joined[0], joined[1], tint, 'stair']);
    homes.pop();
  }
  if (!units.length) return;
  yield;
  const material = new THREE.MeshStandardMaterial({ roughness: .86, vertexColors: true });
  patchMaterial(material, 'skyline-near', nearSkyline);
  const mesh = yield* packSteps([new THREE.Mesh(yield* skylineBoxSteps(units, homes), material)], { wide: true, facing: 'closed' });
  mesh.name = 'Roof skyline';
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.layers.set(detailLayer);
  return mesh;
}

// 시험장의 땅 그림: 지형 메쉬, 물, 차도·보도·횡단보도·차선, 가로수와 가로등. 나무와 가로등은 탱크에 닿거나 포탄이 옆에서 터지면 쓰러진다.
import * as THREE from '../compat/three.js';
import { areaIndex, boxOf } from '../../../game-map/src/mapped/area-index.js';
import { coverAt } from '../../../game-map/src/mapped/land-cover.js';
import { roadIsFootpath } from '../../../game-map/src/mapped/road-roles.js';
import { treeForm } from '../../../game-map/src/mapped/spatial.js';
import { GeometryBatch } from '../../../game-map/src/world-real/geometry.js';
import { assembleRoadPaint, paintPiece } from '../../../game-map/src/world-real/roads.js';
import { terrainSteps } from '../../../game-map/src/world-real/terrain-mesh.js';
import { scene } from '../scene.js';
import { tankRoot } from '../tank/hull.js';
import { gap } from './ground.js';
import { field } from './hook.js';

const flat = (color, roughness, lift, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness: .02, polygonOffset: true, polygonOffsetFactor: -lift, polygonOffsetUnits: -lift * 2, ...extra });
// 지도의 차선 띠는 아래를 보게 감겨 있어 양면으로 그린다.
const both = { side: THREE.DoubleSide };
export const paint = { laneWhite: flat(0x5c5c58, .85, 4, both), laneYellow: flat(0x6a4208, .85, 4, both), laneBlue: flat(0x123a70, .85, 4, both) };
const asphalt = flat(0x08090a, .95, 1), walk = flat(0x1c1b19, .93, 3), path = flat(0x17120d, .95, 1), lot = flat(0x0c0d0d, .95, 1);
const waterMat = new THREE.MeshStandardMaterial({ color: 0x060d10, roughness: .12, metalness: .35, transparent: true, opacity: .88 });

export function* makeStreets(data, ground) {
  const { land, level, boxes, plain } = ground;
  const reach = 420, [w, n, e, s] = data.manifest.focus, near = ([x, z]) => x > w - reach && x < e + reach && z > n - reach && z < s + reach;

  const bigDecks = data.mobility.bridges.filter(deck => deck.widthM >= 8).map(deck => ({ ...deck, box: boxOf(deck) }));
  /** 큰 상판과 같은 높이로 올라온 땅이면 상판까지의 거리, 아니면 무한대. */
  const rampOf = (x, z) => Math.min(Infinity, ...bigDecks.filter(deck => land(x, z) > deck.deckY - .7).map(deck => gap(deck, x, z)));

  // 지형. 색은 위성 토지 분류와 녹지 윤곽에서 고른다.
  const steps = terrainSteps(data.elevation, flat(0xffffff, .96, 0, { vertexColors: true, polygonOffset: false }), { surface: land, boxes });
  let made;
  do { made = steps.next(); yield; } while (!made.done);
  const terrain = made.value, at = terrain.geometry.attributes.position, colors = terrain.geometry.attributes.color, cover = data.elevation.cover && coverAt(data.elevation.cover), green = areaIndex(data.surface.green);
  // 위성 토지 분류: 0 나무, 1 관목, 2 풀, 3 밭, 4 건물 땅, 5 맨땅, 7 물(지도 pixel-real/world.js 와 같은 번호).
  const shades = { wood: [.016, .025, .011], grass: [.030, .038, .016], soil: [.052, .046, .036], bed: [.022, .020, .015] };
  for (let i = 0; i < at.count; i++) {
    if (i % 6000 === 0) yield;
    const x = at.getX(i), z = at.getZ(i), kind = cover?.(x, z), park = green(x, z);
    const shade = field.water(x, z) === 1 ? shades.bed : kind === '0' || kind === '1' || park?.role === 'wood' ? shades.wood : park || kind === '2' || kind === '3' || kind === '7' ? shades.grass : shades.soil;
    const ramp = rampOf(x, z) < 5;
    const vary = .9 + (Math.sin(x * .21 + z * .13) * Math.cos(z * .17 - x * .07) + Math.sin(x * .9) * Math.cos(z * 1.1) * .4) * .09;
    if (ramp) { colors.setXYZ(i, .031, .035, .039); continue; } // 상판과 차도 사이의 이음 자리는 아스팔트 색
    colors.setXYZ(i, shade[0] * vary, shade[1] * vary, shade[2] * vary);
  }
  scene.add(terrain);
  field.terrain = terrain;

  const onDeck = areaIndex(data.mobility.bridges), height = (x, z) => near([x, z]) ? land(x, z) : plain(x, z);
  // 평평한 곳은 큰 삼각형으로, 땅이 굽은 곳은 4m까지 잘게 덮는다.
  const smoothEnough = ([a, b, c]) => {
    const [ha, hb, hc] = [a, b, c].map(p => height(...p)), bent = (p, q, hp, hq) => Math.abs(height((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) - (hp + hq) / 2) > .02;
    return bent(a, b, ha, hb) || bent(b, c, hb, hc) || bent(c, a, hc, ha) ? 4 : 15;
  };
  const lay = function* (items, mat, lift) {
    const batch = new GeometryBatch();
    for (const item of items) { yield; batch.floor(item, (x, z) => height(x, z) + lift, smoothEnough); }
    place(batch, mat);
  };
  const steep = (at, i) => { const ys = [0, 1, 2].map(k => at.getY(i + k)), w = Math.max(...[0, 1, 2].map(k => Math.hypot(at.getX(i + k) - at.getX(i + (k + 1) % 3), at.getZ(i + k) - at.getZ(i + (k + 1) % 3)))); return Math.max(...ys) - Math.min(...ys) > .3 * w; };
  // 상판 위의 조각은 다리 칸이 자기 것을 갖고 있으므로 뺀다.
  const place = (batch, mat) => {
    const mesh = batch.mesh(mat);
    if (!mesh) return;
    const { position, normal, uv } = mesh.geometry.attributes, keep = [];
    for (let i = 0; i < position.count; i += 3) {
      const x = (position.getX(i) + position.getX(i + 1) + position.getX(i + 2)) / 3, z = (position.getZ(i) + position.getZ(i + 1) + position.getZ(i + 2)) / 3;
      // 다리 밑으로 지나는 산책로는 차도로 올라오는 비탈에 걸치지 않게 끊는다.
      if (!onDeck(x, z) && !(mat === path && (rampOf(x, z) < 9 || steep(position, i)))) keep.push(i, i + 1, i + 2);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, from, size] of [['position', position, 3], ['normal', normal, 4], ['uv', uv, 2]]) {
      const out = new from.array.constructor(keep.length * size);
      keep.forEach((k, i) => { for (let c = 0; c < size; c++) out[i * size + c] = from.array[k * size + c]; });
      geometry.setAttribute(name, new THREE.BufferAttribute(out, size, from.normalized));
    }
    const laid = new THREE.Mesh(geometry, mat);
    laid.receiveShadow = true;
    scene.add(laid);
  };
  const roads = data.mobility.roads.filter(road => near(road.point)), street = data.street.roadSurfaces.filter(item => near(item.point));
  yield* lay([...roads.filter(roadIsFootpath), ...data.mobility.bikePaths.filter(item => near(item.point))], path, .03);
  yield* lay(data.street.parkingLots.filter(item => near(item.point)), lot, .035);
  yield* lay(roads.filter(road => !roadIsFootpath(road)), asphalt, .05);
  yield* lay(street.filter(item => item.role !== 'sidewalk'), asphalt, .055);
  yield* lay(street.filter(item => item.role === 'sidewalk'), walk, .1);
  yield;
  const marks = { add(mesh) { place({ mesh: () => mesh }, mesh.material); } };
  assembleRoadPaint(marks, { mobility: { roads, bridges: [] } }, (x, z) => land(x, z) + .03, paint);
  const stripes = new GeometryBatch();
  for (const { center, axis, lengthM, widthM } of data.street.crosswalks) {
    if (!axis || !near(center)) continue;
    for (let d = -lengthM / 2 + .3; d < lengthM / 2 - .3; d += .95) paintPiece(stripes, [[d, -1], [d + .45, -1], [d + .45, 1], [d, 1]].map(([u, v]) => [center[0] + axis[0] * u - axis[1] * v * widthM / 2, center[1] + axis[1] * u + axis[0] * v * widthM / 2]), (x, z) => land(x, z) + .07);
  }
  place(stripes, paint.laneWhite);
  yield;
  const river = new GeometryBatch();
  for (const body of data.surface.water) { yield; river.floor(body, (x, z) => level(x, z), 14); }
  const water = river.mesh(waterMat);
  scene.add(water);

  yield;
  makeProps(data, near);
}

const props = [], grid = new Map(), cell = 12, key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell), tipping = [];
const helper = new THREE.Object3D(), axis = new THREE.Vector3(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);

function makeProps(data, near) {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x120d09, roughness: .95 }), leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, flatShading: true }), poleMat = new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: .5, metalness: .5 });
  const trunk = new THREE.CylinderGeometry(.11, .17, 1, 6).translate(0, .5, 0), leaf = new THREE.IcosahedronGeometry(1, 1), pole = new THREE.CylinderGeometry(.06, .1, 1, 6).translate(0, .5, 0), arm = new THREE.BoxGeometry(.1, .1, 1.7).translate(0, 0, .8);
  const trees = data.vegetation.trees.filter(tree => near(tree.point)), lamps = data.street.lamps.filter(lamp => near(lamp.point));
  const sets = [new THREE.InstancedMesh(trunk, trunkMat, trees.length), new THREE.InstancedMesh(leaf, leafMat, trees.length * 2), new THREE.InstancedMesh(pole, poleMat, lamps.length), new THREE.InstancedMesh(arm, poleMat, lamps.length)];
  for (const mesh of sets) { mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); }
  const add = (kind, point, yaw, parts) => {
    const [x, z] = point, prop = { kind, x, z, y: field.height(x, z), yaw, parts, down: false, angle: 0, v: 0, dir: [1, 0] };
    props.push(prop);
    const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(prop);
    pose(prop);
  };
  trees.forEach((tree, i) => {
    const { height, radius, variant } = treeForm(tree), tone = .8 + variant * .12, color = new THREE.Color(.017 * tone, .032 * tone, .011 * tone);
    sets[1].setColorAt(i * 2, color); sets[1].setColorAt(i * 2 + 1, color);
    add('나무', tree.point, variant * 1.7, [
      { mesh: sets[0], index: i, at: [0, 0, 0], scale: [1 + height * .06, height * .6, 1 + height * .06] },
      { mesh: sets[1], index: i * 2, at: [0, height * .66, 0], scale: [radius, height * .34, radius] }, { mesh: sets[1], index: i * 2 + 1, at: [radius * .3, height * .86, radius * .2], scale: [radius * .66, height * .22, radius * .66] }]);
  });
  lamps.forEach((lamp, i) => add('가로등', lamp.point, Math.atan2(lamp.toRoad?.[0] ?? 0, lamp.toRoad?.[1] ?? 1), [
    { mesh: sets[2], index: i, at: [0, 0, 0], scale: [1, lamp.heightM ?? 8, 1] }, { mesh: sets[3], index: i, at: [0, (lamp.heightM ?? 8) - .05, 0], scale: [1, 1, 1] }]));
  field.props = props;
}

function pose(prop) {
  const root = new THREE.Matrix4(), turn = new THREE.Quaternion().setFromAxisAngle(axis.set(prop.dir[1], 0, -prop.dir[0]), prop.angle).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), prop.yaw));
  root.compose(new THREE.Vector3(prop.x, prop.y, prop.z), turn, new THREE.Vector3(1, 1, 1));
  for (const { mesh, index, at, scale } of prop.parts) {
    helper.position.set(...at); helper.scale.set(...scale); helper.rotation.set(0, 0, 0); helper.updateMatrix();
    mesh.setMatrixAt(index, root.clone().multiply(helper.matrix));
    mesh.instanceMatrix.needsUpdate = true;
  }
}

/** (x, z) 둘레의 나무·가로등을 바깥쪽으로 쓰러뜨린다. */
export function knock(x, z, reach) {
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const prop of grid.get(key(x + u * cell, z + v * cell)) ?? []) {
    const dx = prop.x - x, dz = prop.z - z, away = Math.hypot(dx, dz);
    if (prop.down || away > reach) continue;
    prop.down = true; prop.v = .6; prop.dir = away > .1 ? [dx / away, dz / away] : [1, 0];
    tipping.push(prop);
    field.stats[prop.kind]++;
  }
}

export function updateProps(dt) {
  knock(tankRoot.position.x, tankRoot.position.z, 5.4);
  for (let i = tipping.length - 1; i >= 0; i--) {
    const prop = tipping[i];
    prop.v += 5.5 * Math.sin(Math.max(.15, prop.angle)) * dt;
    prop.angle = Math.min(1.5, prop.angle + prop.v * dt);
    pose(prop);
    if (prop.angle >= 1.5) tipping.splice(i, 1);
  }
}
/** 다리 칸이 떨어질 때 그 위의 가로등·나무를 지운다. */
export function dropProps(inside) {
  for (const prop of props) if (inside(prop.x, prop.z)) { prop.down = true; for (const { mesh, index } of prop.parts) { mesh.setMatrixAt(index, hidden); mesh.instanceMatrix.needsUpdate = true; } }
}
export function restoreProps() { tipping.length = 0; for (const prop of props) if (prop.down) { prop.down = false; prop.angle = prop.v = 0; pose(prop); } }

import * as THREE from 'three';
import { solidSteps } from './detail-range/solids.js';
import { Parts } from './parts.js';
import { drawRules } from '../shared/draw-rules.js';
import { calm } from './print-sheet.js';
import { drain } from './steps.js';

const clothes = [['#c94f3a', '#2b3038'], ['#e3ded0', '#3c4a63'], ['#2f4a6b', '#26282c'], ['#d8a24a', '#37424a'], ['#4d7058', '#2a2c30'], ['#7a3f54', '#20242b'], ['#8fa3b5', '#4a4038'], ['#23262a', '#57616b']];
export const dress = index => { const [coat, legs] = clothes[index % clothes.length]; return { coat, legs }; };

const leaf = new THREE.PlaneGeometry(.05, .034), blooms = ['#e8b53a', '#d9563f', '#f0ead8'], greens = ['#3f5f2c', '#557a38', '#6a8f45', '#34511f'];

const foliage = new Map();
/** 화단의 잎. 놓는 자리를 뺀 모양은 관목 수와 계절이 같으면 같아서 한 번만 빚는다. 자리마다 빚으면 작은 공원 하나의 화단에 14ms가 걸린다. */
function planterLeaves(shrubs, season) {
  const key = shrubs + '/' + season;
  if (foliage.has(key)) return foliage.get(key);
  const parts = new Parts(), turn = new THREE.Object3D(), out = new THREE.Vector3();
  for (let at = 0; at < shrubs * 100; at++) {
    const bush = at % shrubs, around = at * 2.39996, rise = Math.sqrt((at * 7 % 101) / 101), bloom = at % 13 === 4 && rise < .8;
    out.set(Math.cos(around) * rise * .62, Math.sqrt(1 - rise * rise * .9), Math.sin(around) * rise);
    turn.position.set((bush - (shrubs - 1) / 2) * .172 + out.x * .16, .47 + .20 * out.y + (bloom ? .02 : 0), out.z * .22);
    turn.lookAt(turn.position.x + out.x + Math.sin(at) * .6, turn.position.y + out.y, turn.position.z + out.z + Math.cos(at * 3) * .6);
    turn.updateMatrix();
    parts.add(leaf, turn.matrix, bloom ? blooms[(bush + season) % 3] : greens[at % 4], { rough: .8 });
    // They catch the light as one round shrub.
    for (let corner = 1; corner <= 4; corner++) parts.normal.splice(-3 * corner, 3, ...out);
  }
  foliage.set(key, parts);
  return parts;
}

const shrubsOf = length => Math.round((length - .12) / .172);
/** 달리는 동안 작은 공원과 정류장이 들어올 때 쓸 화단을 로딩에서 빚는다. */
export function preparePlanters() {
  for (const length of [1.5, 2.2, 3.4]) for (let season = 0; season < 3; season++) planterLeaves(shrubsOf(length), season);
}

/** A stone trough with clipped shrubs and seasonal flowers. It stands along x. */
export function addPlanter(parts, [x, y, z], length, season = 0) {
  parts.box([length, .42, .62], [x, y + .21, z], '#a9a498', { soft: .03, rough: .9 });
  parts.box([length - .14, .02, .48], [x, y + .425, z], '#3d3025', { rough: 1 });
  parts.box([length - .2, .16, .42], [x, y + .50, z], '#2a3c1c', { soft: .06, rough: 1 });
  parts.copy(planterLeaves(shrubsOf(length), season), [x, y, z]);
}

const wheel = new THREE.TorusGeometry(.33, .025, 6, 18), tube = { sides: 6, rough: .35, metal: .4 };
/** A parked bicycle. It stands along z. */
export function addBicycle(parts, [x, y, z], hex) {
  const bar = (a, b, radius = .018, tone = hex) => parts.bar([x, y + a[0], z + a[1]], [x, y + b[0], z + b[1]], radius, tone, tube);
  for (const out of [0, 1.05]) parts.add(wheel, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(x, y + .35, z + out), '#1c1e20', { rough: .9 });
  for (const [a, b] of [[[.35, 0], [.38, .48]], [[.38, .48], [.82, .30]], [[.82, .30], [.35, 0]], [[.84, .32], [.80, .85]], [[.38, .48], [.80, .85]], [[.98, .80], [.35, 1.05]]]) bar(a, b);
  bar([.82, .30], [.95, .26], .015, '#3a4044');
  parts.box([.12, .06, .25], [x, y + .97, z + .26], '#1c1e20', { soft: .02 }).box([.5, .03, .03], [x, y + 1.0, z + .8], '#1c1e20');
}

/** Upright glass: [[x, z], [x, z], foot, head, how much it hides]. */
export function panes(list) {
  const positions = [], tints = [];
  for (const [a, b, low, high, alpha] of list) for (const [x, z, y] of [[...a, low], [...b, low], [...b, high], [...a, low], [...b, high], [...a, high]]) {
    positions.push(x, y, z);
    tints.push(.62, .74, .75, alpha);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tints, 4));
  geometry.computeVertexNormals();
  return geometry;
}

export const clearGlass = () => new THREE.MeshStandardMaterial({ name: 'Shelter glass', vertexColors: true, roughness: .06, metalness: .1, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });

/** Puts z towards the road and follows the slope of the ground, while every post stays upright. */
export function seat({ point: [x, z], toRoad: [dx, dz] }, ground, { lift = .03, across = 0 } = {}) {
  const rise = (ax, az, reach) => reach && Math.max(-.14, Math.min(.14, (ground(x + ax * reach, z + az * reach) - ground(x - ax * reach, z - az * reach)) / reach / 2));
  return new THREE.Matrix4().set(dz, 0, dx, x, rise(dz, -dx, 2.5), 1, rise(dx, dz, across), ground(x, z) + lift, -dx, 0, dz, z, 0, 0, 0, 1);
}

/** 모형은 처음 한 번만 빚는다. 지도 조각마다 정점 배열만 베껴 준다: 전봇대 하나를 빚는 데 70ms까지 걸려, 달리는 동안 조각이 들어올 때마다 화면이 멈췄다.
 * `prepare`는 로딩 화면에서 미리 빚을 때 부른다. */
export const shaped = make => {
  let model;
  const copy = () => (model ??= make()).clone();
  copy.prepare = () => { model ??= make(); };
  return copy;
};

/** 쌓은 부품 `parts` 를 도형으로 만들고, 멀리서 대신 설 상자들을 함께 구한다. */
export function modelled(parts, options) {
  const solids = drain(solidSteps(parts, options)), geometry = parts.build({ compact: true });
  return Object.assign(geometry, { userData: { ...geometry.userData, solids } });
}

/** Copies of one thing. `make` builds it when the first of them comes into range. `far` 는 멀리서 대신 서는 상자들이다(detail-range/boxes.js). `modelled` 로 만드는 것은 `derived` 로 부르고 상자는 모형을 만들 때 생긴다.
 * `name` 은 조건표의 종류를 정한다. 비우면 재질의 이름이다. `wide` 는 긴 것이 놓인 자리에서 뻗은 길이(m)이고, 거리는 그만큼 가까운 것으로 잰다. */
export function crowd(group, make, material, matrices, { range, far, derived, wide, name = material.name, cast = true } = {}) {
  if (!matrices.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), material, matrices.length);
  matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
  mesh.name = name;
  Object.assign(mesh.userData, { make }, range && { range }, wide && { wide }, derived ? { far: { lod: [], impostor: [] } } : far && { far });
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
}

const farPrints = new WeakMap(), { parkPiece } = drawRules();
/** 먼 글자판의 재질. 그림, 셰이더, 밤빛은 가까운 것과 같다. */
export function farPrint(near) {
  let far = farPrints.get(near);
  if (!far) {
    farPrints.set(near, far = Object.assign(calm(near.clone()), { name: 'Impostor parkPiece', userData: {} }));
    Object.defineProperty(far, 'emissiveIntensity', { get: () => near.emissiveIntensity, set() {} });
  }
  return far;
}
/** 시설의 이름판과 안내판. 글자가 크게는 1.4m라 시설이 상자로 바뀐 뒤에도 읽힌다. 그래서 상자가 끝나는 거리까지 글자판은 그림 그대로 선다. */
export function lettered(group, make, material, matrices, { cast = false } = {}) {
  crowd(group, make, material, matrices, { name: 'Park piece', cast });
  crowd(group, make, farPrint(material), matrices, { name: 'Impostor parkPiece names', range: [parkPiece.lod.m, parkPiece.end.m], cast: false });
}

// 정본: [나무 수와 비용](../../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
// 카메라 둘레의 나무를 모형으로 그린다. 자리는 조각을 지을 때 모두 잡아 전투 중에는 만들지 않는다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, hold } from '../shared/draw-rules.js';
import { skywardLayer } from './detail-range/names.js';
import { instanceDither, stepLod } from './lod.js';
import { touch } from './picture-size.js';
import { slopeAttribute, slopeLit } from './relief.js';
import { skeletons } from './tree-model.js';

const walking = drawRules({ touch }), fighting = drawRules({ battle: true, touch });
/** 전투에서 모형을 그리는 거리(m). 나무는 모형이 끝나는 자리(`lod`)에서 바로 그림(`impostor`)이 선다. */
const fight = fighting.tree.lod.m[0];
/** 일반모드에서 모형을 그리는 거리(m). 셰이더가 끝 `band` m에서 모형과 그림을 점묘로 나눈다. */
export const reach = walking.tree.lod.m[0];
/** 눈이 이만큼(m) 움직이면 다시 고른다. 일반모드는 끝을 셰이더가 정하므로 `spare` m 밖까지 넉넉히 담는다. */
const step = { battle: 2, walk: 7 }, spare = 8;
/** 터치 기기의 전투는 화면에 드는 나무만 담는다. 시선이 이만큼 돌면(코사인, 4도) 다시 고르고, 화면 밖 이만큼(m)까지 담으며, 담은 것은 그 두 배까지 남긴다. */
const turn = Math.cos(4 * Math.PI / 180), margin = 6;

/** 눈이 어디에 있든 수종마다 한꺼번에 모형이 되는 나무의 수보다 작지 않은 수. 반지름의 절반을 한 변으로 하는 칸 5×5의 합이다. */
export function roomFor(trees, kinds, radius) {
  const side = radius / 2, tally = new Map(), most = new Int32Array(kinds);
  for (const { x, z, variant } of trees) {
    const key = Math.floor(x / side) * 65536 + Math.floor(z / side);
    let counts = tally.get(key);
    if (!counts) tally.set(key, counts = new Int32Array(kinds));
    counts[variant]++;
  }
  // 나무가 선 칸에서 두 칸 안의 빈 칸이 가운데가 될 수도 있다.
  const centres = new Set(), sum = new Int32Array(kinds);
  for (const key of tally.keys()) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) centres.add(key + i * 65536 + j);
  for (const key of centres) {
    sum.fill(0);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const counts = tally.get(key + i * 65536 + j); if (counts) for (let kind = 0; kind < kinds; kind++) sum[kind] += counts[kind]; }
    for (let kind = 0; kind < kinds; kind++) if (sum[kind] > most[kind]) most[kind] = sum[kind];
  }
  return most;
}

/** 앞에서부터 `n`개만 올린다. 부르는 쪽은 그 `n`개를 모두 다시 적은 뒤라, 아직 올리지 않은 앞선 구간은 지워도 된다. */
function sendFront(attribute, n) {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, n * attribute.itemSize);
  attribute.needsUpdate = true;
}

/** `body` 가 모형 `geometry` 의 정점과 인덱스를 빌려 쓰게 한다. 놓을 때는 빌린 것을 먼저 떼어 GPU의 것이 남는다. */
export function lend(body, geometry) {
  const attributes = Object.entries(geometry.attributes);
  body.setIndex(geometry.index);
  for (const [name, attribute] of attributes) body.setAttribute(name, attribute);
  body.userData.whole = true;
  geometry.boundingBox ?? geometry.computeBoundingBox();
  geometry.boundingSphere ?? geometry.computeBoundingSphere();
  body.boundingBox = geometry.boundingBox;
  body.boundingSphere = geometry.boundingSphere;
  body.addEventListener('dispose', () => {
    body.setIndex(null);
    for (const [name] of attributes) body.deleteAttribute(name);
  });
}

/** 수종 하나의 줄기와 잎. 다른 조각과 철마다 다시 그리는 나무 그림이 같은 정점과 인덱스를 쓴다. */
function poolOf(group, { wood, leaves }, bark, leaf, capacity) {
  const sphere = new THREE.Sphere(), cells = [], pool = Object.assign([], { cells, sphere, held: 0 });
  for (const [geometry, material] of [[wood, bark], [leaves, leaf]]) {
    const body = new THREE.BufferGeometry();
    lend(body, geometry);
    body.setAttribute('lodDither', new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1));
    if (geometry === leaves) { body.setAttribute('treeSlope', slopeAttribute(capacity)); slopeLit(material); }
    const mesh = new THREE.InstancedMesh(body, material, capacity);
    mesh.name = geometry === wood ? 'Near tree trunks' : 'Near trees';
    instanceDither(material);
    // 지붕과 같은 층에 둔다. 본 화면과 그림자는 이 층을 그리고 물의 거울은 그리지 않는다. 거울에는 먼 나무 그림이 이 자리에 선다.
    mesh.layers.set(skywardLayer);
    mesh.count = 0;
    mesh.boundingSphere = sphere;
    mesh.frustumCulled = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3);
    mesh.visible = false;
    let count = -1;
    // 담은 나무가 선 칸이 모두 건물에 가렸으면 이번 그림에서는 보내지 않는다. 그림자는 그대로 드리운다.
    mesh.onBeforeRender = (renderer, scene, camera) => {
      if (camera.userData.flightPreparation) return;
      const { elements: e } = group.matrixWorld, x = e[12], y = e[13], z = e[14];
      for (let i = 0; i < pool.held; i++) {
        const cell = cells[i];
        if (!coveredByBuildings(camera, cell.x0 + x, cell.y0 + y, cell.z0 + z, cell.x1 + x, cell.y1 + y, cell.z1 + z)) return;
      }
      count = mesh.count;
      mesh.count = 0;
    };
    mesh.onAfterRender = () => { if (count >= 0) { mesh.count = count; count = -1; } };
    group.add(mesh);
    pool.push(mesh);
  }
  return pool;
}

/** 눈에서 칸까지의 거리. */
const awayFrom = ({ x0, y0, z0, x1, y1, z1 }, x, y, z) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, y0 - y, y - y1), Math.max(0, z0 - z, z - z1));

/** `far` 는 먼 나무 그림(tree-patches.js), `crown(row)` 는 그 나무의 색, `handOver` 는 셰이더가 읽는 눈의 자리와 거리다. */
export function* modelSteps(group, { trees, cells }, far, { kit, crown, handOver }) {
  const kinds = kit.models.length, room = roomFor(trees, skeletons.length, Math.max(walking.tree.impostor.m, fighting.tree.impostor.m * (1 + hold)) + spare);
  yield;
  const pools = kit.models.map((model, kind) => poolOf(group, model, kit.barks[kind], kit.leaves[kind], Math.max(1, room[kind])));
  const near = new Uint8Array(trees.length), held = new Uint8Array(trees.length), fades = new Float32Array(trees.length), times = new Float64Array(trees.length).fill(NaN);
  const stale = new Uint8Array(kinds), counts = new Int32Array(kinds), slots = new Int32Array(kinds), low = pools.map(() => new THREE.Vector3()), high = pools.map(() => new THREE.Vector3());
  const at = new THREE.Vector3(Infinity), back = new THREE.Vector3(), state = { near: false, fade: 0, time: undefined }, spot = new THREE.Vector3();
  let battle = false, close = false, fading = false, again = true, viewed = false, depth = 36, clearCrowns = false, view, lens;

  /** 나무 가운데가 눈에서 (dx, dy, dz)일 때 화면에 드는가. 담겨 있던 나무는 여유를 두 배로 준다. */
  function inView(dx, dy, dz, size, was) {
    const away = -(dx * view[8] + dy * view[9] + dz * view[10]), room = size + margin * (was ? 2 : 1);
    return Math.abs(lens[0] * (dx * view[0] + dy * view[1] + dz * view[2]) - lens[8] * away) - away < room * Math.hypot(lens[0], 1)
      && Math.abs(lens[5] * (dx * view[4] + dy * view[5] + dz * view[6]) - lens[9] * away) - away < room * Math.hypot(lens[5], 1);
  }
  /** A tree right before the eye would hide the place it looks at. */
  function inSight(row, { x, y, z }) {
    const dx = row.x - x, dz = row.z - z, ax = -view[8], az = -view[10], away = dx * ax + dz * az;
    return away > -5 && away < depth + (clearCrowns ? row.spread : 0) && Math.abs(dx * az - dz * ax) < 4 + row.spread && row.y + row.height > y - view[9] * away - 3;
  }
  /** 전투에서 나무마다 모형의 몫을 정한다. 몫이나 화면에 드는지가 달라진 나무의 수종만 다시 담는다. */
  function weigh({ x, y, z }, time) {
    fading = false;
    for (const cell of cells) {
      if (!cell.active && awayFrom(cell, x, y, z) >= fight * (1 + hold) + step.battle) continue;
      cell.active = false;
      for (let i = cell.from, end = i + cell.count; i < end; i++) {
        const row = trees[i];
        if (row.felled) continue;
        const dx = row.x - x, dy = row.y + row.height / 2 - y, dz = row.z - z, before = fades[i], was = held[i];
        state.near = near[i] === 1; state.fade = before; state.time = Number.isNaN(times[i]) ? undefined : times[i];
        const blend = stepLod(state, Math.sqrt(dx * dx + dy * dy + dz * dz), fight, time);
        near[i] = Number(state.near); fades[i] = blend; times[i] = time;
        held[i] = Number(blend > 0 && (!viewed || inView(dx, dy, dz, Math.max(row.height / 2, row.spread), was)));
        if (fades[i] !== before || held[i] !== was) stale[row.variant] = 1;
        // 화면 밖이라 모형을 담지 않은 나무는 그림을 그대로 둔다. 건카메라가 그쪽을 볼 수 있다.
        far.fade(i, held[i] ? Math.fround(-1 - fades[i]) : -1);
        if (blend !== near[i]) fading = true;
        if (blend > 0 || state.near) cell.active = true;
      }
    }
  }
  function put(i, row, cell) {
    const kind = row.variant, slot = counts[kind]++, pool = pools[kind], [trunk, leaves] = pool, { lodDither, treeSlope } = leaves.geometry.attributes;
    far.place(i, trunk.instanceMatrix.array, slot);
    far.place(i, leaves.instanceMatrix.array, slot);
    lodDither.array[slot] = trunk.geometry.attributes.lodDither.array[slot] = battle ? 1 + fades[i] : 0;
    leaves.setColorAt(slot, crown(row));
    far.slope(i, treeSlope.array, slot);
    const size = Math.max(row.height * .55, row.spread * 1.2), middle = row.y + row.height / 2;
    low[kind].min(spot.set(row.x - size, middle - size, row.z - size));
    high[kind].max(spot.set(row.x + size, middle + size, row.z + size));
    if (!pool.held || pool.cells[pool.held - 1] !== cell) pool.cells[pool.held++] = cell;
  }
  function fill(eye) {
    for (let kind = 0; kind < kinds; kind++) if (stale[kind]) { counts[kind] = pools[kind].held = 0; low[kind].setScalar(Infinity); high[kind].setScalar(-Infinity); }
    if (close) for (const cell of cells) {
      if (battle ? !cell.active : awayFrom(cell, eye.x, eye.y, eye.z) >= reach + spare) continue;
      for (let i = cell.from, end = i + cell.count; i < end; i++) {
        const row = trees[i];
        if (row.felled || !stale[row.variant] || counts[row.variant] >= room[row.variant]) continue;
        if (battle ? held[i] : Math.hypot(row.x - eye.x, row.y + row.height / 2 - eye.y, row.z - eye.z) < reach + spare && !inSight(row, eye)) put(i, row, cell);
      }
    }
    for (let kind = 0; kind < kinds; kind++) if (stale[kind]) send(kind);
  }
  function send(kind) {
    const count = counts[kind], pool = pools[kind], [, leaves] = pool;
    // 데스크톱의 전투는 개수가 자주 바뀌지 않게 지도 밖에 빈 자리를 둔다.
    slots[kind] = battle && !touch ? Math.max(slots[kind], Math.min(leaves.instanceMatrix.count, Math.ceil(count / 8) * 8)) : count;
    if (count) { pool.sphere.center.addVectors(low[kind], high[kind]).multiplyScalar(.5); pool.sphere.radius = low[kind].distanceTo(high[kind]) / 2; }
    for (const mesh of pool) {
      mesh.visible = count > 0;
      mesh.count = count && slots[kind];
      for (let i = count; i < mesh.count; i++) mesh.instanceMatrix.array[i * 16 + 12] = 1e7;
      if (!count) continue;
      sendFront(mesh.instanceMatrix, mesh.count);
      sendFront(mesh.geometry.attributes.lodDither, mesh.count);
    }
    if (count) { sendFront(leaves.instanceColor, leaves.count); sendFront(leaves.geometry.attributes.treeSlope, leaves.count); }
  }
  return {
    /** 다음 갱신에서 모두 다시 담는다. */
    again() { again = true; },
    fell(index) { stale[trees[index].variant] = 1; near[index] = held[index] = fades[index] = 0; at.set(Infinity, 0, 0); },
    keepClear(away, crowns) { depth = Math.min(36, away + 1.5); clearCrowns = crowns && away < 36; again = true; },
    /** 한 장에 한 번. `camera` 의 자리는 이 묶음의 좌표다. */
    update(camera, inBattle, time) {
      const eye = camera.position, sees = camera.isPerspectiveCamera;
      view = camera.matrixWorld.elements; lens = camera.projectionMatrix.elements;
      viewed = touch && inBattle;
      const turned = viewed && view[8] * back.x + view[9] * back.y + view[10] * back.z < turn, changed = again || inBattle !== battle || sees !== close;
      handOver.set(eye.x, eye.y, eye.z, sees ? reach : -1);
      if (!changed && !fading && (!sees || !turned && at.distanceTo(eye) < (inBattle ? step.battle : step.walk))) return;
      if (inBattle !== battle) {
        battle = far.battle = inBattle;
        far.unfade();
        near.fill(0); held.fill(0); fades.fill(0); slots.fill(0); times.fill(NaN);
        for (const cell of cells) cell.active = false;
        // 전투에서는 먼 나무 그림이 가까운 나무 자리에도 그림자를 드리운다. 터치 기기는 모형의 그림자를 겹쳐 그리지 않는다.
        if (touch) for (const pool of pools) for (const mesh of pool) mesh.castShadow = !inBattle;
      }
      close = sees; again = fading = false;
      at.copy(eye); back.set(view[8], view[9], view[10]);
      if (changed || !battle) stale.fill(1);
      if (battle && close) weigh(eye, time);
      fill(eye);
      stale.fill(0);
    },
  };
}

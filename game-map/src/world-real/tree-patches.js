// 정본: [나무 수와 비용](../../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
// 먼 나무 그림. 심은 나무를 64m 칸에 담고 이웃한 칸을 묶어 메시로 만든다. 묶음마다 끝, 화면 밖, 오클루전을 가린다.
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules } from '../shared/draw-rules.js';
import { touch } from './picture-size.js';
import { slopeAttribute } from './relief.js';

const walk = drawRules({ touch }), fight = drawRules({ battle: true, touch });
export const cellSize = walk.reach.cell;
/** 묶음 하나가 이보다 많고 네 칸보다 넓으면 넷으로 가른다. 가른 몫이 `few` 그루보다 적으면 저희끼리 한 묶음이 된다. */
const most = 400, few = 100, widest = 4;
/** 그림판은 눈을 보고 서므로 나무 가운데에서 이만큼까지 닿는다(가로 배율과 높이 배율). */
const wide = 1.14, tall = .53;

/** 이만큼씩 하고 쉰다. 남산 조각에는 나무가 오천 그루다. */
export const plantStep = 700;

const emptyCell = () => ({ x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity, rows: [], from: 0, count: 0, active: false });
function* cellSteps(rows) {
  const cells = new Map();
  let done = 0;
  for (const row of rows) {
    if (++done % (plantStep * 4) === 0) yield;
    const cx = Math.floor(row.x / cellSize), cz = Math.floor(row.z / cellSize), key = cx * 65536 + cz;
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = Object.assign(emptyCell(), { cx, cz }));
    cell.rows.push(row);
    const side = row.spread * 1.2, { x, y, z, height } = row;
    cell.x0 = Math.min(cell.x0, x - side); cell.x1 = Math.max(cell.x1, x + side);
    cell.y0 = Math.min(cell.y0, y); cell.y1 = Math.max(cell.y1, y + height * 1.06);
    cell.z0 = Math.min(cell.z0, z - side); cell.z1 = Math.max(cell.z1, z + side);
  }
  return [...cells.values()];
}

/** 칸을 넷씩 갈라 내려가며 묶음을 정한다. `span` 은 이 네모의 한 변(칸 수)이다. */
function split(cells, cx, cz, span, into) {
  let total = 0;
  for (const { rows } of cells) total += rows.length;
  if (!total) return;
  if (total <= most || span <= widest) { into.push(cells); return; }
  const next = span / 2, quarters = [[], [], [], []], thin = [];
  for (const cell of cells) quarters[(cell.cx - cx >= next ? 1 : 0) + (cell.cz - cz >= next ? 2 : 0)].push(cell);
  quarters.forEach((quarter, at) => {
    const count = quarter.reduce((sum, { rows }) => sum + rows.length, 0);
    if (count < few) thin.push(...quarter); else split(quarter, cx + (at & 1) * next, cz + (at >> 1) * next, next, into);
  });
  if (thin.length) into.push(thin);
}

/** 나무의 줄을 묶음과 칸의 차례로 다시 세운다. `trees` 의 차례가 모든 배열의 차례다. 칸과 묶음은 `from` 부터 `count` 그루를 갖는다. */
export function* patchSteps(rows) {
  const cells = yield* cellSteps(rows), groups = [], trees = [], ordered = [];
  if (cells.length) {
    const cx = Math.min(...cells.map(cell => cell.cx)), cz = Math.min(...cells.map(cell => cell.cz));
    const across = 1 + Math.max(...cells.map(cell => Math.max(cell.cx - cx, cell.cz - cz)));
    split(cells, cx, cz, 2 ** Math.ceil(Math.log2(across)), groups);
  }
  const patches = groups.map(group => {
    const from = trees.length;
    for (const cell of group) {
      cell.from = trees.length;
      cell.count = cell.rows.length;
      for (const row of cell.rows) trees.push(row);
      cell.rows = undefined;
      ordered.push(cell);
    }
    return { from, count: trees.length - from, cells: group };
  });
  // 나무가 없는 조각도 재질을 다른 조각과 함께 엮도록 빈 메시 하나를 갖는다.
  if (!patches.length) patches.push({ from: 0, count: 0, cells: [] });
  return { trees, cells: ordered, patches };
}

/** 나무 그림을 그리는 끝. (x, y, z)는 재는 가운데, w는 미터다. 땅에서는 카메라에서 재고, 위에서 볼 때는 화면 가운데의 땅에서 잰다. */
export const treeEnd = { value: new THREE.Vector4(0, 0, 0, walk.tree.end.m) };
const sight = new THREE.Frustum(), lens = new THREE.Matrix4(), box = new THREE.Box3(), ball = new THREE.Sphere();
/** 이 카메라의 끝과 시야를 정한다. 위에서 보는 모습으로 바뀌는 동안(`mapShare`)에는 두 끝 사이를 옮겨 간다. */
export function aim(camera, battle) {
  const { elements: e } = camera.matrixWorld, { mapAerial, mapHeight, mapShare = 1 } = camera.userData, { value } = treeEnd;
  const above = !battle && (!camera.isPerspectiveCamera || mapAerial === true) ? mapShare : 0;
  const near = battle ? fight.tree.end.m : walk.tree.end.m;
  value.set(e[12], e[13], e[14], near);
  if (above) {
    const far = above * (mapHeight || Math.max(0, e[13])) / Math.max(.2, e[9]);
    value.set(e[12] - e[8] * far, e[13] - e[9] * far, e[14] - e[10] * far, near + (walk.tree.end.above - near) * above);
  }
  sight.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
}
/** 묶음에서 이 카메라에 드는 칸이 하나라도 보이는가. */
function seen(patch, camera, place) {
  const { center, radius } = patch.sphere, { value: end } = treeEnd, x = place[12], y = place[13], z = place[14];
  if (Math.hypot(center.x + x - end.x, center.y + y - end.y, center.z + z - end.z) - radius >= end.w) return false;
  for (const cell of patch.cells) {
    box.min.set(cell.x0 + x, cell.y0 + y, cell.z0 + z);
    box.max.set(cell.x1 + x, cell.y1 + y, cell.z1 + z);
    if (sight.intersectsBox(box) && !coveredByBuildings(camera, box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z)) return true;
  }
  return false;
}

/** 묶음마다 메시 하나. `paint(row)` 는 그 나무의 색이다. 자리와 색과 옅기는 모든 묶음이 배열 하나를 나눠 쓴다. */
export function* pictureSteps(group, { trees, patches }, { material, shade, paint }) {
  const placing = new Float32Array(trees.length * 16), tints = new Float32Array(trees.length * 3), fades = new Float32Array(trees.length).fill(-1);
  const model = new THREE.Object3D(), owner = new Uint16Array(trees.length), low = new THREE.Vector3(), high = new THREE.Vector3(), spot = new THREE.Vector3();
  let done = 0;
  const color = index => paint(trees[index]).toArray(tints, index * 3);
  for (const [at, patch] of patches.entries()) {
    const { from, count } = patch, geometry = new THREE.PlaneGeometry(1, 1), part = (array, size) => new THREE.InstancedBufferAttribute(array.subarray(from * size, (from + count) * size), size);
    const kinds = new Float32Array(count), slopes = slopeAttribute(count);
    let reach = 0;
    low.setScalar(Infinity); high.setScalar(-Infinity);
    for (let index = from; index < from + count; index++) {
      if (++done % plantStep === 0) yield;
      const { x, y, z, spread, height, turn, variant, slope } = trees[index];
      model.position.set(x, y, z);
      model.rotation.y = turn;
      model.scale.set(spread, height, spread);
      model.updateMatrix();
      model.matrix.toArray(placing, index * 16);
      color(index);
      owner[index] = at;
      kinds[index - from] = variant;
      if (slope) slopes.setXY(index - from, Math.max(-1, Math.min(1, slope[0])), Math.max(-1, Math.min(1, slope[1])));
      low.min(spot.set(x, y + height / 2, z)); high.max(spot);
      reach = Math.max(reach, spread * wide + height * tall);
    }
    geometry.setAttribute('lodDither', part(fades, 1));
    geometry.setAttribute('treeSlope', slopes);
    geometry.setAttribute('treeKind', new THREE.InstancedBufferAttribute(kinds, 1));
    const mesh = patch.mesh = new THREE.InstancedMesh(geometry, material, 0);
    mesh.count = count;
    mesh.instanceMatrix = part(placing, 16);
    mesh.instanceColor = part(tints, 3);
    mesh.customDepthMaterial = shade;
    // 쓰러진 나무는 행렬을 땅속으로 보내므로 심은 자리에서 잰 경계를 계속 쓴다.
    patch.sphere = new THREE.Sphere();
    if (count) { patch.sphere.center.addVectors(low, high).multiplyScalar(.5); patch.sphere.radius = low.distanceTo(high) / 2 + reach; }
    mesh.boundingSphere = patch.sphere;
    mesh.frustumCulled = true;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'Distant trees';
    let dropped = false;
    // 그림자는 화면 밖의 나무도 드리우므로 묻지 않는다. 세 그리개는 그림자에서 이 함수를 부르지 않는다.
    mesh.onBeforeRender = (renderer, scene, camera) => {
      // 로딩에서 한 번 그려 보는 카메라에는 그대로 보낸다. 빠지면 GPU의 준비가 첫 전투 그림으로 밀린다.
      if (camera.userData.flightPreparation) return;
      aim(camera, far.battle);
      if (seen(patch, camera, group.matrixWorld.elements)) return;
      dropped = true;
      mesh.count = 0;
    };
    mesh.onAfterRender = () => { if (dropped) { dropped = false; mesh.count = count; } };
    group.add(mesh);
    yield;
  }
  const attribute = (index, name) => patches[owner[index]].mesh.geometry.attributes[name];
  const far = {
    placing, trees, battle: false,
    /** 모형이 넘겨받은 몫. -1 이면 그림이 모두 보이고 -2 면 모두 접힌다. 바뀌었으면 참이다. */
    fade(index, share) {
      if (fades[index] === share) return false;
      fades[index] = share;
      attribute(index, 'lodDither').needsUpdate = true;
      return true;
    },
    unfade() { fades.fill(-1); for (const { mesh } of patches) mesh.geometry.attributes.lodDither.needsUpdate = true; },
    slope: (index, into, slot) => { const { array } = attribute(index, 'treeSlope'), { from } = patches[owner[index]]; into[slot * 2] = array[(index - from) * 2]; into[slot * 2 + 1] = array[(index - from) * 2 + 1]; },
    repaint(list) { for (const index of list) { color(index); patches[owner[index]].mesh.instanceColor.needsUpdate = true; } },
    /** 행렬을 땅속으로 보낸다. 가까운 모형도 이 행렬을 옮겨 쓴다. 줄의 차례는 그대로다. */
    bury(index) {
      placing.fill(0, index * 16, index * 16 + 16);
      placing[index * 16 + 13] = -1e5;
      const { mesh, from } = patches[owner[index]];
      mesh.instanceMatrix.addUpdateRange((index - from) * 16, 16);
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const { mesh } of patches) { mesh.removeFromParent(); mesh.dispose(); mesh.geometry.dispose(); }
      material.dispose();
      shade.dispose();
    },
  };
  return far;
}

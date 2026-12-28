// 정본: [나무 수와 비용](../../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
// 먼 나무 그림. 조각의 나무를 메시 하나에 64m 칸의 차례로 담는다. 그릴 때는 끝, 화면 밖, 오클루전을 칸마다 가리고 남은 칸의 구간만 한 명령으로 보낸다(part-spans.js).
import * as THREE from 'three';
import { coveredByBuildings } from '../shared/building-cover.js';
import { drawRules, hold } from '../shared/draw-rules.js';
import { cellOrder } from './cell-order.js';
import { tooFar } from './part-spans.js';
import { touch } from './picture-size.js';
import { seatTurn } from './shadow-seat.js';
import { paintedColors as half } from './small-attributes.js';
import { steps } from './span-ranks.js';

const walk = drawRules({ touch }), fight = drawRules({ battle: true, touch });
export const cellSize = walk.reach.cell;
/** 그림판은 눈을 보고 서므로 나무의 자리에서 이만큼까지 닿는다(가로 배율과 높이 배율). */
const wide = 1.2, tall = 1.06;
/** 쓰러뜨린 나무의 몫. 셰이더가 그림과 그림자를 땅속으로 보낸다. */
const gone = -3;

/** 이만큼씩 하고 쉰다. 남산 조각에는 나무가 오천 그루다. */
export const plantStep = 700;

/** 나무를 64m 칸에 담고 칸의 차례로 줄을 다시 세운다. `trees` 의 차례가 모든 배열의 차례이고, 칸은 `from` 부터 `count` 그루를 갖는다. */
export function* cellSteps(rows) {
  const found = new Map(), trees = [];
  let done = 0;
  for (const row of rows) {
    if (++done % (plantStep * 4) === 0) yield;
    const key = cellOrder(Math.floor(row.x / cellSize), Math.floor(row.z / cellSize));
    let cell = found.get(key);
    if (!cell) found.set(key, cell = { key, x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity, rows: [], from: 0, count: 0, active: false });
    cell.rows.push(row);
    const side = row.spread * wide, { x, y, z, height } = row;
    cell.x0 = Math.min(cell.x0, x - side); cell.x1 = Math.max(cell.x1, x + side);
    cell.y0 = Math.min(cell.y0, y); cell.y1 = Math.max(cell.y1, y + height * tall);
    cell.z0 = Math.min(cell.z0, z - side); cell.z1 = Math.max(cell.z1, z + side);
  }
  const cells = [...found.values()].sort((a, b) => a.key - b.key);
  for (const cell of cells) {
    cell.from = trees.length;
    cell.count = cell.rows.length;
    for (const row of cell.rows) trees.push(row);
    cell.rows = undefined;
  }
  return { trees, cells };
}

/** 물의 거울을 그리는 동안 참이다. 거울에는 가까운 모형(tree-near.js)이 없어 접어 둔 그림을 펴서 그린다. */
export const treeMirror = { value: false };
/** 나무 그림을 그리는 끝. (x, y, z)는 재는 가운데, w는 미터다. 땅에서는 카메라에서 재고, 위에서 볼 때는 화면 가운데의 땅에서 잰다. */
export const treeEnd = { value: new THREE.Vector4(0, 0, 0, walk.tree.end.m) };
const sight = new THREE.Frustum(), lens = new THREE.Matrix4(), box = new THREE.Box3();
/** 이 카메라의 끝과 시야를 정한다. 위에서 보는 모습으로 바뀌는 동안(`mapShare`)에는 두 끝 사이를 옮겨 간다. */
export function aim(camera, battle) {
  const { elements: e } = camera.matrixWorld, { mapAerial, mapHeight, mapShare = 1, mirror, mirrorEnd = Infinity } = camera.userData, { value } = treeEnd;
  treeMirror.value = Boolean(mirror);
  const above = !battle && (!camera.isPerspectiveCamera || mapAerial === true && !mirror) ? mapShare : 0;
  const near = Math.min(battle ? fight.tree.end.m : walk.tree.end.m, mirrorEnd);
  value.set(e[12], e[13], e[14], near);
  if (above) {
    const far = above * (mapHeight || Math.max(0, e[13])) / Math.max(.2, e[9]);
    value.set(e[12] - e[8] * far, e[13] - e[9] * far, e[14] - e[10] * far, near + (walk.tree.end.above - near) * above);
  }
  sight.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
}
/** 칸마다 보낼 구간. `pick(camera)` 은 이번 카메라에 쓰지 않을 칸을 `asleep` 에 적는다. 그림자에는 화면을 보는 카메라 `viewer` 만 받아 나무를 그리는 끝 밖의 칸만 뺀다: 화면 밖이거나 가린 나무의 그림자도 화면에 든다.
 * 그림자의 끝은 지도의 기준 눈과 거기에 더한 눈 `anchor`(shadow-seat.js)에서 잰다. 끝 밖이라 뺀 칸은 `tooFar` 로 적어, 눈이 얼마나 움직여도 되는지 part-spans.js 가 잰다. 덧붙일 때 이미 지도에 있는 칸은 1로 적어 다시 그리지 않는다.
 * 로딩에서 한 번 그려 보는 카메라에는 아무것도 묻지 않는다. `folded` 는 칸마다 그림을 다 접은 나무의 수다. 모두 접은 칸은 모형이 서 있어 보내지 않는다. */
function spansOf(cells, group, far, folded) {
  const count = cells.length, boxes = new Float32Array(count * 6), sizes = new Uint32Array(count * steps), start = new Uint32Array(count), asleep = new Uint8Array(count);
  cells.forEach((cell, i) => {
    boxes.set([cell.x0, cell.y0, cell.z0, cell.x1, cell.y1, cell.z1], i * 6);
    start[i] = cell.from * 6;
    sizes[i * steps] = cell.count * 6;
  });
  const spans = { count, boxes, sizes, start, asleep, whole: true, beyond: true, castEnd: walk.tree.end.m, pick(camera, viewer, anchor) {
    asleep.fill(0);
    const eye = camera ?? viewer;
    if (!eye && !anchor || eye?.userData.flightPreparation) return;
    // 본 그림의 셰이더가 읽는 끝은 늘 보는 카메라의 것이다. 지도의 기준 눈은 칸을 고르는 데만 쓴다.
    if (eye) aim(eye, far.battle);
    const fixed = camera ? undefined : anchor, end = treeEnd.value, reach = fixed ? (far.battle ? fight : walk).tree.end.m : treeEnd.value.w, furthest = camera ? reach : reach * (1 + hold);
    const { elements: place } = group.matrixWorld, x = place[12], y = place[13], z = place[14];
    spans.castEnd = reach;
    for (let i = 0; i < count; i++) {
      if (fixed) {
        const out = seatTurn(fixed, boxes, i * 6, x, y, z, furthest);
        if (out) asleep[i] = out < 0 ? 1 : tooFar;
        continue;
      }
      const cell = cells[i];
      if (camera && !treeMirror.value && folded[i] === cell.count) { asleep[i] = 1; continue; }
      box.min.set(cell.x0 + x, cell.y0 + y, cell.z0 + z);
      box.max.set(cell.x1 + x, cell.y1 + y, cell.z1 + z);
      // 그림자 지도는 눈이 조금 움직이는 동안 그대로 쓴다. 그만큼 먼 칸까지 담는다.
      if (box.distanceToPoint(end) >= furthest) asleep[i] = camera ? 1 : tooFar;
      else if (camera && (!sight.intersectsBox(box) || coveredByBuildings(camera, box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z))) asleep[i] = 1;
    }
  } };
  return spans;
}

/** 고친 값만 올린다. 이어진 나무는 한 구간으로 잇고, 오래 그리지 않아 구간이 쌓인 조각은 통째로 올린다. */
function send(attribute, at, count) {
  const { updateRanges } = attribute, last = updateRanges.at(-1);
  if (last && at >= last.start && at <= last.start + last.count + 64) last.count = Math.max(last.count, at + count - last.start);
  else if (updateRanges.length >= 32) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, attribute.array.length); }
  else attribute.addUpdateRange(at, count);
  attribute.needsUpdate = true;
}

const { toHalfFloat } = THREE.DataUtils;
/** 한 그루의 네 꼭짓점에 같은 값을 적는다. */
function four(array, at, a, b, c, d) {
  const size = d === undefined ? 3 : 4;
  for (let to = at * 4 * size, end = to + 4 * size; to < end; to += size) { array[to] = a; array[to + 1] = b; array[to + 2] = c; if (size === 4) array[to + 3] = d; }
}
const corners = [0, 2, 1, 2, 3, 1];

/** 나무마다 꼭짓점 넷인 도형. `treeShape` 는 폭, 높이, 돌린 각, 수종 × 4 + 귀의 번호이고 셰이더(vegetation.js)가 이 값으로 나무의 행렬을 만든다. */
function* shapeSteps(trees, tilts, tone) {
  const total = trees.length, index = new (total * 4 > 65535 ? Uint32Array : Uint16Array)(total * 6), one = toHalfFloat(1);
  const positions = new Float32Array(total * 12), normals = new Int8Array(total * 16), shapes = new Uint16Array(total * 16), tones = new Uint16Array(total * 16), slopes = new Int16Array(total * 8);
  const color = at => { const { r, g, b } = tone(trees[at]); four(tones, at, toHalfFloat(r), toHalfFloat(g), toHalfFloat(b), one); };
  for (let at = 0; at < total; at++) {
    if (at % plantStep === plantStep - 1) yield;
    const { x, y, z, spread, height, turn, variant } = trees[at];
    four(positions, at, x, y, z);
    four(normals, at, 0, 0, 127, 0);
    four(shapes, at, toHalfFloat(spread), toHalfFloat(height), toHalfFloat(turn), 0);
    color(at);
    for (let corner = 0; corner < 4; corner++) {
      shapes[(at * 4 + corner) * 4 + 3] = toHalfFloat(variant * 4 + corner);
      slopes[(at * 4 + corner) * 2] = tilts[at * 2]; slopes[(at * 4 + corner) * 2 + 1] = tilts[at * 2 + 1];
    }
    for (let i = 0; i < 6; i++) index[at * 6 + i] = at * 4 + corners[i];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 4, true));
  geometry.setAttribute('color', half(tones));
  geometry.setAttribute('treeShape', half(shapes));
  geometry.setAttribute('treeSlope', new THREE.BufferAttribute(slopes, 2, true));
  geometry.setAttribute('lodDither', new THREE.BufferAttribute(new Float32Array(total * 4).fill(-1), 1));
  return { geometry: geometry.setIndex(new THREE.BufferAttribute(index, 1)), color };
}

/** 조각의 나무 그림. `paint(row)` 는 그 나무의 색이고, `repaints` 는 철마다 색을 다시 칠하는지다. */
export function* pictureSteps(group, { trees, cells }, { material, shade, paint, repaints }) {
  const total = trees.length, tilts = new Int16Array(total * 2);
  trees.forEach(({ slope }, at) => { if (slope) for (const axis of [0, 1]) tilts[at * 2 + axis] = Math.round(Math.max(-1, Math.min(1, slope[axis])) * 32767); });
  const { geometry, color } = yield* shapeSteps(trees, tilts, paint), { lodDither: share, color: tones } = geometry.attributes, { array: fades } = share;
  // 이 값들은 심은 뒤에도 고치므로 GPU에 올린 뒤에도 페이지에 남긴다(webgl-resources.js keepOnGpuOnly).
  for (const kept of repaints ? [share, tones] : [share]) kept.onUpload = () => kept;
  const homes = new Uint16Array(total), folded = new Uint16Array(cells.length);
  cells.forEach(({ from, count }, i) => homes.fill(i, from, from + count));
  const edge = geometry.boundingBox = new THREE.Box3();
  for (const { x0, y0, z0, x1, y1, z1 } of cells) { edge.min.min(box.min.set(x0, y0, z0)); edge.max.max(box.max.set(x1, y1, z1)); }
  geometry.boundingSphere = edge.getBoundingSphere(new THREE.Sphere());
  const mesh = new THREE.Mesh(geometry, material);
  mesh.customDepthMaterial = shade;
  mesh.frustumCulled = true;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.name = 'Distant trees';
  const far = {
    mesh, battle: false,
    /** 모형이 넘겨받은 몫. -1 이면 그림이 모두 보이고 -2 면 모두 접힌다. 바뀌었으면 참이다. */
    fade(at, value) {
      if (fades[at * 4] === value) return false;
      folded[homes[at]] += Number(value <= -2) - Number(fades[at * 4] <= -2);
      fades.fill(value, at * 4, at * 4 + 4);
      send(share, at * 4, 4);
      return true;
    },
    unfade() {
      folded.fill(0);
      for (let at = 0; at < total; at++) {
        fades.fill(trees[at].felled ? gone : -1, at * 4, at * 4 + 4);
        folded[homes[at]] += Number(trees[at].felled === true);
      }
      share.clearUpdateRanges();
      share.addUpdateRange(0, fades.length);
      share.needsUpdate = true;
    },
    /** 나무의 행렬을 `into` 의 `slot` 번째 자리에 적는다. 가까운 모형이 같은 자리에 선다. */
    place(at, into, slot) {
      const { x, y, z, spread, height, turn } = trees[at], to = slot * 16, cos = Math.cos(turn) * spread, sin = Math.sin(turn) * spread;
      into.fill(0, to, to + 16);
      into[to] = into[to + 10] = cos; into[to + 2] = -sin; into[to + 8] = sin; into[to + 5] = height;
      into[to + 12] = x; into[to + 13] = y; into[to + 14] = z; into[to + 15] = 1;
    },
    slope(at, into, slot) { into[slot * 2] = tilts[at * 2]; into[slot * 2 + 1] = tilts[at * 2 + 1]; },
    repaint(list) { for (const at of list) color(at); tones.needsUpdate = true; },
    bury(at) { far.fade(at, gone); },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      shade.dispose();
    },
  };
  geometry.userData.spans = spansOf(cells, group, far, folded);
  group.add(mesh);
  yield;
  return far;
}

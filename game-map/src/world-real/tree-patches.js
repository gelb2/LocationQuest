// 정본: [나무 수와 비용](../../../design/RENDERING-STRATEGY-CANON.md#나무-수와-비용)
// 먼 나무 그림. 조각의 나무를 메시 하나에 64m 칸의 차례로 담는다. 그릴 때는 끝, 화면 밖, 오클루전을 칸마다 가리고, 본 화면은 남은 칸의 나무를 하나씩 더 가려 남은 구간만 한 명령으로 보낸다(part-spans.js).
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
/** 나무를 하나씩 고를 때 메시 하나가 보내는 이어진 구간의 상한과 칸 하나의 상한. 넘으면 그 칸은 통째로 보낸다. */
export const pieceRules = { most: 56, cell: 12 };
/** 쓰지 않는 자리의 시작. 시작은 늘 오름차순이다. */
const unused = 0xffffffff;
/** 고른 나무의 구간을 적는 자리. 그리는 동안에만 쓰므로 모든 조각이 함께 쓴다. 조각을 지을 때만 늘린다. */
const parts = { room: 0, boxes: undefined, sizes: undefined, start: undefined, asleep: undefined };
function widenParts(room) {
  if (room <= parts.room) return;
  parts.room = room;
  parts.boxes = new Float32Array(room * 6); parts.sizes = new Uint32Array(room * steps); parts.start = new Uint32Array(room).fill(unused); parts.asleep = new Uint8Array(room);
}
/** 칸에 걸친 시야의 면. 면마다 넷(방향과 거리)이다. */
const edges = new Float64Array(24);
/** 칸 하나에서 화면에 들고, 끝 안이고, 건물에 가리지 않은 나무를 차례대로 고른다. 이어진 나무는 한 구간이다. `n` 번째 자리부터 적고 구간의 수를 돌려준다. `cap` 을 넘으면 -1 이다.
 * 상자는 칸을 만든 상자와 같다. 칸이 다 들어온 시야의 면과 끝은 나무마다 다시 재지 않는다. */
function treesOf(trees, cell, place, camera, n, cap) {
  const { planes } = sight, { boxes, sizes, start } = parts, px = place[12], py = place[13], pz = place[14], { x: ex, y: ey, z: ez, w: reach } = treeEnd.value;
  const cx0 = cell.x0 + px, cy0 = cell.y0 + py, cz0 = cell.z0 + pz, cx1 = cell.x1 + px, cy1 = cell.y1 + py, cz1 = cell.z1 + pz;
  let sides = 0;
  for (let p = 0; p < 6; p++) {
    const { normal: { x, y, z }, constant } = planes[p];
    if (x * (x > 0 ? cx0 : cx1) + y * (y > 0 ? cy0 : cy1) + z * (z > 0 ? cz0 : cz1) + constant >= 0) continue;
    edges[sides] = x; edges[sides + 1] = y; edges[sides + 2] = z; edges[sides + 3] = constant; sides += 4;
  }
  const wx = Math.max(ex - cx0, cx1 - ex), wy = Math.max(ey - cy0, cy1 - ey), wz = Math.max(ez - cz0, cz1 - ez), ends = wx * wx + wy * wy + wz * wz >= reach * reach;
  let runs = 0, last = -2;
  for (let at = cell.from, stop = at + cell.count; at < stop; at++) {
    const row = trees[at], side = row.spread * wide, x0 = row.x - side + px, x1 = row.x + side + px, y0 = row.y + py, y1 = y0 + row.height * tall, z0 = row.z - side + pz, z1 = row.z + side + pz;
    let out = false;
    for (let p = 0; p < sides && !out; p += 4) out = edges[p] * (edges[p] > 0 ? x1 : x0) + edges[p + 1] * (edges[p + 1] > 0 ? y1 : y0) + edges[p + 2] * (edges[p + 2] > 0 ? z1 : z0) + edges[p + 3] < 0;
    if (out) continue;
    if (ends) {
      const dx = Math.max(x0 - ex, 0, ex - x1), dy = Math.max(y0 - ey, 0, ey - y1), dz = Math.max(z0 - ez, 0, ez - z1);
      if (dx * dx + dy * dy + dz * dz >= reach * reach) continue;
    }
    if (coveredByBuildings(camera, x0, y0, z0, x1, y1, z1)) continue;
    if (at !== last + 1) {
      if (runs >= cap) return -1;
      const i = n + runs++, b = i * 6;
      start[i] = at * 6; sizes[i * steps] = 0;
      boxes[b] = boxes[b + 1] = boxes[b + 2] = Infinity; boxes[b + 3] = boxes[b + 4] = boxes[b + 5] = -Infinity;
    }
    const i = n + runs - 1, b = i * 6;
    sizes[i * steps] += 6;
    boxes[b] = Math.min(boxes[b], x0 - px); boxes[b + 1] = Math.min(boxes[b + 1], y0 - py); boxes[b + 2] = Math.min(boxes[b + 2], z0 - pz);
    boxes[b + 3] = Math.max(boxes[b + 3], x1 - px); boxes[b + 4] = Math.max(boxes[b + 4], y1 - py); boxes[b + 5] = Math.max(boxes[b + 5], z1 - pz);
    last = at;
  }
  return runs;
}
/** 본 화면에서 `asleep` 이 아닌 칸을 나무 단위로 다시 고른다. `parts` 에 적은 구간의 수를 돌려주고, 뺀 나무가 없으면 -1 이다.
 * 이어진 구간은 칸만 고를 때의 수와 `pieceRules.most` 가운데 큰 쪽을 넘지 않는다. `ahead` 는 뒤에 남은 칸들이 이루는 구간의 수다. */
function thin(trees, cells, asleep, place, camera) {
  const count = cells.length, { boxes, sizes, start, room } = parts;
  let ahead = 0, left = 0, n = 0, made = 0, end = -1, less = false;
  for (let i = 0; i < count; i++) if (!asleep[i]) { left++; if (!i || asleep[i - 1]) ahead++; }
  for (let i = 0; i < count; i++) {
    if (asleep[i]) continue;
    left--;
    if (!i || asleep[i - 1]) ahead--;
    // 이어진 다음 칸은 이 칸의 끝 나무가 빠지면 제 구간을 새로 연다.
    const cell = cells[i], next = i + 1 < count && !asleep[i + 1] ? 1 : 0, cap = Math.min(pieceRules.cell, room - n - left, pieceRules.most - made - ahead - next);
    const runs = cap < 0 ? -1 : treesOf(trees, cell, place, camera, n, cap), from = n;
    if (runs < 0) {
      const b = n * 6;
      start[n] = cell.from * 6; sizes[n * steps] = cell.count * 6;
      boxes[b] = cell.x0; boxes[b + 1] = cell.y0; boxes[b + 2] = cell.z0; boxes[b + 3] = cell.x1; boxes[b + 4] = cell.y1; boxes[b + 5] = cell.z1;
      n++;
    } else {
      n += runs;
      less ||= runs !== 1 || sizes[from * steps] !== cell.count * 6;
    }
    for (let k = from; k < n; k++) { if (start[k] !== end) made++; end = start[k] + sizes[k * steps]; }
  }
  start.fill(unused, n);
  return less ? n : -1;
}
/** 칸마다 보낼 구간. `pick(camera)` 은 이번 카메라에 쓰지 않을 칸을 `asleep` 에 적는다. 그림자에는 화면을 보는 카메라 `viewer` 만 받아 나무를 그리는 끝 밖의 칸만 뺀다: 화면 밖이거나 가린 나무의 그림자도 화면에 든다.
 * 그림자의 끝은 지도의 기준 눈과 거기에 더한 눈 `anchor`(shadow-seat.js)에서 잰다. 끝 밖이라 뺀 칸은 `tooFar` 로 적어, 눈이 얼마나 움직여도 되는지 part-spans.js 가 잰다. 덧붙일 때 이미 지도에 있는 칸은 1로 적어 다시 그리지 않는다.
 * 로딩에서 한 번 그려 보는 카메라에는 아무것도 묻지 않는다. `folded` 는 칸마다 그림을 다 접은 나무의 수다. 모두 접은 칸은 모형이 서 있어 보내지 않는다.
 * 원근으로 그리는 본 화면에서는 남은 칸을 나무 단위로 한 번 더 고른다. 구간이 늘어나므로 여러 구간을 한 명령으로 보내는 그래픽 연결에서만 한다. 그동안만 목록이 `parts` 를 가리키고, 그린 뒤와 다음에 고르기 전에 `rest` 가 칸의 목록으로 되돌린다. */
function spansOf(trees, cells, group, far, folded) {
  // 보낼 자리는 붙일 때 `start` 의 길이로 잡는다(part-spans.js attach). 나무로 나눈 구간까지 담을 길이로 둔다.
  const count = cells.length, room = count + pieceRules.most, boxes = new Float32Array(count * 6), sizes = new Uint32Array(count * steps), start = new Uint32Array(room).fill(unused), asleep = new Uint8Array(count);
  let many = false;
  widenParts(room);
  cells.forEach((cell, i) => {
    boxes.set([cell.x0, cell.y0, cell.z0, cell.x1, cell.y1, cell.z1], i * 6);
    start[i] = cell.from * 6;
    sizes[i * steps] = cell.count * 6;
  });
  const spans = { count, boxes, sizes, start, asleep, whole: true, beyond: true, castEnd: walk.tree.end.m, connect(_, multi) { many = multi; }, rest() {
    if (spans.start === start) return;
    spans.count = count; spans.boxes = boxes; spans.sizes = sizes; spans.start = start; spans.asleep = asleep;
  }, pick(camera, viewer, anchor) {
    spans.rest();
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
    if (!many || !camera?.isPerspectiveCamera || treeMirror.value) return;
    const n = thin(trees, cells, asleep, place, camera);
    if (n < 0) return;
    spans.count = n; spans.boxes = parts.boxes; spans.sizes = parts.sizes; spans.start = parts.start; spans.asleep = parts.asleep;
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
  const spans = geometry.userData.spans = spansOf(trees, cells, group, far, folded);
  mesh.onAfterRender = () => spans.rest();
  group.add(mesh);
  yield;
  return far;
}

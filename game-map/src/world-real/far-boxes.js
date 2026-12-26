// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅) · [안개와 그리는 끝](../../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 먼 건물 상자. 조각 너머의 건물마다 상자 하나이고 모두 한 번에 그린다. 겨눈 곳에서 정한 거리 안의 것만 골라 담는다.
import * as THREE from 'three';
import { nearTiles, tileLeft } from './far-ground-grid.js';
import { toneCount } from './far-box-file.js';
import { touch } from './picture-size.js';

export const boxReach = 2600;
/** 첫 화면의 비행에서 먼 건물 상자를 그리는 거리(m). */
const flightBoxes = 15500, boxStep = 240;
// 전투에서 한 프레임에 살펴보는 상자와 적는 상자의 수. 휴대폰 전투가 한 번에 고르는 상자가 들어갈 자리.
const boxesSeen = 1500, boxesWritten = 800, battleRoom = 16384;
// 이 거리(m) 안의 지은 조각만 상자를 뺀다. 조각은 560m 밖에서 내려간다.
const leaveOut = 440, leanStep = 100;
// 땅에서 보는 탐색은 이만큼 갈 때마다 상자를 다시 고른다. 간격이 짧을수록 그리는 끝 밖의 상자를 덜 보낸다.
const groundStep = 60;

// 광주시의 상자에는 건물의 색이 없다. 위에서 본 벽과 지붕의 색을 차례로 돌려 쓴다. 지붕의 마지막은 경사 지붕이다.
const plainWalls = ['#d9d6cf', '#cfc9bd', '#e4e2dc', '#bfc3c4', '#d3c7b4'], plainRoofs = ['#c6c4bd', '#c6c4bd', '#b9b8b2', '#7fa38b', '#7b98ab', '#8b6d5c'];
export const plainTone = (i, pitched) => i % 5 * toneCount + (pitched ? 5 : i * 7 % 5);

/** 상자의 색 번호가 고르는 색(선형)과 건물마다 다른 밝기. 벽의 넷째 값은 창의 몫이다. */
export function boxTones({ walls, roofs }) {
  const fill = (list, Type) => Array.from({ length: toneCount }, (_, i) => new Type(...list[i] ?? []));
  if (walls) return { farWalls: { value: fill(walls, THREE.Vector4) }, farRoofs: { value: fill(roofs, THREE.Vector3) }, farShade: { value: new THREE.Vector2(.86, .20) } };
  const linear = (hex, by) => new THREE.Color(hex).toArray().map(value => value * by);
  // Walls without their windows read lighter than the tiles' facades, so they are toned down.
  return { farWalls: { value: fill(plainWalls.map(hex => [...linear(hex, 1), 0]), THREE.Vector4) }, farRoofs: { value: fill(plainRoofs.map(hex => linear(hex, .85)), THREE.Vector3) },
    farShade: { value: new THREE.Vector2(.60, .12) } };
}

/** 건물 상자를 고르는 거리. 땅에서는 다시 고르기 전에 가는 거리(탐색 60m, 휴대폰 전투 100m)에 20m를 더한 만큼 그리는 끝보다 멀리 고른다.
 * 그리는 끝은 매 프레임 조금씩 바뀐다. 50m 단위로 올려 그때마다 다시 고르지 않는다. */
export function boxPick({ outer, battle, touch }) {
  if (battle) return touch ? Math.min(1850, Math.ceil((outer + leanStep + 20) / 50) * 50) : 1850;
  return outer >= 1e9 ? outer : Math.min(1850, Math.ceil((outer + groundStep + 20) / 50) * 50);
}

/** `veil` 은 하늘에서 보는 탐색의 안개가 다 덮는 거리(m)다. */
export function farBoxes(meta, boxes, [east0, north0], models, { veil, phone = touch }) {
  // A box for each building past the tiles: top and four sides, one draw for all of them.
  const shape = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), kept = [0, 1, 2, 4, 5];
  const box = new THREE.InstancedBufferGeometry();
  for (const name of ['position', 'normal']) box.setAttribute(name, shape.attributes[name]);
  box.setIndex(kept.flatMap(group => [...shape.index.array.slice(group * 6, group * 6 + 6)]));
  shape.dispose();
  const { west: boxWest = meta.west, north: boxNorth = meta.north, span: boxSpan = meta.span } = meta.boxes;
  const step = boxSpan / 65535, boxX = boxWest - east0, boxZ = north0 - boxNorth;
  const placed = new THREE.Vector2(Infinity, Infinity), seenFrom = new THREE.Vector2(Infinity, Infinity);
  const bearing = new THREE.Vector3(), seenAlong = new THREE.Vector3();
  const view = new THREE.Frustum(), viewMatrix = new THREE.Matrix4(), district = new THREE.Box3();
  let room = 0, pickedFor = {};
  function grow(need) {
    if (room) box.dispose();
    room = Math.max(4096, 2 ** Math.ceil(Math.log2(need)));
    for (const [name, width] of [['farBox', 4], ['farSide', 3]]) {
      box.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(room * width), width).setUsage(THREE.DynamicDrawUsage));
    }
  }
  // The city is bucketed once. The flight reads only the districts along the view, with room to move between picks.
  // 상자의 번호는 칸의 차례로 한 배열에 잇고 칸이 시작하는 곳만 적는다. 칸마다 배열을 두면 도시 전체가 배로 자리를 쓴다.
  const bucket = 480, across = Math.ceil(boxSpan / bucket), starts = new Uint32Array(across * across + 1), cellOf = new Int32Array(boxes.count).fill(-1);
  for (let i = 0; i < boxes.count; i++) {
    const x = boxes.x[i] * step, z = boxes.z[i] * step;
    if (models?.some(([, mx, mz, radius]) => (x + boxX - mx) ** 2 + (z + boxZ - mz) ** 2 < radius * radius)) continue;
    cellOf[i] = Math.min(across - 1, Math.floor(z / bucket)) * across + Math.min(across - 1, Math.floor(x / bucket));
    starts[cellOf[i] + 1]++;
  }
  for (let cell = 1; cell < starts.length; cell++) starts[cell] += starts[cell - 1];
  const sorted = new Uint32Array(starts.at(-1)), next = starts.slice();
  for (let i = 0; i < boxes.count; i++) if (cellOf[i] >= 0) sorted[next[cellOf[i]]++] = i;
  const found = [];
  // 하늘에서 보는 탐색은 격자의 끝에서 안개가 다 덮는다. 다시 고르기 전에 움직이는 거리와 건물의 반을 더한 곳까지만 고른다.
  const veiled = veil + boxStep + 100;
  function pick(camera, target, inner, outer, cells, cx, cz, size, aerial, flight) {
    job.on = false;
    placed.set(target.x, target.z);
    const eye = aerial ? camera.position : target;
    seenFrom.set(eye.x, eye.z);
    seenAlong.copy(bearing);
    const reach = Math.min(!aerial ? boxReach : flight ? flightBoxes : veiled + Math.hypot(eye.x - target.x, eye.z - target.z), outer), limit = reach ** 2;
    const seen = aerial && !flight ? veiled ** 2 : Infinity;
    if (aerial) view.setFromProjectionMatrix(viewMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    found.length = 0;
    const bounds = start => Math.max(0, Math.min(across - 1, Math.floor(start / bucket)));
    const c0 = bounds(eye.x - boxX - reach), c1 = bounds(eye.x - boxX + reach);
    const r0 = bounds(eye.z - boxZ - reach), r1 = bounds(eye.z - boxZ + reach);
    for (let row = r0; row <= r1; row++) for (let col = c0; col <= c1; col++) {
      const first = starts[row * across + col], last = starts[row * across + col + 1];
      if (first === last) continue;
      const x0 = boxX + col * bucket, z0 = boxZ + row * bucket;
      let stride = 1, keepTall = 0;
      if (aerial) {
        const pad = 1200;
        district.min.set(x0 - pad, -12, z0 - pad);
        district.max.set(x0 + bucket + pad, 920, z0 + bucket + pad);
        if (!view.intersectsBox(district)) continue;
        const x = x0 + bucket / 2, z = z0 + bucket / 2;
        const distance = Math.min(Math.hypot(x - eye.x, z - eye.z), Math.hypot(x - target.x, z - target.z));
        stride = distance < 1600 ? 1 : distance < 3200 ? 2 : distance < 5500 ? 5 : distance < 8500 ? 12 : 24;
        keepTall = distance < 4400 ? 48 : distance < 8500 ? 90 : 150;
      }
      for (let n = first; n < last; n++) {
        const i = sorted[n];
        if (i % stride !== 0 && boxes.height[i] < keepTall) continue;
        const x = boxX + boxes.x[i] * step, z = boxZ + boxes.z[i] * step;
        const near = (x - target.x) ** 2 + (z - target.z) ** 2;
        if (near >= seen || (aerial ? (x - eye.x) ** 2 + (z - eye.z) ** 2 : near) >= limit) continue;
        const column = Math.floor((x - cx) / size), line = Math.floor((z - cz) / size);
        if (near < inner ** 2 && column >= 0 && column < 5 && line >= 0 && line < 5 && cells >> (line * 5 + column) & 1) continue;
        found.push(i);
      }
    }
    if (found.length > room) grow(found.length);
    write(0, found.length);
    send();
  }
  function write(from, to) {
    const { farBox, farSide } = box.attributes, own = farBox.array, side = farSide.array;
    for (let at = from; at < to; at++) {
      const i = found[at];
      own[at * 4] = boxX + boxes.x[i] * step;
      own[at * 4 + 1] = boxZ + boxes.z[i] * step;
      own[at * 4 + 2] = boxes.turn[i] * Math.PI / 256;
      own[at * 4 + 3] = boxes.tall.get(i) ?? boxes.height[i] / 2;
      side[at * 3] = boxes.width[i] / 2;
      side[at * 3 + 1] = boxes.depth[i] / 2;
      side[at * 3 + 2] = boxes.tone[i];
    }
  }
  function send() {
    for (const name in box.attributes) {
      const attribute = box.attributes[name];
      if (!attribute.isInstancedBufferAttribute) continue;
      attribute.clearUpdateRanges();
      if (found.length) attribute.addUpdateRange(0, found.length * attribute.itemSize);
      attribute.needsUpdate = true;
    }
    box.instanceCount = found.length;
  }
  // 전투 중에 다시 고르는 상자. 한 프레임에 정한 수만 보고 적는다. 다 적을 때까지 GPU 는 앞 목록을 그린다.
  const job = { on: false, x: 0, z: 0, limit: 0, cells: 0, west: 0, north: 0, size: 0, c0: 0, c1: 0, r1: 0, row: 0, col: 0, item: 0, written: 0 };
  const bucketAt = metres => Math.max(0, Math.min(across - 1, Math.floor(metres / bucket)));
  function begin(target, reach, mask, west, north, size) {
    placed.set(target.x, target.z);
    found.length = 0;
    const c0 = bucketAt(target.x - boxX - reach), row = bucketAt(target.z - boxZ - reach);
    Object.assign(job, { on: true, x: target.x, z: target.z, limit: reach ** 2, cells: mask, west, north, size,
      c0, c1: bucketAt(target.x - boxX + reach), r1: bucketAt(target.z - boxZ + reach), row, col: c0, item: 0, written: 0 });
  }
  function advance() {
    let left = boxesSeen;
    while (left > 0 && job.row <= job.r1) {
      const first = starts[job.row * across + job.col], many = starts[job.row * across + job.col + 1] - first;
      for (; left > 0 && job.item < many; left--) {
        const i = sorted[first + job.item++], x = boxX + boxes.x[i] * step, z = boxZ + boxes.z[i] * step;
        if ((x - job.x) ** 2 + (z - job.z) ** 2 >= job.limit) continue;
        const column = Math.floor((x - job.west) / job.size), line = Math.floor((z - job.north) / job.size);
        if (column >= 0 && column < 5 && line >= 0 && line < 5 && job.cells >> (line * 5 + column) & 1) continue;
        found.push(i);
      }
      if (job.item < many) return;
      job.item = 0;
      if (++job.col > job.c1) { job.col = job.c0; job.row++; }
    }
    if (job.row <= job.r1) return;
    if (found.length > room) {
      // 새 버퍼에는 앞 목록이 없으므로 한 번에 적는다.
      grow(found.length);
      write(0, found.length);
      job.on = false;
      send();
    } else if (left === boxesSeen || !found.length) {
      const to = Math.min(found.length, job.written + boxesWritten);
      write(job.written, to);
      job.written = to;
      if (to === found.length) { job.on = false; send(); }
    }
  }
  grow(phone ? battleRoom : 4096);
  box.instanceCount = 0;
  return {
    geometry: box,
    /** 겨눈 곳이나 눈이 정한 거리를 넘게 움직였거나 조건이 바뀌었으면 상자를 다시 고른다. */
    follow(camera, target, { inner, outer, cells, corner, size, battle, flight, aerial }) {
      if (aerial) camera.getWorldDirection(bearing);
      const moved = aerial && (Math.hypot(camera.position.x - seenFrom.x, camera.position.z - seenFrom.y) > boxStep ||
        bearing.dot(seenAlong) < .9988);
      // A changing tile mask already takes effect in the shader. Keep a wider set of distant boxes
      // around the tank so the same boxes stay ready while tiles join or the tank crosses the edge.
      // A phone draws these boxes for the whole battle, so it leaves out the ones inside the nearest standing tiles.
      // Those tiles draw to the end of the view themselves.
      const shaderMask = battle || flight, lean = battle && phone && !flight;
      const near = lean ? Infinity : shaderMask ? -1 : inner, reach = boxPick({ outer, battle, touch: phone });
      const mask = lean ? nearTiles(cells, corner, size, target, leaveOut) : shaderMask ? 0 : cells;
      const changed = lean ? tileLeft(pickedFor, cells, corner, size) : !flight && pickedFor.cells !== mask;
      const shifted = !shaderMask && (pickedFor.x !== corner[0] || pickedFor.z !== corner[1]);
      const stepped = Math.hypot(target.x - placed.x, target.z - placed.y);
      const fresh = moved || shifted || changed || pickedFor.inner !== near || pickedFor.outer !== reach || pickedFor.size !== size ||
        pickedFor.aerial !== aerial || pickedFor.flying !== flight || stepped > (battle || outer >= 1e9 ? boxStep : groundStep);
      if (fresh || lean && !job.on && stepped > leanStep) {
        Object.assign(pickedFor, { inner: near, outer: reach, cells: mask, x: corner[0], z: corner[1], size, aerial, flying: flight });
        if (fresh) pick(camera, target, near, reach, mask, corner[0], corner[1], size, aerial, flight);
        else begin(target, reach, mask, corner[0], corner[1], size);
      }
      if (job.on) advance();
    },
  };
}

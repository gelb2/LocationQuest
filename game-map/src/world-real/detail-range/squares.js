// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 합친 메시 하나를 칸으로 나눈다. 터치 기기는 60m, 데스크톱은 120m다.
import * as THREE from 'three';
import { mapBuffers } from '../../mapped/buffer-pool.js';
import { rankTriangles, steps } from '../span-ranks.js';
import { drain } from '../steps.js';
import { boardLots } from './boards.js';
import { followFallen } from './fallen.js';

/** 칸의 한 변(m). 칸마다 메시를 두는 기기는 그리기 명령이 늘지 않게 크게, 한 명령으로 보내는 기기는 화면 밖을 더 빼게 작게 나눈다. 작은 칸은 큰 칸을 꼭 넷으로 가른 것이다. 가까운지는 제 칸(`box`)까지의 거리로 정하고, 간판만 큰 칸까지의 거리를 함께 본다(boards.js). */
const cell = 120, packedCell = cell / 2;

// 생성 함수 안의 반복은 최적화가 늦어 좌표마다 수를 새로 담는다. 꼭짓점을 도는 일은 따로 둔 함수에서 지역 변수로 한다.
function boundsOf(at, indices, box) {
  let west = Infinity, low = Infinity, north = Infinity, east = -Infinity, high = -Infinity, south = -Infinity;
  for (let i = 0; i < indices.length; i++) {
    const v = indices[i] * 3, x = at[v], y = at[v + 1], z = at[v + 2];
    if (x < west) west = x;
    if (x > east) east = x;
    if (y < low) low = y;
    if (y > high) high = y;
    if (z < north) north = z;
    if (z > south) south = z;
  }
  box.min.set(west, low, north);
  box.max.set(east, high, south);
}

const spareKeys = [];
/** 얇은 띠와 턱이 대부분인 메시. 멀어서 2화소가 안 되는 것은 터치 기기에서 보내지 않는다. 글자와 유리는 거리로만 거른다. */
const ranked = new Set(['Building trims', 'Shop trims']);
const chunk = 1500;

const row = 4096;
/** 작은 칸의 번호로 그것이 든 큰 칸의 번호를 찾는다. */
const homeOf = key => { const south = ((key % row) + row * 1.5) % row - row / 2; return Math.floor((key - south) / row / 2) * row + Math.floor(south / 2); };

/** 색의 네 번째 칸에 넓힐 쪽이 적힌 삼각형(난간 갓돌과 처마 테두리)은 모든 단계에 남긴다. 멀어지면 셰이더가 한 화소로 넓혀 그리는 것이라(thin-parts.js) 폭으로 거르면 지붕 테두리가 통째로 사라진다. */
function keepLedges({ array }, from, to, kept) {
  const full = array instanceof Uint8Array ? 254 : THREE.DataUtils.toHalfFloat(254 / 255);
  for (let i = from; i < to; i += 3) if (array[i * 4 + 3] < full) kept[i / 3] = steps - 1;
}

/** 색인이 없는 장식의 삼각형마다 몇 단계까지 남는지 적는다. 앞 삼각형과 꼭짓점을 나누지 않는 자리에서 끊어 한 번에 1,500개쯤 본다. */
function* rankSteps({ position: { array: at }, color }, count, kept) {
  const corners = Uint32Array.from({ length: Math.min(count, chunk * 6) }, (_, i) => i);
  /** 삼각형 `i` 가 바로 앞 둘과 꼭짓점을 나누는지. */
  const joins = i => {
    for (let a = i; a < i + 3; a++) for (let b = i - 6; b < i; b++) if (at[a * 3] === at[b * 3] && at[a * 3 + 1] === at[b * 3 + 1] && at[a * 3 + 2] === at[b * 3 + 2]) return true;
    return false;
  };
  for (let from = 0; from < count;) {
    let to = Math.min(count, from + chunk * 3);
    while (to < count && to - from < chunk * 6 && joins(to)) to += 3;
    rankTriangles(at.subarray(from * 3, to * 3), 0, to - from, corners, 0, to - from, kept.subarray(from / 3, to / 3));
    if (color?.itemSize === 4) keepLedges(color, from, to, kept);
    from = to;
    yield;
  }
}

/** 나눈 메시에 원래 메시의 설정을 옮긴다. 그리는 순서가 빠지면 뒤와 섞는 가는 선이 먼저 그려지고, 돌려주는 함수가 빠지면 빌린 간판이 남는다. */
function inherit(parts, { name, castShadow, receiveShadow, renderOrder, layers, userData: { release } }) {
  for (const part of parts) {
    Object.assign(part, { name, castShadow, receiveShadow, renderOrder });
    part.layers.mask = layers.mask;
  }
  // 돌려주는 일은 한 번만 한다.
  if (release && parts.length) parts[0].userData.release = release;
  return parts;
}

/** 두 꼭짓점의 모든 속성이 바이트 단위로 같은지 본다. */
function sameCorner(entries, a, b) {
  for (let k = 0; k < entries.length; k++) {
    const { array, itemSize } = entries[k][1], ua = a * itemSize, ub = b * itemSize;
    for (let c = 0; c < itemSize; c++) if (array[ua + c] !== array[ub + c]) return false;
  }
  return true;
}

/** 건물 한 채(같은 주인 구간) 안에서 직전 넷까지의 같은 꼭짓점을 합친다. */
function weldPiece(entries, srcIdx, cornerToVert, from, to, vertex) {
  const first = vertex;
  for (let c = from; c < to; c++) {
    let twin = -1;
    for (let back = Math.max(first, vertex - 4); back < vertex; back++) if (sameCorner(entries, srcIdx[back], c)) { twin = back; break; }
    if (twin < 0) { srcIdx[vertex] = c; twin = vertex++; }
    cornerToVert[c] = twin;
  }
  return vertex;
}

/** 조각 지도: 칸들을 메시 하나의 구간으로 둔다. 칸마다 켜고 끄는 자리를 `squares` 로 준다. */
function packSquares(mesh, lots, count, kept, weld) {
  const { geometry } = mesh, at = geometry.attributes.position.array, vertCount = weld ? weld.vertex : at.length / 3;
  const Index = vertCount <= 65535 ? Uint16Array : Uint32Array, sorted = mapBuffers.array(Index, count), packed = new THREE.BufferGeometry(), n = lots.length;
  const rawSorted = weld && Index === Uint16Array && at.length / 3 > 65536 ? mapBuffers.array(Uint32Array, count) : undefined;
  const target = rawSorted ?? sorted;
  const spans = { count: n, start: new Uint32Array(n), sizes: new Uint32Array(n * steps), boxes: new Float32Array(n * 6), asleep: new Uint8Array(n), whole: !kept };
  const next = new Uint32Array(steps);
  let from = 0, awake = n;
  packed.boundingBox = new THREE.Box3();
  /** 큰 칸마다 그 안에 든 작은 칸을 모두 감싼 상자. */
  const wide = new Map();
  const squares = lots.map(({ indices, key }, i) => {
    const box = new THREE.Box3();
    boundsOf(at, indices, box);
    packed.boundingBox.union(box);
    spans.start[i] = from; spans.sizes[i * steps] = indices.length;
    if (kept) {
      // 넓은 것부터 늘어놓는다. 뒤쪽을 자르면 좁은 것이 빠진다.
      next.fill(0);
      for (let t = 0; t < indices.length; t += 3) next[kept[indices[t] / 3]] += 3;
      for (let level = steps - 1, sum = 0; level >= 0; level--) { const size = next[level]; next[level] = from + sum; sum += size; spans.sizes[i * steps + level] = sum; }
      for (let t = 0; t < indices.length; t += 3) { const level = kept[indices[t] / 3], to = next[level]; target[to] = indices[t]; target[to + 1] = indices[t + 1]; target[to + 2] = indices[t + 2]; next[level] = to + 3; }
    } else target.set(indices, from);
    box.min.toArray(spans.boxes, i * 6); box.max.toArray(spans.boxes, i * 6 + 3);
    from += indices.length;
    const home = homeOf(key), around = wide.get(home) ?? new THREE.Box3();
    wide.set(home, around.union(box));
    return {
      name: mesh.name, box, geometry: { boundingBox: around },
      /** 그 칸에서 앞의 색인만 그린다. 간판이 쓴다(boards.js). */
      set length(size) { spans.sizes[i * steps] = size; },
      get visible() { return !spans.asleep[i]; },
      set visible(on) {
        if (on === !spans.asleep[i]) return;
        spans.asleep[i] = on ? 0 : 1;
        awake += on ? 1 : -1;
        part.visible = awake > 0;
      },
    };
  });
  if (weld) {
    const { srcIdx, vertex } = weld;
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      const { itemSize, array } = attr, compacted = new array.constructor(vertex * itemSize);
      for (let v = 0; v < vertex; v++) compacted.set(array.subarray(srcIdx[v] * itemSize, (srcIdx[v] + 1) * itemSize), v * itemSize);
      mapBuffers.recycle(array);
      attr.array = compacted;
      attr.count = vertex;
      packed.setAttribute(name, attr);
    }
  } else for (const name in geometry.attributes) packed.setAttribute(name, geometry.attributes[name]);
  packed.setIndex(new THREE.BufferAttribute(sorted, 1));
  packed.boundingSphere = packed.boundingBox.getBoundingSphere(new THREE.Sphere());
  packed.userData.spans = spans;
  if (weld?.owners) packed.userData.owners = weld.owners.map(owner => owner.slice(0, 3));
  else if (geometry.userData.owners) packed.userData.owners = geometry.userData.owners;
  for (const flag of ['ownerBoxes', 'kept']) if (geometry.userData[flag]) packed.userData[flag] = geometry.userData[flag];
  // 주인이 적힌 장식은 전투에서 무너진다. 무너진 삼각형은 보내지 않는다.
  if (kept && packed.userData.owners) followFallen(packed, kept, weld, rawSorted);
  if (weld) {
    const { cornerToVert } = weld;
    for (let i = 0; i < count; i++) sorted[i] = cornerToVert[target[i]];
    mapBuffers.recycle(rawSorted);
  }
  const part = new THREE.Mesh(packed, mesh.material);
  return Object.assign(part, { squares });
}

/** 색인만 나눠 가진 메시들로 자른다. */
function* looseSquares(mesh, lots) {
  const { geometry } = mesh, at = geometry.attributes.position.array, parts = [];
  for (const { indices } of lots) {
    yield;
    const piece = new THREE.BufferGeometry(), box = new THREE.Box3();
    for (const name in geometry.attributes) piece.setAttribute(name, geometry.attributes[name]);
    piece.setIndex(new THREE.BufferAttribute(indices, 1));
    boundsOf(at, indices, box);
    piece.boundingBox = box;
    if (geometry.userData.owners) Object.assign(piece.userData, { owners: geometry.userData.owners, ownerBoxes: geometry.userData.ownerBoxes });
    if (geometry.userData.kept) piece.userData.kept = true;
    piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    parts.push(new THREE.Mesh(piece, mesh.material));
  }
  return parts;
}

/** 간판을 칸으로 나눈다. 칸마다의 간판(`lots`)과 켜고 끄는 자리(`squares`)를 함께 준다. */
export function* boardSquares(mesh, packed) {
  const lots = yield* boardLots(mesh, packed ? packedCell : cell, (x, z, side) => Math.floor(x / side) * row + Math.floor(z / side));
  const parts = packed ? [packSquares(mesh, lots, lots.reduce((sum, { indices }) => sum + indices.length, 0))] : yield* looseSquares(mesh, lots);
  const squares = packed ? parts[0].squares : parts.map(part => {
    const square = {
      box: part.geometry.boundingBox, geometry: part.geometry,
      set visible(on) { part.visible = on; }, set length(size) { part.geometry.setDrawRange(0, size); },
    };
    part.squares = [square];
    return square;
  });
  return { parts: inherit(parts, mesh), lots, squares };
}

/** Cuts one merged mesh into squares that share its vertices, some thousands of triangles a step. Returns the squares, or one mesh with a span for each of them (`packed`). */
export function* squareSteps(mesh, packed) {
  const { geometry } = mesh, at = geometry.attributes.position.array, index = geometry.index?.array, squares = new Map();
  const corner = index ? i => index[i] : i => i, count = index ? index.length : at.length / 3;
  // Each triangle's square is found first and counted, so every square's corners go straight into an array of its own size.
  // 세모마다의 칸 번호는 나누는 동안만 쓴다. 외부 메모리를 새로 잡으면 수거가 앞당겨져서 돌려 쓴다. 여러 조각이 번갈아 쉬므로 빌려 가는 동안은 따로 잡는다.
  const side = packed ? packedCell : cell;
  let keys = spareKeys.pop(), loose, cornerToVert, srcIdx;
  if (!keys || keys.length < count / 3) keys = new Int32Array(Math.ceil(count / 3));
  try {
    for (let i = 0; i < count; i += 3) {
      if (i % 24000 === 23997) yield;
      const a = corner(i) * 3, b = corner(i + 1) * 3, c = corner(i + 2) * 3;
      const key = keys[i / 3] = Math.floor((at[a] + at[b] + at[c]) / 3 / side) * row + Math.floor((at[a + 2] + at[b + 2] + at[c + 2]) / 3 / side);
      const square = squares.get(key);
      if (square) square.size += 3;
      else squares.set(key, { key, size: 3, filled: 0 });
    }
    // 구간으로 두는 지도는 칸마다의 목록을 곧 한 배열에 옮겨 담는다. 풀에서 빌린 한 장을 나눠 쓰고 돌려준다.
    if (packed) {
      let from = 0;
      loose = mapBuffers.array(Uint32Array, count);
      for (const square of squares.values()) square.indices = loose.subarray(from, from += square.size);
    } else for (const square of squares.values()) square.indices = new Uint32Array(square.size);
    for (let i = 0; i < count; i += 3) {
      if (i % 48000 === 47997) yield;
      const square = squares.get(keys[i / 3]), { indices } = square;
      indices[square.filled++] = corner(i); indices[square.filled++] = corner(i + 1); indices[square.filled++] = corner(i + 2);
    }
    if (packed) {
      let weld;
      if (!index) {
        cornerToVert = mapBuffers.array(Uint32Array, count);
        srcIdx = mapBuffers.array(Uint32Array, count);
        const entries = Object.entries(geometry.attributes), rawOwners = geometry.userData.owners, weldedOwners = [];
        let cursor = 0, outVert = 0;
        for (const [id, from, size] of rawOwners ?? []) {
          if (from > cursor) outVert = weldPiece(entries, srcIdx, cornerToVert, cursor, from, outVert);
          const start = outVert;
          if (size) outVert = weldPiece(entries, srcIdx, cornerToVert, from, from + size, outVert);
          weldedOwners.push([id, start, outVert - start, from / 3, (from + size) / 3]);
          cursor = from + size;
        }
        if (cursor < count) outVert = weldPiece(entries, srcIdx, cornerToVert, cursor, count, outVert);
        if (outVert < count) weld = { vertex: outVert, cornerToVert, srcIdx, owners: rawOwners ? weldedOwners : undefined };
      }
      let kept;
      if (!index && ranked.has(mesh.name)) yield* rankSteps(geometry.attributes, count, kept = new Uint8Array(count / 3));
      return inherit([packSquares(mesh, [...squares.values()], count, kept, weld)], mesh);
    }
  } finally {
    // 나누다 조각이 떠나도 돌려준다.
    spareKeys.push(keys);
    mapBuffers.recycle(loose);
    mapBuffers.recycle(cornerToVert);
    mapBuffers.recycle(srcIdx);
  }
  return inherit(yield* looseSquares(mesh, squares.values()), mesh);
}

export const cutIntoSquares = mesh => drain(squareSteps(mesh));

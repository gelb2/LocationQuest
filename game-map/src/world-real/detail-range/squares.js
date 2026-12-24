// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 합친 메시 하나를 120m 칸으로 나눈다.
import * as THREE from 'three';
import { steps } from '../part-spans.js';
import { drain } from '../steps.js';

const cell = 120;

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

/** 휴대폰과 태블릿: 칸들을 메시 하나의 구간으로 둔다. 칸마다 켜고 끄는 자리를 `squares` 로 준다. */
function packSquares(mesh, lots, count) {
  const { geometry } = mesh, at = geometry.attributes.position.array, sorted = new Uint32Array(count), packed = new THREE.BufferGeometry(), n = lots.length;
  const spans = { count: n, start: new Uint32Array(n), sizes: new Uint32Array(n * steps), boxes: new Float32Array(n * 6), asleep: new Uint8Array(n), whole: true };
  let from = 0, awake = n;
  packed.boundingBox = new THREE.Box3();
  const squares = lots.map(({ indices }, i) => {
    const box = new THREE.Box3();
    boundsOf(at, indices, box);
    packed.boundingBox.union(box);
    spans.start[i] = from; spans.sizes[i * steps] = indices.length;
    box.min.toArray(spans.boxes, i * 6); box.max.toArray(spans.boxes, i * 6 + 3);
    sorted.set(indices, from);
    from += indices.length;
    return {
      geometry: { boundingBox: box },
      get visible() { return !spans.asleep[i]; },
      set visible(on) {
        if (on === !spans.asleep[i]) return;
        spans.asleep[i] = on ? 0 : 1;
        awake += on ? 1 : -1;
        part.visible = awake > 0;
      },
    };
  });
  for (const name in geometry.attributes) packed.setAttribute(name, geometry.attributes[name]);
  packed.setIndex(new THREE.BufferAttribute(sorted, 1));
  packed.boundingSphere = packed.boundingBox.getBoundingSphere(new THREE.Sphere());
  packed.userData.spans = spans;
  for (const flag of ['owners', 'kept']) if (geometry.userData[flag]) packed.userData[flag] = geometry.userData[flag];
  const part = new THREE.Mesh(packed, mesh.material);
  Object.assign(part, { name: mesh.name, castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, squares });
  return part;
}

/** Cuts one merged mesh into squares that share its vertices, some thousands of triangles a step. Returns the squares, or one mesh with a span for each of them (`packed`). */
export function* squareSteps(mesh, packed) {
  const { geometry } = mesh, at = geometry.attributes.position.array, index = geometry.index?.array, squares = new Map();
  const corner = index ? i => index[i] : i => i, count = index ? index.length : at.length / 3;
  // Each triangle's square is found first and counted, so every square's corners go straight into an array of its own size.
  // 세모마다의 칸 번호는 나누는 동안만 쓴다. 외부 메모리를 새로 잡으면 수거가 앞당겨져서 돌려 쓴다. 여러 조각이 번갈아 쉬므로 빌려 가는 동안은 따로 잡는다.
  let keys = spareKeys.pop();
  if (!keys || keys.length < count / 3) keys = new Int32Array(Math.ceil(count / 3));
  try {
    for (let i = 0; i < count; i += 3) {
      if (i % 24000 === 23997) yield;
      const a = corner(i) * 3, b = corner(i + 1) * 3, c = corner(i + 2) * 3;
      const key = keys[i / 3] = Math.floor((at[a] + at[b] + at[c]) / 3 / cell) * 4096 + Math.floor((at[a + 2] + at[b + 2] + at[c + 2]) / 3 / cell);
      const square = squares.get(key);
      if (square) square.size += 3;
      else squares.set(key, { size: 3, filled: 0 });
    }
    for (const square of squares.values()) square.indices = new Uint32Array(square.size);
    for (let i = 0; i < count; i += 3) {
      if (i % 48000 === 47997) yield;
      const square = squares.get(keys[i / 3]), { indices } = square;
      indices[square.filled++] = corner(i); indices[square.filled++] = corner(i + 1); indices[square.filled++] = corner(i + 2);
    }
  } finally {
    // 나누다 조각이 떠나도 돌려준다.
    spareKeys.push(keys);
  }
  if (packed) return [packSquares(mesh, [...squares.values()], count)];
  const parts = [];
  for (const { indices } of squares.values()) {
    yield;
    const piece = new THREE.BufferGeometry(), box = new THREE.Box3();
    for (const name in geometry.attributes) piece.setAttribute(name, geometry.attributes[name]);
    piece.setIndex(new THREE.BufferAttribute(indices, 1));
    boundsOf(at, indices, box);
    piece.boundingBox = box;
    if (geometry.userData.owners) piece.userData.owners = geometry.userData.owners;
    if (geometry.userData.kept) piece.userData.kept = true;
    piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const part = new THREE.Mesh(piece, mesh.material);
    part.name = mesh.name;
    part.castShadow = mesh.castShadow;
    part.receiveShadow = mesh.receiveShadow;
    parts.push(part);
  }
  return parts;
}

export const cutIntoSquares = mesh => drain(squareSteps(mesh));

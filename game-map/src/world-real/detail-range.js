import * as THREE from 'three';
import { instanceDither, nearLevel, stepLod } from './lod.js';
import { drain } from './steps.js';
import { rankTriangles, steps } from './part-spans.js';
import { touch } from './picture-size.js';

/** 칸의 한 변(m). 칸마다 메시를 두는 기기는 그리기 명령이 늘지 않게 크게, 한 명령으로 보내는 기기는 화면 밖을 더 빼게 작게 나눈다. */
const cell = 120, packedCell = 64;
export const detailReach = 320;
export const detailLayer = 1;
// Surfaces that face only the sky: roofs, paint on the road, bridge decks. A camera below the water, which draws the river's mirror, sees only their backs.
export const skywardLayer = 2;
// Trims and fixtures that cannot be made out from far away. Walls, roofs, roads and woods always stay in their merged form.
export const detailNames = new Set(['Building trims', 'Shop trims', 'Shop glass', 'Shop signs', 'Blade signs',
  'Guard fences', 'Street walls', 'Rails', 'Sleepers', 'Bank stones', 'Road kerbs', 'Street posts', 'Street lamps', 'Signal light', 'Shelter glass', 'Bus stops', 'Bus stop names', 'Wall letters', 'Car paint', 'Coach', 'Utility poles', 'Street signs', 'Street boxes']);

const tiny = new Set(['Sleepers', 'Utility poles', 'Street boxes', 'Shelter glass', 'Signal light']);
const steadyCrowds = new Set(['Street boxes', 'Street posts', 'Street lamps', 'Car paint']);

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

/** 색인이 없는 장식의 삼각형마다 몇 단계까지 남는지 적는다. 앞 삼각형과 꼭짓점을 나누지 않는 자리에서 끊어 한 번에 1,500개쯤 본다. */
function* rankSteps(at, count, kept) {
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
    from = to;
    yield;
  }
}

/** 휴대폰과 태블릿: 칸들을 메시 하나의 구간으로 둔다. 칸마다 켜고 끄는 자리를 `squares` 로 준다. */
function packSquares(mesh, lots, count, kept) {
  const { geometry } = mesh, at = geometry.attributes.position.array, sorted = new Uint32Array(count), packed = new THREE.BufferGeometry(), n = lots.length;
  const spans = { count: n, start: new Uint32Array(n), sizes: new Uint32Array(n * steps), boxes: new Float32Array(n * 6), asleep: new Uint8Array(n), whole: !kept };
  const next = new Uint32Array(steps);
  let from = 0, awake = n;
  packed.boundingBox = new THREE.Box3();
  const squares = lots.map(({ indices }, i) => {
    const box = new THREE.Box3();
    boundsOf(at, indices, box);
    packed.boundingBox.union(box);
    spans.start[i] = from; spans.sizes[i * steps] = indices.length;
    if (kept) {
      // 넓은 것부터 늘어놓는다. 뒤쪽을 자르면 좁은 것이 빠진다.
      next.fill(0);
      for (let t = 0; t < indices.length; t += 3) next[kept[indices[t] / 3]] += 3;
      for (let level = steps - 1, sum = 0; level >= 0; level--) { const size = next[level]; next[level] = from + sum; sum += size; spans.sizes[i * steps + level] = sum; }
      for (let t = 0; t < indices.length; t += 3) { const level = kept[indices[t] / 3], to = next[level]; sorted[to] = indices[t]; sorted[to + 1] = indices[t + 1]; sorted[to + 2] = indices[t + 2]; next[level] = to + 3; }
    } else sorted.set(indices, from);
    box.min.toArray(spans.boxes, i * 6); box.max.toArray(spans.boxes, i * 6 + 3);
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
  const side = packed ? packedCell : cell;
  let keys = spareKeys.pop();
  if (!keys || keys.length < count / 3) keys = new Int32Array(Math.ceil(count / 3));
  try {
    for (let i = 0; i < count; i += 3) {
      if (i % 24000 === 23997) yield;
      const a = corner(i) * 3, b = corner(i + 1) * 3, c = corner(i + 2) * 3;
      const key = keys[i / 3] = Math.floor((at[a] + at[b] + at[c]) / 3 / side) * 4096 + Math.floor((at[a + 2] + at[b + 2] + at[c + 2]) / 3 / side);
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
  if (packed) {
    let kept;
    if (!index && ranked.has(mesh.name)) yield* rankSteps(at, count, kept = new Uint8Array(count / 3));
    return [packSquares(mesh, [...squares.values()], count, kept)];
  }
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

// 한 번이라도 실제 형상을 받은 재질. 전투 도중에 처음 쓰면 셰이더를 엮느라 16ms가 걸린다.
const drawnMaterials = new WeakSet();

/** Shows small parts only around a close camera. The whole-map view keeps them once it is zoomed in. */
/** 전투를 켠 지도는 `kept` 로 한 자리에 선 것(가로등·전신주·신호등·세운 차)의 모형을 받아 둔다: 쓰러뜨릴 때 같은 모형을 쓴다. */
export function makeDetailRange(world, { carRadius = 0, kept, packed } = {}) {
  const reach = detailReach, step = 14, squares = [], crowds = [], pairs = new Map();
  /** Takes in the small parts under `root`, a step at a time. Parts built after the first frame join the same way. */
  function* addSteps(root) {
    const found = [], joined = [];
    root.traverse(mesh => {
      // Bongeunsa's deferred models share their material with full-size civic meshes.
      if (mesh.isMesh && (detailNames.has(mesh.name) || (mesh.isInstancedMesh && mesh.name === 'Seoul civic buildings'))) found.push(mesh);
    });
    for (const mesh of found) {
      kept?.(mesh);
      if (mesh.isInstancedMesh) {
        const matrices = mesh.instanceMatrix.array.slice(), crowd = { mesh, matrices, colors: mesh.instanceColor?.array.slice(), total: mesh.count };
        const [from, to] = mesh.userData.range ?? [0, reach];
        if (kept) {
          if (steadyCrowds.has(mesh.name) && crowd.total) {
            mesh.computeBoundingSphere();
            mesh.boundingSphere.radius = 1.25 * mesh.boundingSphere.radius + 12;
            crowd.steady = true;
          }
          const paired = mesh.name === 'Car paint' || mesh.name === 'Utility poles';
          // 두 벌로 세운 명소(1km 넘게 보이는 것)는 탐색과 같이 가까운 모형과 먼 모형이 `from` 에서 바뀐다.
          const lasting = !paired && to > 1000;
          crowd.near = paired ? to < 200 : !(lasting && from > 0);
          crowd.limit = (lasting ? to : reach) * 1.075;
          crowd.drawn = 0;
          const edge = paired ? crowd.near ? to : from : !crowd.near ? from : lasting ? to : Math.min(to, reach);
          crowd.coverage = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count), 1);
          mesh.geometry.setAttribute('lodDither', crowd.coverage);
          instanceDither(mesh.material);
          crowd.lods = Array.from({ length: mesh.count }, (_, i) => {
            const x = matrices[i * 16 + 12], z = matrices[i * 16 + 14];
            const key = paired ? mesh.name + ':' + x + ':' + z : mesh.id + ':' + i;
            let lod = pairs.get(key);
            if (!lod) pairs.set(key, lod = { x, z, edge });
            return lod;
          });
        }
        crowds.push(crowd);
        mesh.frustumCulled = false;
        joined.push(mesh);
        continue;
      }
      const parts = yield* squareSteps(mesh, packed);
      mesh.parent.add(...parts);
      mesh.removeFromParent();
      squares.push(...parts.flatMap(part => part.squares ?? part));
      joined.push(...parts);
    }
    // The river mirror draws layer 0 only.
    for (const { layers } of joined) layers.set(detailLayer);
    anchor.set(Infinity, 0, 0);
  }
  const add = root => drain(addSteps(root));
  const anchor = new THREE.Vector3(Infinity, 0, 0), eye = new THREE.Vector3();
  add(world);
  const posts = new Set(['Utility poles', 'Street posts', 'Street lamps', 'Signal light', 'Street boxes', 'Car paint']);
  let wasClose, wasBattle, sight, coming = [], fading = false;

  function build(mesh) {
    const { make } = mesh.userData;
    if (!make) return;
    const placeholder = mesh.geometry, geometry = make();
    const coverage = placeholder.attributes.lodDither;
    if (coverage) {
      geometry.setAttribute('lodDither', coverage);
      placeholder.deleteAttribute('lodDither');
    }
    geometry.boundingSphere ?? geometry.computeBoundingSphere();
    mesh.geometry = geometry;
    drawnMaterials.add(mesh.material);
    mesh.userData.make = undefined;
    placeholder.dispose();
  }

  // 첫 전투 그림에서 fill이 고를 묶음만 미리 만든다. 거리 단계의 시계는 갱신하지 않는다.
  function* prepareBattle(x, z) {
    for (const { mesh, matrices, lods, near, limit, total } of crowds) {
      if (!mesh.userData.make || !lods) continue;
      let made;
      for (let i = 0; i < total; i++) {
        if (!matrices[i * 16 + 15]) continue;
        const away = Math.hypot(matrices[i * 16 + 12] - x, matrices[i * 16 + 14] - z);
        const lod = lods[i];
        if (near !== nearLevel(lod.near, away, lod.edge) || !near && away >= limit) continue;
        build(mesh);
        // 하강 중에는 빈 형상과 같이 보이지 않아야 한다. 첫 갱신에서 실제 수를 채운다.
        mesh.count = 0;
        anchor.set(Infinity, 0, 0);
        made = mesh;
        break;
      }
      yield made;
    }
    // 첫 자리에서 보이지 않는 재질도 묶음 하나는 만들어 로딩 화면 뒤에서 셰이더를 준비한다.
    for (let i = crowds.length - 1; i >= 0; i--) {
      const { mesh, lods } = crowds[i];
      if (!mesh.userData.make || !lods || drawnMaterials.has(mesh.material)) continue;
      build(mesh);
      mesh.count = 0;
      yield mesh;
    }
  }

  // 탐색으로 돌아간 첫 그림에서 fill이 고를 묶음을 미리 만든다. 빈 형상은 셰이더가 달라 준비해도 쓰지 못한다.
  function* prepareExplore(x, z) {
    for (const { mesh, matrices, total } of crowds) {
      if (!mesh.userData.make) continue;
      const [from, to] = mesh.userData.range ?? [0, reach], end = to > 1000 ? to : Math.min(to, reach);
      for (let i = 0; i < total; i++) {
        if (!matrices[i * 16 + 15]) continue;
        const away = Math.hypot(matrices[i * 16 + 12] - x, matrices[i * 16 + 14] - z);
        if (away < from || away >= end) continue;
        build(mesh);
        yield mesh;
        break;
      }
    }
  }

  /** Whether a post stands between the eye and what it looks at. */
  function blocks(x, z, radius = 0) {
    const [ex, ez, ax, az, length] = sight, ahead = (x - ex) * ax + (z - ez) * az;
    return ahead > -2 && ahead < length + radius && Math.abs((x - ex) * az - (z - ez) * ax) < 1 + Math.max(0, ahead) * .5;
  }

  function fill(crowd, all, fighting) {
    const { mesh, matrices, colors, total, coverage, near, limit, lods } = crowd;
    // From above, the simple model is enough even for objects close to the centre.
    const [from, to] = mesh.userData.range ?? [0, reach];
    const placed = mesh.instanceMatrix.array;
    mesh.frustumCulled = Boolean(fighting && crowd.steady);
    let count = 0;
    for (let i = 0; i < total && !(all && to < 200); i++) {
      if (matrices[i * 16 + 15] === 0) continue;
      const away = Math.hypot(matrices[i * 16 + 12] - eye.x, matrices[i * 16 + 14] - eye.z);
      const dither = fighting && lods, blend = dither ? lods[i].fade : 0;
      if (dither ? (near ? blend <= 0 : blend >= 1 || away >= limit)
        : all ? away >= reach
          : away < from || away >= (to > 1000 ? to : Math.min(to, reach))
          || (!fighting && sight && posts.has(mesh.name) && blocks(matrices[i * 16 + 12], matrices[i * 16 + 14], mesh.name === 'Car paint' ? carRadius : 0))) continue;
      if (coverage) coverage.array[count] = dither ? (near ? 1 + blend : -1 - blend) : 0;
      for (let k = 0; k < 16; k++) placed[count * 16 + k] = matrices[i * 16 + k];
      if (colors) for (let k = 0; k < 3; k++) mesh.instanceColor.array[count * 3 + k] = colors[i * 3 + k];
      count++;
    }
    if (count && fighting && mesh.userData.make) {
      if (!coming.some(each => each.mesh === mesh)) coming.push({ mesh, late: true });
      count = 0;
    }
    crowd.drawn = count;
    // Keep slots while the tank crosses the range band. Empty slots are clipped beyond the map.
    if (fighting && !touch) {
      const ceiling = Math.min(total, Math.ceil(count / 8) * 8);
      mesh.count = Math.max(crowd.slots ?? 0, ceiling);
      crowd.slots = mesh.count;
      for (let i = count; i < mesh.count; i++) placed[i * 16 + 12] = 1e7;
    } else {
      crowd.slots = 0;
      mesh.count = count;
    }
    if (count) build(mesh);
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) mesh.instanceColor.needsUpdate = true;
    if (coverage) coverage.needsUpdate = true;
  }

  const frustum = new THREE.Frustum(), sightline = new THREE.Matrix4(), projection = new THREE.Matrix4(), ball = new THREE.Sphere();
  const activeSquares = new WeakSet();
  /** 전투: 화면에 하나도 들지 않는 모형은 그리지 않는다. 이 층은 그림자 맵과 강 반사가 보지 않으므로 화면만 따진다. */
  function inSight(camera, time) {
    projection.copy(camera.projectionMatrix);
    projection.elements[0] *= .8; projection.elements[5] *= .8;
    frustum.setFromProjectionMatrix(sightline.multiplyMatrices(projection, camera.matrixWorldInverse));
    for (const crowd of crowds) {
      if (crowd.steady) continue;
      const { mesh } = crowd;
      const { array } = mesh.instanceMatrix, { elements } = mesh.matrixWorld, ox = elements[12], oz = elements[14], bounds = mesh.geometry.boundingSphere;
      // 큰 명소는 가운데가 화면을 벗어나도 끝이 보인다.
      ball.radius = Math.max(14, bounds ? bounds.center.length() + bounds.radius + 1 : 0);
      let seen = false;
      for (let i = 0; i < crowd.drawn && !seen; i++) { ball.center.set(array[i * 16 + 12] + ox, array[i * 16 + 13], array[i * 16 + 14] + oz); seen = frustum.intersectsSphere(ball); }
      if (seen) crowd.seenAt = time;
      mesh.visible = seen || time - crowd.seenAt < 2;
    }
  }

  /** From above, poles and boxes are smaller than a pixel until the map is enlarged. */
  function showDetails(enlarged) {
    for (const part of squares) part.visible = enlarged;
    for (const { mesh } of crowds) mesh.visible = enlarged || !tiny.has(mesh.name);
  }

  return {
    add,
    addSteps,
    prepareBattle,
    prepareExplore,
    /** 한 점 둘레에 선 것을 빼고 그 목록을 준다(전투). 모은 자리는 다시 채울 때 나오지 않는다. */
    take(test, [nx, nz, far] = [0, 0, Infinity], buffer) {
      const taken = buffer ? undefined : [];
      let changed = false;
      for (const { mesh, matrices, colors, total } of crowds) for (let i = 0; i < total; i++) {
        if (Math.abs(matrices[i * 16 + 12] - nx) > far || Math.abs(matrices[i * 16 + 14] - nz) > far || matrices[i * 16 + 15] === 0 || !test(matrices[i * 16 + 12], matrices[i * 16 + 14], mesh, matrices, i * 16)) continue;
        changed = true;
        if (buffer) {
          for (let j = 0; j < 16; j++) buffer.matrix[j] = matrices[i * 16 + j];
          if (colors) for (let j = 0; j < 3; j++) buffer.color[j] = colors[i * 3 + j];
        } else taken.push({ mesh, matrix: matrices.slice(i * 16, i * 16 + 16), color: colors?.slice(i * 3, i * 3 + 3) });
        matrices.fill(0, i * 16, i * 16 + 16);
        matrices[i * 16 + 12] = 1e7;
        if (buffer) buffer.receive(mesh, buffer.matrix, colors ? buffer.color : undefined);
      }
      if (changed) anchor.set(Infinity, 0, 0);
      return taken;
    },
    keepClear(from, to) {
      const length = from && Math.hypot(to.x - from.x, to.z - from.z);
      sight = from && [from.x, from.z, (to.x - from.x) / length, (to.z - from.z) / length, length];
      anchor.set(Infinity, 0, 0);
      // What stands around the eye is built one by one while it is still on its way.
      coming = from ? crowds.filter(({ mesh, matrices, total }) => mesh.userData.make
        && Array.from({ length: total }, (_, i) => Math.hypot(matrices[i * 16 + 12] - from.x, matrices[i * 16 + 14] - from.z)).some(away => away < Math.min(mesh.userData.range?.[1] ?? reach, reach))) : [];
    },
    update(camera, target, tank, time, steady = camera) {
      const fighting = Boolean(tank);
      if (coming.length) { const { mesh, late } = coming.shift(); build(mesh); if (late && !coming.length) anchor.set(Infinity, 0, 0); }
      const close = camera.isPerspectiveCamera;
      eye.copy(tank ?? (close ? camera.position : target));
      if (close === wasClose && fighting === wasBattle && !fading && eye.distanceTo(anchor) < (fighting ? 4 : step)) {
        if (!close) showDetails(camera.zoom > 2.2);
        else if (fighting) inSight(steady, time);
        return;
      }
      if (wasBattle !== fighting) for (const lod of pairs.values()) lod.time = undefined;
      wasBattle = fighting;
      wasClose = close;
      fading = false;
      if (fighting) for (const lod of pairs.values()) {
        const fade = stepLod(lod, Math.hypot(eye.x - lod.x, eye.z - lod.z), lod.edge, time);
        fading ||= fade !== Number(lod.near);
      }
      anchor.copy(eye);
      for (const crowd of crowds) fill(crowd, !close, fighting);
      if (!close) showDetails(camera.zoom > 2.2);
      else {
        for (const part of squares) {
          const where = part.geometry.boundingBox.distanceToPoint(eye);
          part.visible = fighting ? where < reach * (activeSquares.has(part) ? 1.075 : .925) : where < reach;
          if (fighting) { if (part.visible) activeSquares.add(part); else activeSquares.delete(part); }
        }
        // 하나도 그리지 않는 빈 묶음을 켜 두면 쓰지 않을 셰이더를 엮는다.
        for (const { mesh, drawn } of crowds) mesh.visible = drawn > 0;
        if (fighting) inSight(steady, time);
      }
    },
  };
}

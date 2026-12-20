import * as THREE from 'three';
import { drain } from './steps.js';

const cell = 120;
export const detailLayer = 1;
// Surfaces that face only the sky: roofs, paint on the road, bridge decks. A camera below the water, which draws the river's mirror, sees only their backs.
export const skywardLayer = 2;
// Trims and fixtures that cannot be made out from far away. Walls, roofs, roads and woods always stay in their merged form.
export const detailNames = new Set(['Building trims', 'Shop trims', 'Shop glass', 'Shop signs', 'Blade signs',
  'Guard fences', 'Street walls', 'Rails', 'Sleepers', 'Bank stones', 'Road kerbs', 'Street posts', 'Street lamps', 'Signal light', 'Shelter glass', 'Bus stops', 'Bus stop names', 'Wall letters', 'Car paint', 'Coach', 'Utility poles', 'Street signs', 'Street boxes']);

const tiny = new Set(['Sleepers', 'Utility poles', 'Street boxes', 'Shelter glass', 'Signal light']);

/** Cuts one merged mesh into squares that share its vertices, some thousands of triangles a step. Returns the squares. */
export function* squareSteps(mesh) {
  const { geometry } = mesh, at = geometry.attributes.position.array, index = geometry.index?.array, squares = new Map();
  const corner = index ? i => index[i] : i => i, count = index ? index.length : at.length / 3;
  // Each triangle's square is found first and counted, so every square's corners go straight into an array of its own size.
  const keys = new Int32Array(count / 3);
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
  const parts = [];
  for (const { indices } of squares.values()) {
    yield;
    const piece = new THREE.BufferGeometry(), box = new THREE.Box3(), { min, max } = box;
    for (const [name, attribute] of Object.entries(geometry.attributes)) piece.setAttribute(name, attribute);
    piece.setIndex(new THREE.BufferAttribute(indices, 1));
    for (const vertex of indices) {
      const x = at[vertex * 3], y = at[vertex * 3 + 1], z = at[vertex * 3 + 2];
      if (x < min.x) min.x = x;
      if (x > max.x) max.x = x;
      if (y < min.y) min.y = y;
      if (y > max.y) max.y = y;
      if (z < min.z) min.z = z;
      if (z > max.z) max.z = z;
    }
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

/** Shows small parts only around a close camera. The whole-map view keeps them once it is zoomed in. */
/** 전투를 켠 지도는 `kept` 로 한 자리에 선 것(가로등·전신주·신호등·세운 차)의 모형을 받아 둔다: 쓰러뜨릴 때 같은 모형을 쓴다. */
export function makeDetailRange(world, { carRadius = 0, kept } = {}) {
  const reach = 320, step = 14, squares = [], crowds = [];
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
        crowds.push({ mesh, matrices: mesh.instanceMatrix.array.slice(), colors: mesh.instanceColor?.array.slice(), total: mesh.count });
        mesh.frustumCulled = false;
        joined.push(mesh);
        continue;
      }
      const parts = yield* squareSteps(mesh);
      mesh.parent.add(...parts);
      mesh.removeFromParent();
      squares.push(...parts);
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
  let wasClose, sight, coming = [];

  function build(mesh) {
    const { make } = mesh.userData;
    if (!make) return;
    mesh.userData.make = undefined;
    mesh.geometry = make();
  }

  /** Whether a post stands between the eye and what it looks at. */
  function blocks(x, z, radius = 0) {
    const [ex, ez, ax, az, length] = sight, ahead = (x - ex) * ax + (z - ez) * az;
    return ahead > -2 && ahead < length + radius && Math.abs((x - ex) * az - (z - ez) * ax) < 1 + Math.max(0, ahead) * .5;
  }

  function fill({ mesh, matrices, colors, total }, all) {
    // A fixture may come in two forms, one for near and one for far. From above only the far one is drawn.
    const [from, to] = mesh.userData.range ?? [0, reach];
    let count = 0;
    for (let i = 0; i < total && !(all && to < 200); i++) {
      const away = Math.hypot(matrices[i * 16 + 12] - eye.x, matrices[i * 16 + 14] - eye.z);
      // From above the distance is counted from where the camera looks.
      if (all ? away >= reach : away < from || away >= (to > 1000 ? to : Math.min(to, reach)) || (sight && posts.has(mesh.name) && blocks(matrices[i * 16 + 12], matrices[i * 16 + 14], mesh.name === 'Car paint' ? carRadius : 0))) continue;
      mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16);
      if (colors) mesh.instanceColor.array.set(colors.subarray(i * 3, i * 3 + 3), count * 3);
      count++;
    }
    // 전투에서는 달리면서 새 모형이 한꺼번에 필요해진다. 한 프레임에 하나씩 만든다.
    if (count && kept && mesh.userData.make) { if (!coming.some(each => each.mesh === mesh)) coming.push({ mesh, late: true }); count = 0; }
    mesh.count = count;
    if (count) build(mesh);
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) mesh.instanceColor.needsUpdate = true;
  }

  const frustum = new THREE.Frustum(), sightline = new THREE.Matrix4(), ball = new THREE.Sphere();
  /** 전투: 화면에 하나도 들지 않는 모형은 그리지 않는다. 이 층은 그림자 맵과 강 반사가 보지 않으므로 화면만 따진다. */
  function inSight(camera) {
    frustum.setFromProjectionMatrix(sightline.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { mesh } of crowds) {
      const { array } = mesh.instanceMatrix, [, , , , , , , , , , , , ox, , oz] = mesh.matrixWorld.elements, bounds = mesh.geometry.boundingSphere;
      ball.radius = bounds ? bounds.center.length() + bounds.radius + 1 : 14;
      let seen = false;
      for (let i = 0; i < mesh.count && !seen; i++) { ball.center.set(array[i * 16 + 12] + ox, array[i * 16 + 13], array[i * 16 + 14] + oz); seen = frustum.intersectsSphere(ball); }
      mesh.visible = seen;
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
    /** 한 점 둘레에 선 것을 빼고 그 목록을 준다(전투). 모은 자리는 다시 채울 때 나오지 않는다. */
    take(test, [nx, nz, far] = [0, 0, Infinity]) {
      const taken = [];
      for (const { mesh, matrices, colors, total } of crowds) for (let i = 0; i < total; i++) {
        if (Math.abs(matrices[i * 16 + 12] - nx) > far || Math.abs(matrices[i * 16 + 14] - nz) > far || matrices[i * 16 + 15] === 0 || !test(matrices[i * 16 + 12], matrices[i * 16 + 14], mesh, matrices, i * 16)) continue;
        taken.push({ mesh, matrix: matrices.slice(i * 16, i * 16 + 16), color: colors?.slice(i * 3, i * 3 + 3) });
        matrices.fill(0, i * 16, i * 16 + 16);
        matrices[i * 16 + 12] = 1e7;
      }
      if (taken.length) anchor.set(Infinity, 0, 0);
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
    /** 전투: 카메라와 탱크를 잇는 선에 선 것을 치운다. 조각 좌표로 바꿔 듣는다. */
    sightOf([ox, oz], from, to) { const length = Math.hypot(to.x - from.x, to.z - from.z) || 1; sight = [from.x - ox, from.z - oz, (to.x - from.x) / length, (to.z - from.z) / length, length]; },
    update(camera, target) {
      if (coming.length) { const { mesh, late } = coming.shift(); build(mesh); if (late && !coming.length) anchor.set(Infinity, 0, 0); }
      const close = camera.isPerspectiveCamera;
      eye.copy(close ? camera.position : target);
      if (close === wasClose && eye.distanceTo(anchor) < step) {
        if (!close) showDetails(camera.zoom > 2.2);
        else if (kept) inSight(camera);
        return;
      }
      wasClose = close;
      anchor.copy(eye);
      for (const crowd of crowds) fill(crowd, !close);
      if (!close) showDetails(camera.zoom > 2.2);
      else {
        for (const part of squares) part.visible = part.geometry.boundingBox.distanceToPoint(eye) < reach;
        for (const { mesh } of crowds) mesh.visible = true;
        if (kept) inSight(camera);
      }
    },
  };
}

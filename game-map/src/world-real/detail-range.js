import * as THREE from 'three';

const cell = 120;
export const detailLayer = 1;
// Trims and fixtures that cannot be made out from far away. Walls, roofs, roads and woods always stay in their merged form.
export const detailNames = new Set(['Building trims', 'Shop trims', 'Shop glass', 'Shop signs', 'Blade signs',
  'Guard fences', 'Street walls', 'Bank stones', 'Road kerbs', 'Street posts', 'Street lamps', 'Signal light', 'Shelter glass', 'Bus stop names', 'Car paint', 'Utility poles', 'Street signs', 'Street boxes']);

const tiny = new Set(['Utility poles', 'Street boxes', 'Shelter glass', 'Signal light']);

/** Cuts one merged mesh into squares that share its vertices. */
export function cutIntoSquares(mesh) {
  const { geometry } = mesh, { position } = geometry.attributes, index = geometry.index.array, squares = new Map();
  for (let i = 0; i < index.length; i += 3) {
    const x = (position.getX(index[i]) + position.getX(index[i + 1]) + position.getX(index[i + 2])) / 3;
    const z = (position.getZ(index[i]) + position.getZ(index[i + 1]) + position.getZ(index[i + 2])) / 3;
    const key = Math.floor(x / cell) + ':' + Math.floor(z / cell);
    if (!squares.has(key)) squares.set(key, []);
    squares.get(key).push(index[i], index[i + 1], index[i + 2]);
  }
  const point = new THREE.Vector3();
  return [...squares.values()].map(indices => {
    const piece = new THREE.BufferGeometry(), box = new THREE.Box3();
    for (const [name, attribute] of Object.entries(geometry.attributes)) piece.setAttribute(name, attribute);
    piece.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
    for (const vertex of indices) box.expandByPoint(point.fromBufferAttribute(position, vertex));
    piece.boundingBox = box;
    piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const part = new THREE.Mesh(piece, mesh.material);
    part.name = mesh.name;
    part.castShadow = mesh.castShadow;
    part.receiveShadow = mesh.receiveShadow;
    return part;
  });
}

/** Shows small parts only around a close camera. The whole-map view keeps them once it is zoomed in. */
export function makeDetailRange(world, compact) {
  const reach = compact ? 190 : 320, step = 14, found = [], squares = [], crowds = [];
  world.traverse(mesh => { if (mesh.isMesh && detailNames.has(mesh.name)) found.push(mesh); });
  for (const mesh of found) {
    if (mesh.isInstancedMesh) {
      crowds.push({ mesh, matrices: mesh.instanceMatrix.array.slice(), colors: mesh.instanceColor?.array.slice(), total: mesh.count });
      mesh.frustumCulled = false;
      continue;
    }
    const parts = cutIntoSquares(mesh);
    mesh.parent.add(...parts);
    mesh.removeFromParent();
    squares.push(...parts);
  }
  // The river mirror draws layer 0 only.
  for (const { layers } of [...squares, ...crowds.map(crowd => crowd.mesh)]) layers.set(detailLayer);
  const anchor = new THREE.Vector3(Infinity, 0, 0), eye = new THREE.Vector3();
  let wasClose;

  function fill({ mesh, matrices, colors, total }, all) {
    // A fixture may come in two forms, one for near and one for far. From above only the far one is drawn.
    const [from, to] = mesh.userData.range ?? [0, reach];
    let count = 0;
    for (let i = 0; i < total && !(all && mesh.userData.range && from < 100); i++) {
      const away = Math.hypot(matrices[i * 16 + 12] - eye.x, matrices[i * 16 + 14] - eye.z);
      if (!all && (away < from || away >= Math.min(to, reach))) continue;
      mesh.instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), count * 16);
      if (colors) mesh.instanceColor.array.set(colors.subarray(i * 3, i * 3 + 3), count * 3);
      count++;
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) mesh.instanceColor.needsUpdate = true;
  }

  /** From above, poles and boxes are smaller than a pixel until the map is enlarged. */
  function showDetails(enlarged) {
    for (const part of squares) part.visible = enlarged;
    for (const { mesh } of crowds) mesh.visible = enlarged || !tiny.has(mesh.name);
  }

  return {
    update(camera) {
      const close = camera.isPerspectiveCamera;
      eye.copy(camera.position);
      if (close === wasClose && (!close || eye.distanceTo(anchor) < step)) {
        if (!close) showDetails(camera.zoom > 2.2);
        return;
      }
      wasClose = close;
      anchor.copy(eye);
      for (const crowd of crowds) fill(crowd, !close);
      if (!close) showDetails(camera.zoom > 2.2);
      else {
        for (const part of squares) part.visible = part.geometry.boundingBox.distanceToPoint(eye) < reach;
        for (const { mesh } of crowds) mesh.visible = true;
      }
    },
  };
}

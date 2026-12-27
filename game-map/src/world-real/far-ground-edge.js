// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
import * as THREE from 'three';
import { tileSkirt } from './tile-shapes.js';

/** The detailed ground has a downward skirt. Where the far ground is higher,
 * its exposed edge needs the same skirt, facing back towards the detailed tile. */
export function farGroundEdge(first, pitch, material) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.name = 'Far ground edge';
  // The opening flight can warm every mesh before the first ground-level update.
  mesh.visible = false;
  mesh.geometry.setDrawRange(0, 0);
  const centre = new THREE.Vector3();
  let mask, west, north, width;

  function update(cells, [x, z], size) {
    if (mask === cells && west === x && north === z && width === size) return;
    if (width !== size) {
      // A 5 × 5 mask has 40 internal edges. Each crosses at most two triangles per grid square.
      const capacity = 40 * (2 * Math.ceil(size / pitch) + 1);
      mesh.geometry.dispose();
      mesh.geometry = new THREE.PlaneGeometry(1, 1, capacity, 1).toNonIndexed();
      mesh.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    }
    mask = cells; west = x; north = z; width = size;
    const position = mesh.geometry.attributes.position;
    let count = 0;

    function edge(a, b, vertical, reverse) {
      const start = vertical ? b : a, end = start + size;
      const origin = vertical ? first.y : first.x;
      const fixed = vertical ? a - first.x : b - first.y;
      const diagonal = Math.ceil(fixed / pitch) * pitch - fixed;
      let from = start;
      function vertex(at, y) {
        position.setXYZ(count++, vertical ? a : at, y, vertical ? at : b);
      }
      function until(to) {
        if (to <= from || to > end) return;
        const left = reverse ? to : from, right = reverse ? from : to;
        vertex(left, 0); vertex(left, -tileSkirt); vertex(right, 0);
        vertex(right, 0); vertex(left, -tileSkirt); vertex(right, -tileSkirt);
        from = to;
      }
      // Match both the grid lines and the SW–NE diagonal of each PlaneGeometry cell.
      for (let line = origin + Math.floor((start - origin) / pitch) * pitch; line < end; line += pitch) {
        until(line + diagonal);
        until(line + pitch);
      }
      until(end);
    }

    for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) {
      const bits = cells >> (row * 5 + col), built = bits & 1;
      const a = west + col * size, b = north + row * size;
      if (col < 4 && built !== (bits >> 1 & 1)) edge(a + size, b, true, !built);
      if (row < 4 && built !== (bits >> 5 & 1)) edge(a, b + size, false, built);
    }
    mesh.geometry.setDrawRange(0, count);
    // 높이는 셰이더가 정하므로 땅의 가장 낮은 곳과 높은 곳을 모두 담는 공을 적는다.
    (mesh.geometry.boundingSphere ??= new THREE.Sphere()).set(centre.set(west + size * 2.5, 440, north + size * 2.5), Math.hypot(size * 2.5 * Math.SQRT2, 560 + tileSkirt));
    position.clearUpdateRanges();
    if (count) {
      position.addUpdateRange(0, count * 3);
      position.needsUpdate = true;
    }
  }
  return { mesh, update };
}

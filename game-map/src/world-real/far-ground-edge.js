// 정본: [먼 땅](../../../design/TERRAIN-DATA-CANON.md#먼-땅)
import * as THREE from 'three';
import { hold } from '../shared/draw-rules.js';
import { side, squareSpans, writeHeights } from './far-ground-grid.js';
import { sink } from './far-shaders.js';
import { steps } from './span-ranks.js';
import { tileSkirt } from './tile-shapes.js';

// A 5 × 5 mask of tiles has 40 internal edges.
const edges = 40;

/** The detailed ground has a downward skirt. Where the far ground is higher,
 * its exposed edge needs the same skirt, facing back towards the detailed tile.
 * `size` 는 조각 한 변(m)이다. 테두리는 높이 자료를 묶은 칸(`lots`, 300m)마다 끊어, 칸마다 그리는 끝, 화면 밖, 건물에 가림을 고른다(part-spans.js). */
export function farGroundEdge(first, pitch, material, lots, size) {
  // Each edge crosses at most two triangles per grid square.
  const capacity = edges * (2 * Math.ceil(size / pitch) + 1), geometry = new THREE.BufferGeometry(), position = new THREE.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from({ length: capacity * 12 }, (_, i) => Number(i % 3 === 2)), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(capacity * 8), 2));
  geometry.setIndex(new THREE.BufferAttribute(Uint16Array.from({ length: capacity * 6 }, (_, i) => Math.floor(i / 6) * 4 + [0, 1, 2, 2, 1, 3][i % 6]), 1));
  geometry.setDrawRange(0, 0);
  const spans = geometry.userData.spans = Object.assign(squareSpans(0, edges * (Math.ceil(size / pitch / side) + 1)), { room: hold / 2 });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Far ground edge';
  // The opening flight can warm every mesh before the first ground-level update.
  mesh.visible = false;
  // 높이는 셰이더가 정하므로 땅의 가장 낮은 곳과 높은 곳을 모두 담는 공을 적는다.
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(size * 2.5 * Math.SQRT2, 560 + tileSkirt));
  let mask, west, north;

  function update(cells, [x, z]) {
    if (mask === cells && west === x && north === z) return;
    mask = cells; west = x; north = z;
    let count = 0, held = 0;

    function edge(a, b, vertical, reverse) {
      const start = vertical ? b : a, end = start + size;
      const origin = vertical ? first.y : first.x;
      const fixed = vertical ? a - first.x : b - first.y;
      const diagonal = Math.ceil(fixed / pitch) * pitch - fixed, beside = Math.floor(fixed / pitch);
      let from = start;
      function vertex(at, y) {
        position.setXYZ(count++, vertical ? a : at, y, vertical ? at : b);
      }
      function until(to) {
        if (to <= from || to > end) return;
        const left = reverse ? to : from, right = reverse ? from : to;
        vertex(left, 0); vertex(left, -tileSkirt); vertex(right, 0); vertex(right, -tileSkirt);
        from = to;
      }
      /** `since` 부터 지금까지 놓은 면을 한 칸으로 닫는다. 칸 안에서 가장 낮은 땅의 치마 끝부터 가장 높은 땅까지가 상자의 높이다. */
      function close(since) {
        const quads = count / 4 - held, box = spans.count * 6, { boxes } = spans, p = Math.floor((since - origin) / pitch), q = Math.ceil((from - origin) / pitch);
        if (!quads) return;
        spans.start[spans.count] = held * 6; spans.sizes[spans.count++ * steps] = quads * 6;
        boxes[box] = vertical ? a : since; boxes[box + 3] = vertical ? a : from;
        boxes[box + 2] = vertical ? since : b; boxes[box + 5] = vertical ? from : b;
        if (vertical) writeHeights(lots, beside, p, beside + 1, q, boxes, box, sink); else writeHeights(lots, p, beside, q, beside + 1, boxes, box, sink);
        boxes[box + 1] -= tileSkirt;
        held += quads;
      }
      // Match both the grid lines and the SW–NE diagonal of each PlaneGeometry cell.
      let since = start;
      for (let node = Math.floor((start - origin) / pitch); origin + node * pitch < end; node++) {
        const line = origin + node * pitch;
        if (line > start && node % side === 0) { until(line); close(since); since = from; }
        until(line + diagonal);
        until(line + pitch);
      }
      until(end);
      close(since);
    }

    spans.count = 0;
    for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) {
      const bits = cells >> (row * 5 + col), built = bits & 1;
      const a = west + col * size, b = north + row * size;
      if (col < 4 && built !== (bits >> 1 & 1)) edge(a + size, b, true, !built);
      if (row < 4 && built !== (bits >> 5 & 1)) edge(a, b + size, false, built);
    }
    spans.drawn = held * 6;
    geometry.setDrawRange(0, spans.drawn);
    geometry.boundingSphere.center.set(west + size * 2.5, 440, north + size * 2.5);
    position.clearUpdateRanges();
    if (count) {
      position.addUpdateRange(0, count * 3);
      position.needsUpdate = true;
    }
  }
  return { mesh, spans, update };
}

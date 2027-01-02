import { drain } from './steps.js';
import * as THREE from 'three';
import { groundSampler } from '../mapped/spatial.js';
import { groundTextureSpan, groundTint } from './ground-surface.js';
import { besideCuts, onRim, rimCells, rimPieces } from './terrain-rims.js';

/** `keep` picks the 12 m cells to build, so a region and its surroundings can come one after the other. */
export const terrainMesh = (...args) => drain(terrainSteps(...args));

/** 물 안의 벽이 땅에서 얼마나 내려가 시작하는지(m). 땅은 수면보다 `over` 만큼 높다.
 * 셰이더는 물 안의 땅을 수면 위에서만 빼는데 화소마다 한 번 정한다. 땅에서 시작한 벽은 멀리서 한 화소에 수면 위아래가 함께 들어,
 * 빼지 않은 화소가 수면 위의 벽 색을 남긴다(조각 변의 흰 점선). 물 커튼(water-mesh.js)이 수면에서 8m 아래까지 가리므로 그 안에서 시작한다. */
const sunkWall = over => 3 + Math.max(0, Math.min(5, over));
/** 꼭짓점에서 뻗은 두 변을 이웃 칸과 같은 간격으로 나눈다. */
function corner(indexes, vertex, width, apex, first, second) {
  const point = ([col, row, dc, dr, step], n) => vertex(col + dc * step * n, row + dr * step * n);
  let i = 1, j = 1, p = point(first, 1), q = point(second, 1);
  indexes.push(apex, p, q);
  while (i * first[4] < width || j * second[4] < width) {
    if (j * second[4] >= width || i * first[4] <= j * second[4] && i * first[4] < width) {
      const next = point(first, ++i);
      indexes.push(p, next, q);
      p = next;
    } else {
      const next = point(second, ++j);
      indexes.push(p, next, q);
      q = next;
    }
  }
}

/** `shift` is where the grid lies in the city's metres and `waterY` the level its colour is reckoned from, for a tile.
 * `skirt` hangs a wall that many metres down from the edge of the kept cells, lit as the ground at its top. The far ground past a tile
 * lies on heights 75 m apart; where it lies lower than the tile's edge the wall closes the gap the sky showed through.
 * `wet` 는 물 안의 자리다. 두 끝이 물 안인 벽은 수면보다 3m 넘게 아래에서 시작한다(`sunkWall`). */
export function* terrainSteps(grid, material, approach, clearance, keep = () => true, { shift: [sx, sz] = [0, 0], waterY = 0, skirt = 0, wet = () => false } = {}) {
  const vertices = [], uv = [], indexes = [], colors = [], edges = [];
  const vertexByGridPosition = new Map();
  const ground = clearance?.surface ?? approach?.surface ?? groundSampler(grid);
  const patches = [...(approach?.boxes ?? []), ...(clearance ? [clearance.box] : [])];
  const streetPatches = approach?.streetPatches ?? [];
  const [originX, originZ] = grid.origin;
  const division = Math.round(grid.pitch / 1.5);
  const pitch = grid.pitch / division;
  const tint = new THREE.Color();
  const bare = groundSampler(grid), across = (grid.cols - 1) * division + 1, down = (grid.rows - 1) * division + 1;
  const heights = new Float64Array(across * down).fill(NaN);
  const heightAt = (col, row) => {
    const at = col + row * across;
    if (Number.isNaN(heights[at])) heights[at] = ground(originX + col * pitch, originZ + row * pitch);
    return heights[at];
  };
  const rims = approach?.rims ?? [], cut = rimCells(rims, ground, grid.origin, pitch, across, down), torn = new Set(), rimVertices = new Map();
  for (const key of cut.keys()) torn.add(Math.floor(key % across / division) + ',' + Math.floor(Math.floor(key / across) / division));

  function vertex(col, row) {
    const key = col + row * across;
    if (vertexByGridPosition.has(key)) return vertexByGridPosition.get(key);
    const index = place(originX + col * pitch, heightAt(col, row), originZ + row * pitch);
    vertexByGridPosition.set(key, index);
    return index;
  }

  function place(x, y, z) {
    const index = vertices.length / 3;
    vertices.push(x, y, z);
    uv.push(x / groundTextureSpan, z / groundTextureSpan);
    groundTint(tint, x + sx, y - waterY, z + sz).toArray(colors, index * 3);
    return index;
  }

  /** 땅이 끊기는 선이 지나는 1.5m 칸. 선의 양쪽을 따로 만들어 위의 바닥은 선까지 제 높이로, 아래의 땅은 선까지 제 땅으로 간다. 그 사이의 면은 옹벽이 막는다. */
  function tornCell(col, row, edges) {
    const frame = [[col, row], [col, row + 1], [col + 1, row + 1], [col + 1, row]].map(([c, r]) => [originX + c * pitch, originZ + r * pitch, c, r]);
    for (const piece of rimPieces(frame, edges)) {
      const middle = [0, 1].map(axis => piece.reduce((sum, p) => sum + p[axis], 0) / piece.length), above = rims.some(rim => rim.holds(...middle));
      const corners = piece.map(([x, z, c, r]) => c === undefined || onRim(edges, x, z) ? tornVertex(x, z, above, middle, frame, edges) : vertex(c, r));
      for (let i = 1; i + 1 < corners.length; i++) indexes.push(corners[0], corners[i], corners[i + 1]);
    }
  }

  function tornVertex(x, z, above, middle, frame, edges) {
    const key = Math.round(x * 1000) + ',' + Math.round(z * 1000) + ',' + above;
    if (rimVertices.has(key)) return rimVertices.get(key);
    // 선을 칸 끝까지 늘여 생긴 점은 옆 칸에 없다. 옆 칸의 변 위에 놓아 틈을 막는다.
    const ends = onRim(edges, x, z) ? undefined : besideCuts(frame, edges, x, z);
    let y;
    if (ends) {
      const [p, q] = ends, [from, to] = ends.map(([u, w, c, r]) => c === undefined ? vertices[tornVertex(u, w, above, middle, frame, edges) * 3 + 1] : heightAt(c, r));
      y = from + (to - from) * Math.hypot(x - p[0], z - p[1]) / Math.hypot(q[0] - p[0], q[1] - p[1]);
    } else {
      // 선 위의 점은 제 조각 쪽으로 1cm 들어간 자리의 높이를 쓴다.
      const long = Math.hypot(middle[0] - x, middle[1] - z) || 1;
      let sx = x + (middle[0] - x) / long * .01, sz = z + (middle[1] - z) / long * .01;
      // 그 방향이 끊기는 선을 따라가면 반대쪽 높이를 읽는다. 선에 수직으로 1cm 들어가 제 쪽의 점을 고른다.
      if (rims.some(rim => rim.holds(sx, sz)) !== above) {
        for (const [ax, az, bx, bz] of edges.filter(edge => onRim([edge], x, z))) for (const way of [1, -1]) {
          const edgeLong = Math.hypot(bx - ax, bz - az), px = x + (bz - az) / edgeLong * .01 * way, pz = z + (ax - bx) / edgeLong * .01 * way;
          if (rims.some(rim => rim.holds(px, pz)) === above) [sx, sz] = [px, pz];
        }
      }
      y = ground(sx, sz);
    }
    rimVertices.set(key, place(x, y, z));
    return rimVertices.get(key);
  }

  /** 칸 안의 점이 모두 원래 땅에 있으면 큰 삼각형 둘과 모양이 같다. */
  function reshaped(col, row, step) {
    for (let v = 0; v <= division; v += step) for (let u = 0; u <= division; u += step) {
      const c = col * division + u, r = row * division + v;
      if (Math.abs(heightAt(c, r) - bare(originX + c * pitch, originZ + r * pitch)) > 1e-4) return true;
    }
    return false;
  }

  // 칸마다 나눌 간격. 0은 만들지 않는 칸이다.
  const steps = new Uint8Array((grid.cols - 1) * (grid.rows - 1));
  for (let row = 0; row < grid.rows - 1; row++) {
    yield;
    for (let col = 0; col < grid.cols - 1; col++) {
      const x = originX + col * grid.pitch, z = originZ + row * grid.pitch;
      if (!keep(x + grid.pitch / 2, z + grid.pitch / 2)) continue;
      const intersects = ([left, top, right, bottom]) =>
        x < right && x + grid.pitch > left && z < bottom && z + grid.pitch > top;
      const step = patches.some(intersects) ? 1 : streetPatches.some(intersects) ? 2 : division;
      const key = col + ',' + row;
      steps[col + row * (grid.cols - 1)] = torn.has(key) ? 1 : step < division && reshaped(col, row, step) ? step : division;
    }
  }
  const stepAt = (col, row) => col < 0 || row < 0 || col >= grid.cols - 1 || row >= grid.rows - 1 ? division : steps[col + row * (grid.cols - 1)] || division;

  for (let row = 0; row < grid.rows - 1; row++) {
    yield;
    for (let col = 0; col < grid.cols - 1; col++) {
      const step = steps[col + row * (grid.cols - 1)];
      if (!step) continue;
      const x = originX + col * grid.pitch, z = originZ + row * grid.pitch;
      if (skirt) for (const [dc, dr, from, to] of [[0, -1, [0, 0], [1, 0]], [1, 0, [1, 0], [1, 1]], [0, 1, [1, 1], [0, 1]], [-1, 0, [0, 1], [0, 0]]]) {
        const nx = x + dc * grid.pitch, nz = z + dr * grid.pitch;
        if (keep(nx + grid.pitch / 2, nz + grid.pitch / 2) && col + dc >= 0 && row + dr >= 0 && col + dc < grid.cols - 1 && row + dr < grid.rows - 1) continue;
        for (let u = 0; u < division; u += step) {
          const at = part => [col * division + (from[0] + (to[0] - from[0]) * part / division) * division, row * division + (from[1] + (to[1] - from[1]) * part / division) * division];
          edges.push([vertex(...at(u)), vertex(...at(u + step))]);
        }
      }
      if (step === division) {
        const left = col * division, top = row * division, right = left + division, bottom = top + division;
        corner(indexes, vertex, division, vertex(left, top), [left, top, 0, 1, stepAt(col - 1, row)], [left, top, 1, 0, stepAt(col, row - 1)]);
        corner(indexes, vertex, division, vertex(right, bottom), [right, bottom, 0, -1, stepAt(col + 1, row)], [right, bottom, -1, 0, stepAt(col, row + 1)]);
        continue;
      }
      for (let v = 0; v < division; v += step) for (let u = 0; u < division; u += step) {
        const xx = col * division + u, zz = row * division + v;
        if (step === 1 && cut.has(xx + zz * across)) { tornCell(xx, zz, cut.get(xx + zz * across)); continue; }
        const nw = vertex(xx, zz), sw = vertex(xx, zz + step);
        const ne = vertex(xx + step, zz), se = vertex(xx + step, zz + step);
        indexes.push(nw, sw, ne, ne, sw, se);
      }
    }
  }

  yield;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indexes);
  geometry.computeVertexNormals();
  if (edges.length) {
    // The wall's corners are new, so the ground keeps its own directions at the edge; the wall takes them too.
    const normals = [...geometry.attributes.normal.array], first = vertices.length / 3;
    edges.forEach(([a, b], index) => {
      const place = [a, b].map(corner => vertices.slice(corner * 3, corner * 3 + 3)), sunk = place.every(([x, , z]) => wet(x, z));
      const [startA, startB] = place.map(([, y]) => sunk ? sunkWall(y - waterY) : 0);
      for (const [corner, down] of [[a, startA], [b, startB], [a, skirt], [b, skirt]]) {
        vertices.push(vertices[corner * 3], vertices[corner * 3 + 1] - down, vertices[corner * 3 + 2]);
        uv.push(uv[corner * 2], uv[corner * 2 + 1]);
        colors.push(colors[corner * 3], colors[corner * 3 + 1], colors[corner * 3 + 2]);
        normals.push(normals[corner * 3], normals[corner * 3 + 1], normals[corner * 3 + 2]);
      }
      const [top0, top1, foot0, foot1] = [0, 1, 2, 3].map(offset => first + index * 4 + offset);
      // Each edge runs clockwise round the kept cells as seen from above; these faces look outwards.
      indexes.push(top0, top1, foot0, top1, foot1, foot0);
    });
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setIndex(indexes);
  }
  const terrain = new THREE.Mesh(geometry, material);
  terrain.receiveShadow = true;
  return terrain;
}

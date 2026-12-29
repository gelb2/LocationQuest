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
const bankDivision = 4, bankShoulder = .6, bankHeightError = .1;
const bankSamples = bankDivision * 2;
const sides = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const corners = [[0, 0], [0, 1], [1, 1], [1, 0]];
const bankNeighbors = [[0, 0], ...sides];

/** 저장된 둑의 양쪽 60cm 비탈을 지나는 칸. 옹벽을 가르는 칸과 그 이웃은 그대로 둔다. */
function bankCells(banks, [originX, originZ], pitch, across, down, cut) {
  const cells = new Set();
  for (const bank of banks) for (let i = 4; i + 1 < bank.length; i += 3) {
    const ax = bank[i - 3] / 100, az = bank[i - 2] / 100, bx = bank[i] / 100, bz = bank[i + 1] / 100;
    const length = Math.hypot(bx - ax, bz - az);
    if (!length) continue;
    const dx = (bx - ax) / length, dz = (bz - az) / length, half = bank[0] / 100, reach = half + bankShoulder;
    const radius = (Math.abs(dx) + Math.abs(dz)) * pitch / 2;
    for (const side of [-1, 1]) {
      const x = -dz * side, z = dx * side;
      const west = Math.max(0, Math.floor((Math.min(ax, bx) + Math.min(x * half, x * reach) - originX) / pitch));
      const east = Math.min(across - 2, Math.floor((Math.max(ax, bx) + Math.max(x * half, x * reach) - originX) / pitch));
      const north = Math.max(0, Math.floor((Math.min(az, bz) + Math.min(z * half, z * reach) - originZ) / pitch));
      const south = Math.min(down - 2, Math.floor((Math.max(az, bz) + Math.max(z * half, z * reach) - originZ) / pitch));
      for (let row = north; row <= south; row++) for (let col = west; col <= east; col++) {
        const px = originX + (col + .5) * pitch - ax, pz = originZ + (row + .5) * pitch - az;
        const along = px * dx + pz * dz, aside = px * x + pz * z, key = col + row * across;
        if (along < -radius || along > length + radius || aside < half - radius || aside > reach + radius) continue;
        if (!cut.has(key) && !sides.some(([c, r]) => cut.has(key + c + r * across))) cells.add(key);
      }
    }
  }
  return cells;
}

function bankBlocks(cells, across, division) {
  const blocks = new Set();
  for (const key of cells) {
    const col = key % across, row = Math.floor(key / across);
    for (const [dx, dz] of bankNeighbors) blocks.add(Math.floor((col + dx) / division) + ',' + Math.floor((row + dz) / division));
  }
  return blocks;
}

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

/** 기존 대각선 양쪽이 각각 같은 높이 평면이면 안쪽 점만 뺀다. */
function bankPlane(indexes, height, vertex, col, row, size, step, centers) {
  const right = col + size, bottom = row + size;
  const nw = height(col, row), sw = height(col, bottom), ne = height(right, row), se = height(right, bottom);
  const plane = (u, v) => u + v <= size
    ? nw + ((ne - nw) * u + (sw - nw) * v) / size
    : se + ((sw - se) * (size - u) + (ne - se) * (size - v)) / size;
  for (let v = 0; v <= size; v += step) for (let u = 0; u <= size; u += step) {
    if (Math.abs(height(col + u, row + v) - plane(u, v)) > 1e-7) return false;
  }
  if (centers) for (let v = step / 2; v < size; v += step) for (let u = step / 2; u < size; u += step) {
    if (Math.abs(height(col + u, row + v) - plane(u, v)) >= bankHeightError - 1e-7) return false;
  }
  corner(indexes, vertex, size, vertex(col, row), [col, row, 0, 1, step], [col, row, 1, 0, step]);
  corner(indexes, vertex, size, vertex(right, bottom), [right, bottom, 0, -1, step], [right, bottom, -1, 0, step]);
  return true;
}

function bankSquares(col, row, size, step, fold, leaf) {
  if (size === step) { leaf(col, row); return; }
  if (fold(col, row, size)) return;
  const half = size / 2;
  for (const [dx, dz] of corners) bankSquares(col + dx * half, row + dz * half, half, step, fold, leaf);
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
  const banks = bankCells(approach?.banks ?? [], grid.origin, pitch, across, down, cut), bankPatches = bankBlocks(banks, across, division);
  const bankHeights = new Map(), bankVertices = new Map();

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

  const bankKey = (col, row) => col * bankSamples + row * across * bankSamples ** 2;
  function bankHeight(col, row) {
    if (Number.isInteger(col) && Number.isInteger(row)) return heightAt(col, row);
    const key = bankKey(col, row);
    if (!bankHeights.has(key)) bankHeights.set(key, ground(originX + col * pitch, originZ + row * pitch));
    return bankHeights.get(key);
  }

  function bankVertex(col, row) {
    if (Number.isInteger(col) && Number.isInteger(row)) return vertex(col, row);
    const key = bankKey(col, row);
    if (!bankVertices.has(key)) {
      const x = originX + col * pitch, z = originZ + row * pitch;
      bankVertices.set(key, place(x, bankHeight(col, row), z));
    }
    return bankVertices.get(key);
  }

  /** 땅이 끊기는 선이 지나는 1.5m 칸. 선의 양쪽을 따로 만들어 위의 바닥은 선까지 제 높이로, 아래의 땅은 선까지 제 땅으로 간다. 그 사이의 면은 옹벽이 막는다. */
  function tornCell(col, row, edges) {
    const frame = [[col, row], [col, row + 1], [col + 1, row + 1], [col + 1, row]].map(([c, r]) => [originX + c * pitch, originZ + r * pitch, c, r]);
    for (const piece of rimPieces(frame, edges)) {
      const middle = [0, 1].map(axis => piece.reduce((sum, p) => sum + p[axis], 0) / piece.length), above = rims.some(rim => rim.holds(...middle));
      const corners = piece.map(([x, z, c, r]) => c === undefined ? tornVertex(x, z, above, middle, frame, edges) : vertex(c, r));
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
      y = ground(x + (middle[0] - x) / long * .01, z + (middle[1] - z) / long * .01);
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
      steps[col + row * (grid.cols - 1)] = torn.has(key) || bankPatches.has(key) ? 1 : step < division && reshaped(col, row, step) ? step : division;
    }
  }
  const stepAt = (col, row) => col < 0 || row < 0 || col >= grid.cols - 1 || row >= grid.rows - 1 ? division : steps[col + row * (grid.cols - 1)] || division;

  const hasBank = (col, row) => banks.has(col + row * across);
  function bankEdge(col, row, step, dx, dz) {
    if (step === 1) return hasBank(col, row) || hasBank(col + dx, row + dz) ? bankDivision : 1;
    const nextCol = Math.floor((col + (dx > 0 ? step : dx)) / division), nextRow = Math.floor((row + (dz > 0 ? step : dz)) / division);
    return bankPatches.has(nextCol + ',' + nextRow) && stepAt(nextCol, nextRow) === 1 ? step : 1;
  }

  /** 비탈 칸은 작은 삼각형으로, 이웃 칸은 변을 공유하는 삼각형으로 그린다. */
  function drawBankCell(col, row, step, merge) {
    if (step === 1 && hasBank(col, row)) {
      const unit = 1 / bankDivision;
      const draw = (x, z) => {
        const nw = bankVertex(x, z), sw = bankVertex(x, z + unit), ne = bankVertex(x + unit, z), se = bankVertex(x + unit, z + unit);
        const cx = x + unit / 2, cz = z + unit / 2, y = bankHeight(cx, cz);
        if (Math.abs(y - (vertices[sw * 3 + 1] + vertices[ne * 3 + 1]) / 2) > bankHeightError) {
          const center = place(originX + cx * pitch, y, originZ + cz * pitch);
          indexes.push(center, nw, sw, center, sw, se, center, se, ne, center, ne, nw);
        } else indexes.push(nw, sw, ne, ne, sw, se);
      };
      if (merge) bankSquares(col, row, 1, unit, (x, z, size) => bankPlane(indexes, bankHeight, bankVertex, x, z, size, unit, true), draw);
      else for (let v = 0; v < 1; v += unit) for (let u = 0; u < 1; u += unit) draw(col + u, row + v);
      return true;
    }
    const parts = sides.map(([dx, dz]) => bankEdge(col, row, step, dx, dz));
    if (parts.every(count => count === 1)) return false;
    const center = bankVertex(col + step / 2, row + step / 2);
    for (const [i, count] of parts.entries()) {
      const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
      const at = k => bankVertex(col + (ax + (bx - ax) * k / count) * step, row + (az + (bz - az) * k / count) * step);
      for (let k = 0; k < count; k++) indexes.push(center, at(k), at(k + 1));
    }
    return true;
  }

  const plainBankSquare = (col, row, size) => {
    for (let v = 0; v < size; v++) for (let u = 0; u < size; u++) {
      if (bankNeighbors.some(([dx, dz]) => hasBank(col + u + dx, row + v + dz))) return false;
    }
    return bankPlane(indexes, heightAt, vertex, col, row, size, 1, false);
  };

  for (let row = 0; row < grid.rows - 1; row++) {
    yield;
    for (let col = 0; col < grid.cols - 1; col++) {
      const step = steps[col + row * (grid.cols - 1)];
      if (!step) continue;
      const key = col + ',' + row, bankPatch = bankPatches.has(key);
      const x = originX + col * grid.pitch, z = originZ + row * grid.pitch;
      if (skirt) for (const [dc, dr, from, to] of [[0, -1, [0, 0], [1, 0]], [1, 0, [1, 0], [1, 1]], [0, 1, [1, 1], [0, 1]], [-1, 0, [0, 1], [0, 0]]]) {
        const nx = x + dc * grid.pitch, nz = z + dr * grid.pitch;
        if (keep(nx + grid.pitch / 2, nz + grid.pitch / 2) && col + dc >= 0 && row + dr >= 0 && col + dc < grid.cols - 1 && row + dr < grid.rows - 1) continue;
        for (let u = 0; u < division; u += step) {
          const at = part => [col * division + (from[0] + (to[0] - from[0]) * part / division) * division, row * division + (from[1] + (to[1] - from[1]) * part / division) * division];
          if (!bankPatch || step !== 1) { edges.push([vertex(...at(u)), vertex(...at(u + step))]); continue; }
          const [x, z] = at(u), bankCol = x + Math.min(0, to[0] - from[0]) - Math.max(0, dc), bankRow = z + Math.min(0, to[1] - from[1]) - Math.max(0, dr);
          const count = bankEdge(bankCol, bankRow, 1, dc, dr);
          for (let i = 0; i < count; i++) edges.push([bankVertex(...at(u + i / count)), bankVertex(...at(u + (i + 1) / count))]);
        }
      }
      if (step === division) {
        const left = col * division, top = row * division, right = left + division, bottom = top + division;
        corner(indexes, vertex, division, vertex(left, top), [left, top, 0, 1, stepAt(col - 1, row)], [left, top, 1, 0, stepAt(col, row - 1)]);
        corner(indexes, vertex, division, vertex(right, bottom), [right, bottom, 0, -1, stepAt(col + 1, row)], [right, bottom, -1, 0, stepAt(col, row + 1)]);
        continue;
      }
      // 자른 가장자리와 옹벽 칸은 첫 메쉬의 삼각형까지 그대로 둔다.
      const merge = bankPatch && !torn.has(key) && sides.every(([dx, dz]) => {
        const c = col + dx, r = row + dz;
        return c >= 0 && c < grid.cols - 1 && r >= 0 && r < grid.rows - 1 && steps[c + r * (grid.cols - 1)] !== 0;
      });
      const left = col * division, top = row * division;
      const draw = (xx, zz) => {
        if (step === 1 && cut.has(xx + zz * across)) { tornCell(xx, zz, cut.get(xx + zz * across)); return; }
        if ((bankPatch || banks.size && step === 2) && drawBankCell(xx, zz, step, merge)) return;
        const nw = vertex(xx, zz), sw = vertex(xx, zz + step);
        const ne = vertex(xx + step, zz), se = vertex(xx + step, zz + step);
        indexes.push(nw, sw, ne, ne, sw, se);
      };
      if (merge && Number.isInteger(Math.log2(division))) bankSquares(left, top, division, 1, plainBankSquare, draw);
      else for (let v = 0; v < division; v += step) for (let u = 0; u < division; u += step) draw(left + u, top + v);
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

import { drain } from './steps.js';
import * as THREE from 'three';
import { groundSampler } from '../mapped/spatial.js';
import { groundTextureSpan, groundTint } from './ground-surface.js';

/** `keep` picks the 12 m cells to build, so a region and its surroundings can come one after the other. */
export const terrainMesh = (...args) => drain(terrainSteps(...args));

/** `shift` is where the grid lies in the city's metres and `waterY` the level its colour is reckoned from, for a tile.
 * `skirt` hangs a wall that many metres down from the edge of the kept cells, lit as the ground at its top. The far ground past a tile
 * lies on heights 75 m apart; where it lies lower than the tile's edge the wall closes the gap the sky showed through. */
export function* terrainSteps(grid, material, approach, clearance, keep = () => true, { shift: [sx, sz] = [0, 0], waterY = 0, skirt = 0 } = {}) {
  const vertices = [], uv = [], indexes = [], colors = [], edges = [];
  const vertexByGridPosition = new Map();
  const ground = clearance?.surface ?? approach?.surface ?? groundSampler(grid);
  const patches = [...(approach?.boxes ?? []), ...(clearance ? [clearance.box] : [])];
  const streetPatches = approach?.streetPatches ?? [];
  const [originX, originZ] = grid.origin;
  const division = Math.round(grid.pitch / 1.5);
  const pitch = grid.pitch / division;
  const tint = new THREE.Color();
  const bare = groundSampler(grid), across = (grid.cols - 1) * division + 1;
  const heights = new Float64Array(across * ((grid.rows - 1) * division + 1)).fill(NaN);
  const heightAt = (col, row) => {
    const at = col + row * across;
    if (Number.isNaN(heights[at])) heights[at] = ground(originX + col * pitch, originZ + row * pitch);
    return heights[at];
  };

  function vertex(col, row) {
    const key = col + row * across;
    if (vertexByGridPosition.has(key)) return vertexByGridPosition.get(key);
    const x = originX + col * pitch, z = originZ + row * pitch;
    const y = heightAt(col, row);
    const index = vertices.length / 3;
    vertexByGridPosition.set(key, index);
    vertices.push(x, y, z);
    uv.push(x / groundTextureSpan, z / groundTextureSpan);
    groundTint(tint, x + sx, y - waterY, z + sz).toArray(colors, index * 3);
    return index;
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
      steps[col + row * (grid.cols - 1)] = step < division && reshaped(col, row, step) ? step : division;
    }
  }
  const stepAt = (col, row) => col < 0 || row < 0 || col >= grid.cols - 1 || row >= grid.rows - 1 ? division : steps[col + row * (grid.cols - 1)] || division;

  /** 꼭짓점에서 뻗은 두 변 사이의 삼각형. 변마다 이웃 칸이 쓰는 점을 모두 지나 틈이 없다. */
  function corner(apex, first, second) {
    const point = ([col, row, dc, dr, step], n) => vertex(col + dc * step * n, row + dr * step * n);
    let i = 1, j = 1, p = point(first, 1), q = point(second, 1);
    indexes.push(apex, p, q);
    while (i * first[4] < division || j * second[4] < division) {
      if (j * second[4] >= division || i * first[4] <= j * second[4] && i * first[4] < division) {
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
        corner(vertex(left, top), [left, top, 0, 1, stepAt(col - 1, row)], [left, top, 1, 0, stepAt(col, row - 1)]);
        corner(vertex(right, bottom), [right, bottom, 0, -1, stepAt(col + 1, row)], [right, bottom, -1, 0, stepAt(col, row + 1)]);
        continue;
      }
      for (let v = 0; v < division; v += step) {
        for (let u = 0; u < division; u += step) {
          const xx = col * division + u, zz = row * division + v;
          const nw = vertex(xx, zz), sw = vertex(xx, zz + step);
          const ne = vertex(xx + step, zz), se = vertex(xx + step, zz + step);
          indexes.push(nw, sw, ne, ne, sw, se);
        }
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
      for (const [corner, down] of [[a, 0], [b, 0], [a, skirt], [b, skirt]]) {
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

import { drain } from './steps.js';
import * as THREE from 'three';
import { groundSampler } from '../mapped/spatial.js';
import { groundTextureSpan, groundTint } from './ground-surface.js';

/** `keep` picks the 12 m cells to build, so a region and its surroundings can come one after the other. */
export const terrainMesh = (...args) => drain(terrainSteps(...args));

/** `shift` is where the grid lies in the city's metres and `waterY` the level its colour is reckoned from, for a tile. */
export function* terrainSteps(grid, material, approach, clearance, keep = () => true, { shift: [sx, sz] = [0, 0], waterY = 0 } = {}) {
  const vertices = [], uv = [], indexes = [], colors = [];
  const vertexByGridPosition = new Map();
  const ground = clearance?.surface ?? approach?.surface ?? groundSampler(grid);
  const patches = [...(approach?.boxes ?? []), ...(clearance ? [clearance.box] : [])];
  const streetPatches = approach?.streetPatches ?? [];
  const [originX, originZ] = grid.origin;
  const division = Math.round(grid.pitch / 1.5);
  const pitch = grid.pitch / division;
  const tint = new THREE.Color();

  function vertex(col, row) {
    const key = col + row * ((grid.cols - 1) * division + 1);
    if (vertexByGridPosition.has(key)) return vertexByGridPosition.get(key);
    const x = originX + col * pitch, z = originZ + row * pitch;
    const y = ground(x, z);
    const index = vertices.length / 3;
    vertexByGridPosition.set(key, index);
    vertices.push(x, y, z);
    uv.push(x / groundTextureSpan, z / groundTextureSpan);
    groundTint(tint, x + sx, y - waterY, z + sz).toArray(colors, index * 3);
    return index;
  }

  for (let row = 0; row < grid.rows - 1; row++) {
    yield;
    for (let col = 0; col < grid.cols - 1; col++) {
      const x = originX + col * grid.pitch, z = originZ + row * grid.pitch;
      if (!keep(x + grid.pitch / 2, z + grid.pitch / 2)) continue;
      const intersects = ([left, top, right, bottom]) =>
        x < right && x + grid.pitch > left && z < bottom && z + grid.pitch > top;
      const step = patches.some(intersects) ? 1 : streetPatches.some(intersects) ? 2 : division;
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
  const terrain = new THREE.Mesh(geometry, material);
  terrain.receiveShadow = true;
  return terrain;
}

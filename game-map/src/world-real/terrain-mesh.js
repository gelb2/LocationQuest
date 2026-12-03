import * as THREE from 'three';
import { groundSampler } from '../mapped/spatial.js';

export function terrainMesh(grid, material, approach, clearance) {
  const vertices = [], uv = [], indexes = [], colors = [];
  const vertexByGridPosition = new Map();
  const ground = clearance?.surface ?? approach?.surface ?? groundSampler(grid);
  const patches = [...(approach?.boxes ?? []), ...(clearance ? [clearance.box] : [])];
  const streetPatches = approach?.streetPatches ?? [];
  const [originX, originZ] = grid.origin;
  const division = 16;
  const pitch = grid.pitch / division;
  const soil = new THREE.Color('#b1a991');
  const grass = new THREE.Color('#809172');
  const tint = new THREE.Color();

  function vertex(col, row) {
    const key = col + row * ((grid.cols - 1) * division + 1);
    if (vertexByGridPosition.has(key)) return vertexByGridPosition.get(key);
    const x = originX + col * pitch, z = originZ + row * pitch;
    const y = ground(x, z);
    const index = vertices.length / 3;
    vertexByGridPosition.set(key, index);
    vertices.push(x, y, z);
    uv.push(x / 21, z / 21);
    tint.copy(soil).lerp(grass, THREE.MathUtils.clamp((y - 4) / 65, 0, 1));
    const variation = .94 + (Math.sin(x * .033 + z * .02) * Math.cos(z * .041 - x * .01) + 1) * .047;
    colors.push(tint.r * variation, tint.g * variation, tint.b * variation);
    return index;
  }

  for (let row = 0; row < grid.rows - 1; row++) {
    for (let col = 0; col < grid.cols - 1; col++) {
      const x = originX + col * grid.pitch, z = originZ + row * grid.pitch;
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

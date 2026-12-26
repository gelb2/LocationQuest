// 정본: [지형 기복 음영](../../../design/LIGHTING-EFFECTS-CANON.md#지형-기복-음영)
import * as THREE from 'three';
import { patchMaterial } from './lod.js';

// The ground's sky: a 4 m raster of the ground and the roofs on it looks 6 m and 16 m away in six directions. What stands higher there
// closes the sky over it: the foot of a wall, a valley floor and the bottom of a slope go darker; a ridge and a roof stay open.
const cell = 4, six = Array.from({ length: 6 }, (_, i) => [Math.sin(i * 1.04719 + .34), Math.cos(i * 1.04719 + .34)]);
const rings = [{ metres: 6, radius: 7, weight: .64 }, { metres: 16, radius: 18, weight: .36 }];
// A tree's sky, from the 12 m grid of the ground alone: crowns on a ridge stay bright, those in a gully darken.
const eight = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4 + .39), Math.sin(i * Math.PI / 4 + .39)]);
const treeRings = [{ nodes: 1, radius: 14, weight: .64 }, { nodes: 3, radius: 40, weight: .36 }];
// A street lamp lights the ground around it in two soft rings, out to about 20 m.
const lampReach = 20, lampRings = [[.64, .015], [.36, .0455]];
/** Shared by every ground: where the sun stands along the ground, and how much the street lamps light it (0 by day, .31 at dusk, 1 at night). */
export const reliefSun = { value: new THREE.Vector2(-.977, .211) };
export const reliefLamps = { value: 0 };

const crossings = (ring, x, z) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};

function reliefGrid(origin, pitch, cols, rows) {
  const size = [Math.round((cols - 1) * pitch / cell), Math.round((rows - 1) * pitch / cell)];
  const node = (x, z) => [Math.min(cols - 1, Math.max(0, Math.round((x - origin[0]) / pitch))), Math.min(rows - 1, Math.max(0, Math.round((z - origin[1]) / pitch)))];
  return { size, node };
}

/** The relief of a tile, made a few rows a step: the ground's sky (red), its slope along x and z (green, blue, ±1 at 0 and 1)
 * and the light of its street lamps (alpha), on a 4 m raster of the height grid's extent. */
export function* reliefArrays({ heights, cols, rows, pitch, origin }, { buildings = [], lamps = [] } = {}) {
  const at = (c, r) => heights[Math.min(rows - 1, Math.max(0, r)) * cols + Math.min(cols - 1, Math.max(0, c))];
  const grid = (x, z) => {
    const c = Math.min(cols - 1.001, Math.max(0, (x - origin[0]) / pitch)), r = Math.min(rows - 1.001, Math.max(0, (z - origin[1]) / pitch));
    const c0 = Math.floor(c), r0 = Math.floor(r), fc = c - c0, fr = r - r0;
    return (at(c0, r0) * (1 - fc) + at(c0 + 1, r0) * fc) * (1 - fr) + (at(c0, r0 + 1) * (1 - fc) + at(c0 + 1, r0 + 1) * fc) * fr;
  };
  // Tree crowns: openness and slope on the nodes of the 12 m grid.
  const open = new Float32Array(cols * rows), slope = new Float32Array(cols * rows * 2);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (c === 0 && r % 30 === 29) yield;
    const i = r * cols + c, h = at(c, r);
    let closed = 0;
    for (const [dx, dz] of eight) for (const { nodes, radius, weight } of treeRings) {
      const there = grid(origin[0] + (c + dx * nodes) * pitch, origin[1] + (r + dz * nodes) * pitch);
      closed += Math.min(1, Math.max(0, (there - h) / radius * .85 - .035)) * weight;
    }
    open[i] = Math.max(.5, 1 - closed * .094 * 6 / eight.length);
    slope[i * 2] = (at(c + 1, r) - at(c - 1, r)) / (2 * pitch);
    slope[i * 2 + 1] = (at(c, r + 1) - at(c, r - 1)) / (2 * pitch);
  }
  yield;
  // The ground with the roofs on it.
  const { size, node } = reliefGrid(origin, pitch, cols, rows);
  const x0 = origin[0] + cell / 2, z0 = origin[1] + cell / 2, top = new Float32Array(size[0] * size[1]);
  for (let r = 0; r < size[1]; r++) {
    if (r % 90 === 89) yield;
    for (let c = 0; c < size[0]; c++) top[r * size[0] + c] = grid(x0 + c * cell, z0 + r * cell);
  }
  let counted = 0;
  for (const { ring, baseY, heightM } of buildings) {
    if (!ring?.length || !(heightM > 0)) continue;
    if (++counted % 400 === 0) yield;
    let [left, near, right, far] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, z] of ring) [left, near, right, far] = [Math.min(left, x), Math.min(near, z), Math.max(right, x), Math.max(far, z)];
    const roof = baseY + heightM;
    for (let r = Math.max(0, Math.ceil((near - z0) / cell)); r <= Math.min(size[1] - 1, Math.floor((far - z0) / cell)); r++)
      for (let c = Math.max(0, Math.ceil((left - x0) / cell)); c <= Math.min(size[0] - 1, Math.floor((right - x0) / cell)); c++)
        if (crossings(ring, x0 + c * cell, z0 + r * cell)) top[r * size[0] + c] = Math.max(top[r * size[0] + c], roof);
  }
  const height = (x, z) => {
    const c = Math.min(size[0] - 1.001, Math.max(0, x)), r = Math.min(size[1] - 1.001, Math.max(0, z)), c0 = Math.floor(c), r0 = Math.floor(r), fc = c - c0, fr = r - r0, i = r0 * size[0] + c0;
    return (top[i] * (1 - fc) + top[i + 1] * fc) * (1 - fr) + (top[i + size[0]] * (1 - fc) + top[i + size[0] + 1] * fc) * fr;
  };
  // The lamps' light on the ground.
  const lit = new Float32Array(size[0] * size[1]), reach = Math.ceil(lampReach / cell);
  for (const { point: [x, z], y } of lamps) {
    // 상판에 선 등은 밑의 땅과 물을 비추지 않는다.
    if (y !== undefined) continue;
    const lc = Math.round((x - x0) / cell), lr = Math.round((z - z0) / cell);
    for (let r = Math.max(0, lr - reach); r <= Math.min(size[1] - 1, lr + reach); r++) for (let c = Math.max(0, lc - reach); c <= Math.min(size[0] - 1, lc + reach); c++) {
      const d2 = (x0 + c * cell - x) ** 2 + (z0 + r * cell - z) ** 2;
      lit[r * size[0] + c] += lampRings[0][0] * Math.exp(-lampRings[0][1] * d2) + lampRings[1][0] * Math.exp(-lampRings[1][1] * d2);
    }
  }
  yield;
  const bytes = new Uint8Array(size[0] * size[1] * 4);
  for (let r = 0; r < size[1]; r++) {
    if (r % 16 === 15) yield;
    for (let c = 0; c < size[0]; c++) {
      const i = r * size[0] + c, h = top[i];
      let closed = 0;
      for (const [dx, dz] of six) for (const { metres, radius, weight } of rings)
        closed += Math.min(1, Math.max(0, (height(c + dx * metres / cell, r + dz * metres / cell) - h) / radius * .85 - .035)) * weight;
      const [nc, nr] = node(x0 + c * cell, z0 + r * cell), n = nr * cols + nc;
      bytes[i * 4] = Math.max(.48, 1 - closed * .094) * 255;
      bytes[i * 4 + 1] = (.5 + .5 * Math.max(-1, Math.min(1, slope[n * 2]))) * 255;
      bytes[i * 4 + 2] = (.5 + .5 * Math.max(-1, Math.min(1, slope[n * 2 + 1]))) * 255;
      bytes[i * 4 + 3] = Math.min(1, lit[i]) * 255;
    }
  }
  return { bytes, slope, open };
}

/** The worker transfers the three arrays. Only the page creates the GPU texture and tree light sampler. */
export function reliefFromArrays({ origin, pitch, cols, rows }, { bytes, slope, open }) {
  const { size, node } = reliefGrid(origin, pitch, cols, rows);
  const texture = new THREE.DataTexture(bytes, size[0], size[1]);
  Object.assign(texture, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true });
  return {
    texture, area: new THREE.Vector4(origin[0], origin[1], size[0] * cell, size[1] * cell),
    /** How much of the sky a tree crown standing at x, z has beside a crown on flat open ground, and the slope it stands on. */
    crown(x, z) {
      const [c, r] = node(x, z), i = r * cols + c;
      return { light: .75 + .25 * open[i], slope: [slope[i * 2], slope[i * 2 + 1]] };
    },
  };
}

export function* reliefSteps(elevation, extras) {
  return reliefFromArrays(elevation, yield* reliefArrays(elevation, extras));
}

/** The same, all at once. */
export function reliefOf(elevation, extras) {
  const steps = reliefSteps(elevation, extras);
  for (;;) { const step = steps.next(); if (step.done) return step.value; }
}

/** A tile's ground reads its relief through `near`; without `relief` the uniforms are only made, level, open and unlit. */
export function useRelief(near, relief) {
  near.relief ??= { value: neutral() };
  near.reliefArea ??= { value: new THREE.Vector4(-1, -1, 2, 2) };
  if (!relief) return;
  near.relief.value = relief.texture;
  near.reliefArea.value.copy(relief.area);
}

/** A tile leaving its slot gives its relief back. */
export function dropRelief(near, relief) {
  if (near.relief?.value === relief.texture) near.relief.value = neutral();
  relief.texture.dispose();
}

let flat;
/** Open, level ground: the relief of a map without a height grid. */
function neutral() {
  if (!flat) flat = Object.assign(new THREE.DataTexture(new Uint8Array([255, 128, 128, 0]), 1, 1), { needsUpdate: true });
  return flat;
}

/** Tree crowns take the sky and the slope of the ground they stand on. */
export function shadeRows(rows, relief, tint = new THREE.Color()) {
  for (const row of rows) {
    const { light, slope } = relief.crown(row.x, row.z);
    row.tint = tint.set(row.tint).multiplyScalar(light).getHex();
    row.slope = slope;
  }
}

/** How far a slope turns to the sun: up to .42, and down to -.55 on the far side. The shaders ask the same of the ground and of the crowns on it. */
export const facingSun = ([x, z]) => Math.min(.42, Math.max(-.55, -(x * reliefSun.value.x + z * reliefSun.value.y) * 1.7));
const facingShader = slope => `clamp(-dot(${slope}, reliefSun) * 1.7, -.55, .42)`;

const crownSlope = .45, sloped = new WeakSet();
/** A crown's light on its slope, on the page and in the shader. The sun moves over the trees as it does over the ground. */
export const slopeLight = slope => slope ? 1 + facingSun(slope) * crownSlope : 1;
/** Lights the instances of a tree material by their `treeSlope`. A mesh without it stands on level ground. */
export function slopeLit(material) {
  if (sloped.has(material)) return;
  sloped.add(material);
  patchMaterial(material, 'tree-slope', shader => {
    shader.uniforms.reliefSun = reliefSun;
    shader.vertexShader = 'attribute vec2 treeSlope; uniform vec2 reliefSun;\n' + shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vColor.rgb *= 1. + ${facingShader('treeSlope')} * ${crownSlope};`);
  });
}
/** Slopes of tree instances, up to ±1 as the ground's. */
export const slopeAttribute = count => new THREE.InstancedBufferAttribute(new Int16Array(count * 2), 2, true);

// Read by the ground's shader: openness darkens the sky light, the slope to the sun brightens or dims grass and bare earth,
// and after dark the lamps' light falls on the ground around them.
export const reliefShader = `
  vec4 reliefNode = texture2D(terrainRelief, (local - reliefArea.xy) / reliefArea.zw);
  float reliefOpen = reliefNode.r;
  float reliefFacing = ${facingShader('(reliefNode.gb * 2. - 1.)')};
  float lampPool = reliefNode.a * reliefLamps;
`;

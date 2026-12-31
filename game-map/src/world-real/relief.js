// 정본: [지형 기복 음영](../../../design/LIGHTING-EFFECTS-CANON.md#지형-기복-음영)
import * as THREE from 'three';
import { dropOnUpload, letGo } from '../webgl-resources.js';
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

function crossings(ring, x, z) {
  let inside = false;
  for (let i = 0, last = ring[ring.length - 1]; i < ring.length; last = ring[i++]) {
    const own = ring[i], zi = own[1], zj = last[1];
    if ((zi > z) !== (zj > z) && x < (last[0] - own[0]) * (z - zi) / (zj - zi) + own[0]) inside = !inside;
  }
  return inside;
}

function reliefGrid(origin, pitch, cols, rows) {
  const size = [Math.round((cols - 1) * pitch / cell), Math.round((rows - 1) * pitch / cell)];
  const node = (x, z) => [Math.min(cols - 1, Math.max(0, Math.round((x - origin[0]) / pitch))), Math.min(rows - 1, Math.max(0, Math.round((z - origin[1]) / pitch)))];
  return { size, node };
}

/** 살피는 방향과 거리를 [x 걸음, z 걸음, 트인 거리, 몫] 넷씩 한 줄로 편다. */
const looks = (directions, rings, step) => Float64Array.from(directions.flatMap(([dx, dz]) => rings.flatMap(ring => [step(dx, ring), step(dz, ring), ring.radius, ring.weight])));
const treeLooks = looks(eight, treeRings, (d, { nodes }) => d * nodes), groundLooks = looks(six, rings, (d, { metres }) => d * metres / cell);

// 아래 셋은 조각 하나에 6만 칸을 도는 셈이다. 생성 함수 안에서 돌거나 칸마다 배열을 만들면 스레드에 조각마다 쓰레기가 수십 MB 쌓이므로, 줄 하나를 함수 하나로 두고 수만 다룬다.
/** 높이 격자 사이의 높이. */
function heightAt(heights, cols, rows, x, z) {
  const c = Math.min(cols - 1.001, Math.max(0, x)), r = Math.min(rows - 1.001, Math.max(0, z)), c0 = Math.floor(c), r0 = Math.floor(r), fc = c - c0, fr = r - r0, i = r0 * cols + c0;
  return (heights[i] * (1 - fc) + heights[i + 1] * fc) * (1 - fr) + (heights[i + cols] * (1 - fc) + heights[i + cols + 1] * fc) * fr;
}

/** 나무 머리의 트임과 비탈을 12m 격자의 한 줄에 적는다. */
function crownRow({ heights, cols, rows, pitch, origin: [west, north] }, r, open, slope) {
  const above = Math.max(0, r - 1) * cols, below = Math.min(rows - 1, r + 1) * cols, line = r * cols;
  for (let c = 0; c < cols; c++) {
    const i = line + c, h = heights[i];
    let closed = 0;
    for (let k = 0; k < treeLooks.length; k += 4) {
      const there = heightAt(heights, cols, rows, (west + (c + treeLooks[k]) * pitch - west) / pitch, (north + (r + treeLooks[k + 1]) * pitch - north) / pitch);
      closed += Math.min(1, Math.max(0, (there - h) / treeLooks[k + 2] * .85 - .035)) * treeLooks[k + 3];
    }
    open[i] = Math.max(.5, 1 - closed * .094 * 6 / eight.length);
    slope[i * 2] = (heights[line + Math.min(cols - 1, c + 1)] - heights[line + Math.max(0, c - 1)]) / (2 * pitch);
    slope[i * 2 + 1] = (heights[below + c] - heights[above + c]) / (2 * pitch);
  }
}

/** 지붕 하나를 4m 격자에 올린다. */
function raiseRoof(top, width, depth, x0, z0, ring, roof) {
  let left = Infinity, near = Infinity, right = -Infinity, far = -Infinity;
  for (let i = 0; i < ring.length; i++) { const x = ring[i][0], z = ring[i][1]; left = Math.min(left, x); near = Math.min(near, z); right = Math.max(right, x); far = Math.max(far, z); }
  const west = Math.max(0, Math.ceil((left - x0) / cell)), east = Math.min(width - 1, Math.floor((right - x0) / cell)), south = Math.min(depth - 1, Math.floor((far - z0) / cell));
  for (let r = Math.max(0, Math.ceil((near - z0) / cell)); r <= south; r++) for (let c = west; c <= east; c++)
    if (crossings(ring, x0 + c * cell, z0 + r * cell)) top[r * width + c] = Math.max(top[r * width + c], roof);
}

/** 그림의 한 줄: 땅의 트임, 비탈, 등불. */
function shadeRow({ cols, rows, pitch, origin }, r, width, depth, top, slope, lit, bytes) {
  const x0 = origin[0] + cell / 2, z0 = origin[1] + cell / 2, nr = Math.min(rows - 1, Math.max(0, Math.round((z0 + r * cell - origin[1]) / pitch))) * cols;
  for (let c = 0; c < width; c++) {
    const i = r * width + c, h = top[i], n = nr + Math.min(cols - 1, Math.max(0, Math.round((x0 + c * cell - origin[0]) / pitch)));
    let closed = 0;
    for (let k = 0; k < groundLooks.length; k += 4)
      closed += Math.min(1, Math.max(0, (heightAt(top, width, depth, c + groundLooks[k], r + groundLooks[k + 1]) - h) / groundLooks[k + 2] * .85 - .035)) * groundLooks[k + 3];
    bytes[i * 4] = Math.max(.48, 1 - closed * .094) * 255;
    bytes[i * 4 + 1] = (.5 + .5 * Math.max(-1, Math.min(1, slope[n * 2]))) * 255;
    bytes[i * 4 + 2] = (.5 + .5 * Math.max(-1, Math.min(1, slope[n * 2 + 1]))) * 255;
    bytes[i * 4 + 3] = Math.min(1, lit[i]) * 255;
  }
}

/** The relief of a tile, made a few rows a step: the ground's sky (red), its slope along x and z (green, blue, ±1 at 0 and 1)
 * and the light of its street lamps (alpha), on a 4 m raster of the height grid's extent. */
export function* reliefArrays(elevation, { buildings = [], lamps = [] } = {}) {
  const { heights, cols, rows, pitch, origin } = elevation;
  // Tree crowns: openness and slope on the nodes of the 12 m grid.
  const open = new Float32Array(cols * rows), slope = new Float32Array(cols * rows * 2);
  for (let r = 0; r < rows; r++) {
    if (r % 30 === 29) yield;
    crownRow(elevation, r, open, slope);
  }
  yield;
  // The ground with the roofs on it.
  const { size: [width, depth] } = reliefGrid(origin, pitch, cols, rows);
  const x0 = origin[0] + cell / 2, z0 = origin[1] + cell / 2, top = new Float32Array(width * depth);
  const groundRow = r => { for (let c = 0; c < width; c++) top[r * width + c] = heightAt(heights, cols, rows, (x0 + c * cell - origin[0]) / pitch, (z0 + r * cell - origin[1]) / pitch); };
  for (let r = 0; r < depth; r++) {
    if (r % 90 === 89) yield;
    groundRow(r);
  }
  let counted = 0;
  for (let i = 0; i < buildings.length; i++) {
    const { ring, baseY, heightM } = buildings[i];
    if (!ring?.length || !(heightM > 0)) continue;
    if (++counted % 400 === 0) yield;
    raiseRoof(top, width, depth, x0, z0, ring, baseY + heightM);
  }
  // The lamps' light on the ground.
  const lit = new Float32Array(width * depth), reach = Math.ceil(lampReach / cell);
  const light = ({ point: [x, z] }) => {
    const lc = Math.round((x - x0) / cell), lr = Math.round((z - z0) / cell);
    for (let r = Math.max(0, lr - reach); r <= Math.min(depth - 1, lr + reach); r++) for (let c = Math.max(0, lc - reach); c <= Math.min(width - 1, lc + reach); c++) {
      const d2 = (x0 + c * cell - x) ** 2 + (z0 + r * cell - z) ** 2;
      lit[r * width + c] += lampRings[0][0] * Math.exp(-lampRings[0][1] * d2) + lampRings[1][0] * Math.exp(-lampRings[1][1] * d2);
    }
  };
  // 상판에 선 등은 밑의 땅과 물을 비추지 않는다.
  for (let i = 0; i < lamps.length; i++) if (lamps[i].y === undefined) light(lamps[i]);
  yield;
  const bytes = new Uint8Array(width * depth * 4);
  for (let r = 0; r < depth; r++) {
    if (r % 16 === 15) yield;
    shadeRow(elevation, r, width, depth, top, slope, lit, bytes);
  }
  return { bytes, slope, open };
}

/** The worker transfers the three arrays. Only the page creates the GPU texture and tree light sampler. */
export function reliefFromArrays({ origin, pitch, cols, rows }, { bytes, slope, open }) {
  const { size, node } = reliefGrid(origin, pitch, cols, rows);
  const texture = dropOnUpload(new THREE.DataTexture(bytes, size[0], size[1]));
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
  letGo(relief.texture);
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

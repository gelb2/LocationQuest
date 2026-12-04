import * as THREE from 'three';
import { groundSampler, hashId } from '../mapped/spatial.js';
import { profiles, projectShadow } from '../lighting.js';
import { GeometryBatch } from './geometry.js';

// One colour per satellite class: trees, shrubs, grass, fields, built, bare ground, water and wetland.
const classColors = { 0: '#43582f', 1: '#5f7240', 2: '#617a3c', 3: '#73803f', 4: '#7a776d', 5: '#a29781', 7: '#4a686a', 8: '#70855f' };
const houses = [0, 1, 2, 3, 4, 6];

export function coverAt({ origin: [west, north], pitch, cols, rows, cells }) {
  return (x, z) => {
    const col = Math.round((x - west) / pitch), row = Math.round((z - north) / pitch);
    return col < 0 || row < 0 || col >= cols || row >= rows ? undefined : cells[row * cols + col];
  };
}

/** Ground beyond the surveyed terrain. It starts at the height of the terrain's own edge. */
export function groundAround({ surroundings: { near, far }, ...grid }, inner) {
  const heights = [near, far].map(groundSampler), edge = inner ?? groundSampler(grid);
  const [west, north] = grid.origin, east = west + (grid.cols - 1) * grid.pitch, south = north + (grid.rows - 1) * grid.pitch;
  const outside = (x, z, reach) => Math.max(Math.abs(x), Math.abs(z)) - reach;
  return (x, z) => {
    const gap = Math.hypot(Math.max(west - x, 0, x - east), Math.max(north - z, 0, z - south));
    if (!gap) return edge(x, z);
    const distant = THREE.MathUtils.lerp(heights[0](x, z), heights[1](x, z), THREE.MathUtils.smoothstep(outside(x, z, -near.origin[0]), -400, 0));
    return THREE.MathUtils.lerp(edge(THREE.MathUtils.clamp(x, west, east), THREE.MathUtils.clamp(z, north, south)), distant, THREE.MathUtils.smoothstep(gap, 0, 170));
  };
}

export function coverCanvas({ cols, rows, cells }, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d'), image = ctx.createImageData(cols, rows);
  [...cells].forEach((key, index) => image.data.set([...paint(key), 255], index * 4));
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function drawRings(ctx, rings) {
  ctx.beginPath();
  for (const ring of rings) ring.forEach(([x, z], index) => index ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
  ctx.fill('evenodd');
}

const outline = ([x, z, length, width, turn], dx = 0, dz = 0) => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => [x + dx + (u * length * c - v * width * s) / 2, z + dz + (u * length * s + v * width * c) / 2]);
};

function landTexture({ farCover, streets, water, buildings }, reach, size, anisotropy) {
  const color = new THREE.Color(), bytes = {};
  for (const [key, hex] of Object.entries(classColors)) bytes[key] = [16, 8, 0].map(shift => color.set(hex).getHex() >> shift & 255);
  const cells = coverCanvas(farCover, key => bytes[key] ?? bytes[4]), canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(size / reach / 2, 0, 0, size / reach / 2, size / 2, size / 2);
  const half = farCover.pitch / 2, [west, north] = farCover.origin;
  ctx.drawImage(cells, west - half, north - half, farCover.cols * farCover.pitch, farCover.rows * farCover.pitch);
  ctx.fillStyle = '#5e5d5a';
  for (const rings of streets) drawRings(ctx, rings);
  ctx.fillStyle = '#3a5c63';
  for (const rings of water) drawRings(ctx, rings);
  // Shadows of the distant blocks are painted, so they need no shadow map.
  ctx.beginPath();
  for (const item of buildings) for (const part of [0, .35, .7, 1]) {
    outline(item, ...projectShadow(0, 0, item[5] * part, profiles.day.sun.position)).forEach(([x, z], index) => index ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
  }
  ctx.fillStyle = '#1b222c80';
  ctx.fill('nonzero');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

/** A square of ground with a rectangular hole. Lines run closer along the hole, so both sides meet at the same height. */
function groundSquare(reach, pitch, hole, fine, ground) {
  const lines = axis => {
    const low = hole[axis], high = hole[axis + 2], inner = Math.ceil((high - low) / fine), values = [];
    for (let at = -reach; at < low - pitch / 3; at += pitch) values.push(at);
    for (let step = 0; step <= inner; step++) values.push(low + (high - low) * step / inner);
    for (let at = reach; at > high + pitch / 3; at -= pitch) values.push(at);
    return values.sort((a, b) => a - b);
  };
  const xs = lines(0), zs = lines(1), positions = [], uv = [], index = [];
  for (const z of zs) for (const x of xs) {
    positions.push(x, ground(x, z), z);
    uv.push(x / reach / 2 + .5, .5 - z / reach / 2);
  }
  for (let row = 0; row < zs.length - 1; row++) for (let col = 0; col < xs.length - 1; col++) {
    const x = (xs[col] + xs[col + 1]) / 2, z = (zs[row] + zs[row + 1]) / 2;
    if (x > hole[0] && x < hole[2] && z > hole[1] && z < hole[3]) continue;
    const at = row * xs.length + col;
    index.push(at, at + xs.length, at + 1, at + 1, at + xs.length, at + xs.length + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function landMaterial(map, reach, detail) {
  const material = new THREE.MeshStandardMaterial({ map, roughness: .95 });
  material.userData.extraTextures = [detail];
  material.onBeforeCompile = shader => {
    shader.uniforms.landDetail = { value: detail };
    shader.fragmentShader = 'uniform sampler2D landDetail;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
      vec2 landAt = (vMapUv - .5) * ${(reach * 2).toFixed(1)};
      vec4 broad = texture2D(landDetail, landAt / 620.), clump = texture2D(landDetail, landAt / 97. + broad.rg * .2);
      vec4 land = texture2D(map, vMapUv + (clump.rb - .5) * ${(5 / reach).toFixed(5)});
      // Green ground is broken into crowns of light and shade. Streets and roofs stay even.
      float leafy = smoothstep(.0, .05, land.g - max(land.r, land.b));
      float crown = texture2D(landDetail, mat2(.8, -.6, .6, .8) * landAt / 330.).b * .5 + texture2D(landDetail, landAt / 147.).b * .5;
      float shade = .30 + 1.15 * crown + .35 * (broad.r - .5);
      diffuseColor.rgb *= land.rgb * mix(.90 + .2 * clump.r, shade, leafy);`);
  };
  return material;
}

/** The real hills, streets and blocks around the map. Everything is merged and casts no shadow. */
export function assembleSurroundings(group, data, ground, mats, { compact, anisotropy }) {
  const { surroundings, pitch } = data.elevation, hole = data.manifest.bounds;
  const { near, far } = surroundings, span = -near.origin[0], horizon = -far.origin[0];
  for (const [reach, step, size, gap, fine] of [[span, near.pitch, compact ? 1024 : 2048, hole, pitch], [horizon, far.pitch, 512, [-span, -span, span, span], near.pitch]]) {
    const land = new THREE.Mesh(groundSquare(reach, step, gap, fine, ground), landMaterial(landTexture(surroundings, reach, size, anisotropy), reach, mats.detail));
    land.name = 'Surrounding ground';
    group.add(land);
  }
  const walls = new Map(), roofs = new Map();
  const batch = (map, key) => map.get(key) ?? map.set(key, new GeometryBatch()).get(key);
  for (const item of surroundings.buildings) {
    const [x, z, length, width, , height] = item, seed = hashId(x + ':' + z), y = ground(x, z);
    const style = height > 34 ? 9 : length * width > 620 && height < 12 ? 8 : houses[seed % houses.length];
    const shape = { ring: outline(item), holes: [] }, top = y + height;
    batch(walls, style).walls(shape, y - 2, top, true);
    batch(roofs, style).floor(shape, () => top);
  }
  for (const [map, materials] of [[walls, mats.facades], [roofs, mats.roofs]]) {
    for (const [style, shapes] of map) {
      const mesh = shapes.mesh(materials[style], { receive: false });
      mesh.name = 'Surrounding buildings';
      group.add(mesh);
    }
  }
}

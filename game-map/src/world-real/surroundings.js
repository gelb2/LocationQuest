import * as THREE from 'three';
import { hashId } from '../mapped/spatial.js';
import { blockOutline } from '../mapped/surroundings.js';
import { profiles, projectShadow } from '../lighting.js';
import { GeometryBatch } from './geometry.js';

// One colour per satellite class: trees, shrubs, grass, fields, built, bare ground, water and wetland.
const classColors = { 0: '#43582f', 1: '#5f7240', 2: '#7d9450', 3: '#818a52', 4: '#7f7d76', 5: '#a29a86', 7: '#4a686a', 8: '#70855f' };
const plots = ['#8f8d85', '#84827b', '#757471', '#969388', '#878174', '#6c7064'];
const houses = [0, 1, 2, 3, 4, 6];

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
  for (const [x, z, length, width, turn] of buildings) {
    ctx.fillStyle = plots[hashId(x + ':' + z) % plots.length];
    ctx.beginPath();
    blockOutline([x, z, length + 9, width + 9, turn]).forEach(([px, pz], index) => index ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz));
    ctx.fill();
  }
  ctx.fillStyle = '#4b4c4e';
  for (const rings of streets) drawRings(ctx, rings);
  ctx.fillStyle = '#34585a';
  for (const rings of water) drawRings(ctx, rings);
  // Shadows of the distant blocks are painted, so they need no shadow map.
  ctx.beginPath();
  for (const item of buildings) for (const part of [0, .35, .7, 1]) {
    blockOutline(item, ...projectShadow(0, 0, item[5] * part, profiles.day.sun.position)).forEach(([x, z], index) => index ? ctx.lineTo(x, z) : ctx.moveTo(x, z));
  }
  ctx.fillStyle = '#1b222c80';
  ctx.fill('nonzero');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

const tuck = 1.5;

/** A square of ground with a rectangular hole. Lines run closer along the hole, so both sides meet at the same height.
 * A rim of it runs on below the ground inside, so no gap opens between them on a slope. */
function groundSquare(reach, pitch, hole, fine, ground) {
  const lines = axis => {
    const low = hole[axis], high = hole[axis + 2], inner = Math.ceil((high - low) / fine), values = [];
    for (let at = -reach; at < low - pitch / 3; at += pitch) values.push(at);
    for (let step = 0; step <= inner; step++) values.push(low + (high - low) * step / inner);
    for (let at = reach; at > high + pitch / 3; at -= pitch) values.push(at);
    return values.sort((a, b) => a - b);
  };
  const inHole = (x, z) => x > hole[0] + .1 && x < hole[2] - .1 && z > hole[1] + .1 && z < hole[3] - .1;
  const xs = lines(0), zs = lines(1), positions = [], uv = [], index = [];
  for (const z of zs) for (const x of xs) {
    positions.push(x, ground(x, z) - (inHole(x, z) ? tuck : 0), z);
    uv.push(x / reach / 2 + .5, .5 - z / reach / 2);
  }
  for (let row = 0; row < zs.length - 1; row++) for (let col = 0; col < xs.length - 1; col++) {
    if ([[col, row], [col + 1, row], [col, row + 1], [col + 1, row + 1]].every(([c, r]) => inHole(xs[c], zs[r]))) continue;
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
      vec4 land = texture2D(map, vMapUv), bent = texture2D(map, vMapUv + (clump.rb - .5) * ${(5 / reach).toFixed(5)});
      // The edge of a wood is ragged, the edge of a street is not.
      land = mix(land, bent, smoothstep(.0, .05, min(land.g - max(land.r, land.b), bent.g - max(bent.r, bent.b)) + .02));
      // Up close the far ground has the grain of asphalt and concrete.
      float nearLand = 1. - smoothstep(.06, .5, max(length(dFdx(landAt)), length(dFdy(landAt))));
      land.rgb *= 1. + nearLand * ((texture2D(landDetail, landAt / 2.7).r - .5) * .42 + (texture2D(landDetail, landAt / 17.).g - .4) * .30);
      // Green ground is broken into crowns of light and shade. Streets and roofs stay even.
      float leafy = smoothstep(.0, .05, land.g - max(land.r, land.b)) * (1. - .75 * smoothstep(.16, .24, land.g));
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
    const shape = { ring: blockOutline(item), holes: [] }, top = y + height;
    batch(walls, style).walls(shape, y - 2, top, { base: y, height: height / Math.max(1, Math.round(height / 3.2)), tone: seed % 100 / 100 });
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

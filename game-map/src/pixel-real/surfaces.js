import { surfaceFields } from '../mapped/surface-detail.js';

const tileSize = 128;

async function readImage(name) {
  const picture = new Image();
  picture.src = import.meta.env.BASE_URL + 'assets/surfaces/' + name + '-diff.webp';
  await picture.decode();
  return picture;
}

const layers = {
  soil: { base: [145, 108, 65], contrast: .76, meters: 93, source: 'land' },
  stones: { base: [172, 154, 114], contrast: .58, meters: 18, channel: 1, alpha: [69, 222] },
  grass: { base: [94, 123, 55], contrast: .8, meters: 59, source: 'turf', channel: 2 },
  grassPatches: { base: [77, 111, 42], contrast: .84, meters: 33, channel: 2, alpha: [37, 190] },
  dampSoil: { base: [97, 77, 53], contrast: .83, meters: 46, channel: 0 },
  path: { base: [143, 115, 78], contrast: .73, meters: 43, source: 'paved' },
  street: { base: [85, 86, 81], contrast: .61, meters: 58, source: 'paved' },
  deepWater: { base: [36, 88, 98], contrast: .69, meters: 126, channel: 0 },
  riverbed: { base: [151, 132, 92], contrast: .87, meters: 19, source: 'land', channel: 1 },
  waterFlow: { base: [101, 159, 150], contrast: .70, meters: 37, channel: 3, alpha: [140, 245] },
  waterGlints: { base: [183, 207, 170], contrast: .78, meters: 14, channel: 3, alpha: [174, 253] },
};

function tile(picture, noise, { base, contrast, channel = 0, alpha }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = tileSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (picture) ctx.drawImage(picture, 0, 0, tileSize, tileSize);
  const image = ctx.getImageData(0, 0, tileSize, tileSize);
  const pixels = image.data;
  for (let i = 0; i < pixels.length; i += 4) {
    const value = noise[i + channel];
    const light = picture ? (pixels[i] * .21 + pixels[i + 1] * .72 + pixels[i + 2] * .07) : value;
    const shade = light * .64 + value * .36;
    const weather = Math.floor(shade / 13) * 13 - 117;
    for (let index = 0; index < 3; index++) pixels[i + index] = base[index] + weather * contrast;
    pixels[i + 3] = alpha ? (value - alpha[0]) * 255 / (alpha[1] - alpha[0]) : 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

export async function loadPixelSurfaces() {
  const [land, paved, turf] = await Promise.all([readImage('land'), readImage('concrete'), readImage('grass')]);
  const pictures = { land, paved, turf };
  const noise = surfaceFields(tileSize);
  return Object.fromEntries(Object.entries(layers).map(([name, spec]) => [
    name, { image: tile(pictures[spec.source], noise, spec), meters: spec.meters },
  ]));
}

export function worldPattern(ctx, { image, meters }, camera, { x = 0, z = 0, y = 0 } = {}) {
  const origin = camera.project(x, z, y);
  const east = camera.project(x + meters, z, y);
  const south = camera.project(x, z + meters, y);
  const matrix = new DOMMatrix([
    (east[0] - origin[0]) / tileSize, (east[1] - origin[1]) / tileSize,
    (south[0] - origin[0]) / tileSize, (south[1] - origin[1]) / tileSize,
    origin[0], origin[1],
  ]);
  const pattern = ctx.createPattern(image, 'repeat');
  pattern.setTransform(matrix);
  return pattern;
}

export function fillSurface(ctx, pattern, strength, shape) {
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.fillStyle = pattern;
  if (shape) ctx.fill(shape);
  else ctx.fill('evenodd');
  ctx.restore();
}

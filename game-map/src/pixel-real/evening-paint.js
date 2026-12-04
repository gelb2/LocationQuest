import { pixelFace as litFace } from '../lighting.js';

/** Wall and roof paint. After sunset it loses light and turns blue, so windows and lamps stand out. */
export function pixelFace(color, direct, dusk) {
  const face = litFace(color, direct, dusk);
  if (!dusk) return face;
  const hex = Number.parseInt(face.slice(1), 16);
  return '#' + [[16, .56, 8], [8, .58, 14], [0, .66, 30]].map(([bits, scale, lift]) =>
    Math.min(255, Math.round((hex >> bits & 255) * scale + lift)).toString(16).padStart(2, '0')).join('');
}

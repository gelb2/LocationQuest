import { hashId } from './spatial.js';

export const bankBands = [
  { width: 13, value: .17 },
  { width: 8, value: .34 },
  { width: 4.4, value: .60 },
  { width: 2.1, value: .88 },
];

function field(size, cols, rows, seed) {
  const samples = Array.from({ length: cols * rows }, (_, i) => (hashId(seed + ':' + i) % 997) / 997);
  const at = (x, y) => samples[x % cols + (y % rows) * cols];
  const ease = t => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  return (x, y) => {
    const u = x / size * cols;
    const v = y / size * rows;
    const col = Math.floor(u), row = Math.floor(v);
    const h = ease(u - col), k = ease(v - row);
    return mix(mix(at(col, row), at(col + 1, row), h), mix(at(col, row + 1), at(col + 1, row + 1), h), k);
  };
}

const clamp = value => Math.max(0, Math.min(1, value));

export function surfaceFields(size = 128) {
  const broad = field(size, 7, 7, 'patch');
  const grit = field(size, 42, 42, 'grit');
  const leaf = field(size, 21, 18, 'leaf');
  const current = field(size, 8, 30, 'flow');
  const chop = field(size, 21, 69, 'chop');
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grain = grit(x, y);
      const contour = broad(x, y);
      pixels[i] = Math.round(255 * (.52 * contour + .48 * grain));
      pixels[i + 1] = Math.round(255 * clamp((grain - .47) * 1.71 + (1 - contour) * .24));
      pixels[i + 2] = Math.round(255 * (.59 * leaf(x, y) + .41 * grain));
      pixels[i + 3] = Math.round(255 * (.67 * current(x, y) + .33 * chop(x, y)));
    }
  }
  return pixels;
}

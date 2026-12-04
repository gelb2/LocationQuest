const size = 256, white = new Uint8Array(size * size);
let state = 720319;
for (let index = 0; index < white.length; index++) {
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  white[index] = state >>> 8 & 255;
}

/** A fixed random value for every pixel, 0 to 255. */
export const dot = (x, y) => white[(y & 255) << 8 | x & 255];

/** Soft patches about `reach` pixels wide that repeat every 256 pixels, -1 to 1. */
function patches(reach, salt) {
  const tile = new Float32Array(size * size), cells = size / reach, at = (c, r) => dot(c % cells + salt, r % cells + salt * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = Math.floor(x / reach), r = Math.floor(y / reach), u = x / reach - c, v = y / reach - r, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    tile[y * size + x] = ((at(c, r) * (1 - a) + at(c + 1, r) * a) * (1 - b) + (at(c, r + 1) * (1 - a) + at(c + 1, r + 1) * a) * b) / 127.5 - 1;
  }
  return (x, y) => tile[(y & 255) << 8 | x & 255];
}

export const speck = patches(4, 5), stain = patches(8, 41), drift = patches(32, 97);

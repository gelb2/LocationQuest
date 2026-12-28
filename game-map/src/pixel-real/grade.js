/** Metres a cell of the finer grid is wide, and the metres between its samples. */
const cell = 48, step = 2, side = cell / step + 1;

/** The ground with the slopes in front of bridges and tunnels, as 3D cuts them (world-real/tile-grounds.js).
 * `lift(x, z)` is how far the ground moves up or down, measured from the middle of the tile, and `boxes` are the places where it moves.
 * Only those places are sampled, each when a picture first reads it. `shift` is where the middle of the tile lies. */
export function gradedGround(ground, { lift, boxes }, [dx, dz]) {
  if (!boxes.length) return ground;
  const cells = new Map();
  function sampled(col, row) {
    const west = col * cell, north = row * cell;
    if (!boxes.some(box => box[0] < west + cell && box[2] > west && box[1] < north + cell && box[3] > north)) return null;
    return Float32Array.from({ length: side * side }, (_, at) => lift(west + at % side * step, north + Math.floor(at / side) * step));
  }
  return (x, z) => {
    const px = x - dx, pz = z - dz, col = Math.floor(px / cell), row = Math.floor(pz / cell), key = col * 4096 + row;
    let found = cells.get(key);
    if (found === undefined) cells.set(key, found = sampled(col, row));
    if (!found) return ground(x, z);
    const u = (px - col * cell) / step, v = (pz - row * cell) / step, i = Math.min(side - 2, u | 0), j = Math.min(side - 2, v | 0), a = u - i, b = v - j, at = j * side + i;
    return ground(x, z) + (found[at] * (1 - a) + found[at + 1] * a) * (1 - b) + (found[at + side] * (1 - a) + found[at + side + 1] * a) * b;
  };
}

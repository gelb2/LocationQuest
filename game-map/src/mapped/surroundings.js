import { groundSampler } from './spatial.js';

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const lerp = (a, b, part) => a + (b - a) * part;
const smoothstep = (value, low, high) => {
  const part = clamp((value - low) / (high - low), 0, 1);
  return part * part * (3 - 2 * part);
};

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
    const distant = lerp(heights[0](x, z), heights[1](x, z), smoothstep(outside(x, z, -near.origin[0]), -400, 0));
    return lerp(edge(clamp(x, west, east), clamp(z, north, south)), distant, smoothstep(gap, 0, 170));
  };
}

/** Ground outline of a distant block: centre, length, width and direction, optionally moved. */
export const blockOutline = ([x, z, length, width, turn], dx = 0, dz = 0) => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => [x + dx + (u * length * c - v * width * s) / 2, z + dz + (u * length * s + v * width * c) / 2]);
};

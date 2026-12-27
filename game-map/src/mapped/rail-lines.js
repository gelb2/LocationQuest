// 정본: [선로](../../../design/GRAPHICS-RENDERING-CANON.md#선로)
import { drain } from '../world-real/steps.js';
// The national map records a railway above ground as one line for each rail (N3L_A0171119). Stretches under the ground, a building or a deck are left out of it,
// so every line here is drawn. A monorail or a ride (RRD005, RRD006) has no pair of rails and no ballast.
const cell = 4;
export const isRail = row => row.role === 'rail_line' && !/RRD00[56]/.test(row.attrs?.DIVI ?? '');

/** 선로 하나의 가운데 선([x, z, …] cm)을 두 레일의 기록으로 바꾼다. */
export function railsOf(track, id) {
  const line = Array.from({ length: track.length / 2 }, (_, i) => [track[i * 2] / 100, track[i * 2 + 1] / 100]);
  return [-.7175, .7175].map(off => ({
    id: `track/${id}/${off}`, role: 'rail_line', attrs: { DIVI: 'RRD004' }, path: line.map(([x, z], i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [x - (b[1] - a[1]) / long * off, z + (b[0] - a[0]) / long * off];
    }),
  }));
}

/** The rails of a tile cut into pieces of at most 3 m: [ax, az, bx, bz, electric]. A piece that lies on one already taken (the same rail in two editions of the map) is left out. */
export function* railPieceSteps(records = []) {
  const pieces = [], cells = new Map(), key = (x, z) => Math.floor(x / cell) * 8192 + Math.floor(z / cell);
  const near = (x, z) => {
    const found = [];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const here = cells.get(key(x + dx * cell, z + dz * cell));
      if (here) for (let i = 0; i < here.length; i++) found.push(here[i]);
    }
    return found;
  };
  let repeated = 0, done = 0;
  for (const [id, row] of records.filter(isRail).entries()) {
    const electric = /RRD004/.test(row.attrs?.DIVI ?? ''), own = [];
    for (let index = 1; index < row.path.length; index++) {
      const [a, b] = [row.path[index - 1], row.path[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.ceil(length / 3);
      if (length < .05) continue;
      for (let part = 0; part < count; part++) {
        if (++done % 500 === 0) yield;
        const at = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [p, q] = [at(part / count), at((part + 1) / count)], [x, z] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const dir = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
        if (near(x, z).some(other => Math.abs(dir[0] * other.dir[1] - dir[1] * other.dir[0]) < .03 && Math.abs((x - other.x) * other.dir[1] - (z - other.z) * other.dir[0]) < .25 && Math.abs((x - other.x) * other.dir[0] + (z - other.z) * other.dir[1]) < other.length / 2 + .1)) { repeated++; continue; }
        own.push({ id, a: p, b: q, x, z, dir, length: length / count, electric });
      }
    }
    for (const piece of own) { pieces.push(piece); const at = key(piece.x, piece.z); if (cells.has(at)) cells.get(at).push(piece); else cells.set(at, [piece]); }
  }
  /** 고른 토막을 그림에서 뺀다. */
  const drop = gone => { for (const [at, list] of cells) cells.set(at, list.filter(piece => !gone.has(piece))); pieces.splice(0, pieces.length, ...pieces.filter(piece => !gone.has(piece))); };
  return { pieces, near, repeated, drop };
}
export const railPieces = records => drain(railPieceSteps(records));

/** How far a point is from the nearest rail, up to 4 m, and the way that rail runs. */
export function railAt({ near }, x, z) {
  let away = cell, dir;
  for (const piece of near(x, z)) {
    const along = Math.max(-piece.length / 2, Math.min(piece.length / 2, (x - piece.x) * piece.dir[0] + (z - piece.z) * piece.dir[1])), d = Math.hypot(x - piece.x - piece.dir[0] * along, z - piece.z - piece.dir[1] * along);
    if (d < away) [away, dir] = [d, piece.dir];
  }
  return { away, dir };
}

/** The sleepers: one every 60 cm between two rails that run 1.2 to 1.85 m apart. `gauge` is the distance the record gives. A tile of 18,000 pieces takes over 100 ms, so it stops every 60 pieces. */
export function* sleeperSteps(rails, pitch = .6) {
  const out = [], taken = new Map(), key = (x, z) => Math.floor(x) * 8192 + Math.floor(z), free = (x, z) => ![-1, 0, 1].some(dx => [-1, 0, 1].some(dz => taken.get(key(x + dx, z + dz))?.some(([px, pz]) => Math.hypot(px - x, pz - z) < pitch * .8)));
  let left = 0, last, done = 0;
  for (const piece of rails.pieces) {
    if (++done % 60 === 0) yield;
    const { a, dir, length } = piece;
    if (last !== piece.id) [left, last] = [0, piece.id];
    let at = left;
    for (; at < length; at += pitch) {
      const x = a[0] + dir[0] * at, z = a[1] + dir[1] * at;
      let mate;
      for (const other of rails.near(x, z)) {
        if (other.id === piece.id || Math.abs(dir[0] * other.dir[0] + dir[1] * other.dir[1]) < .985) continue;
        const along = (x - other.x) * other.dir[0] + (z - other.z) * other.dir[1], side = (other.x + other.dir[0] * along - x) * -dir[1] + (other.z + other.dir[1] * along - z) * dir[0], gap = Math.abs(side);
        if (Math.abs(along) <= other.length / 2 + .35 && gap > 1.2 && gap < 1.85 && (!mate || Math.abs(gap - 1.5) < Math.abs(Math.abs(mate) - 1.5))) mate = side;
      }
      if (mate === undefined) continue;
      const cx = x - dir[1] * mate / 2, cz = z + dir[0] * mate / 2;
      if (!free(cx, cz)) continue;
      const spot = key(cx, cz);
      if (taken.has(spot)) taken.get(spot).push([cx, cz]); else taken.set(spot, [[cx, cz]]);
      out.push({ x: cx, z: cz, dir, gauge: Math.abs(mate), electric: piece.electric, id: piece.id, under: piece.under });
    }
    left = at - length;
  }
  return out;
}
export const sleepers = (rails, pitch) => drain(sleeperSteps(rails, pitch));

/** Whether the ballast covers a point: no tree and no tuft of grass stands there. */
export const onBallast = (rails, reach = 3.2) => (x, z) => railAt(rails, x, z).away < reach;

// 정본: [계단·사면·터널 입구](../../../design/GRAPHICS-RENDERING-CANON.md#계단사면터널-입구공사장)
// The records of a tile that stand on the ground and had no drawing: stairs, cut and filled slopes, the steep slopes of the safety register,
// covered roads and tunnel mouths. Where each one lies and how wide it is comes from the record; its height from the tile's ground.
import * as THREE from 'three';
import { coversRoad, recordsOf } from '../mapped/street-records-of.js';
import { areaIndex } from '../mapped/area-index.js';
import { recordedWorks } from '../mapped/record-cover.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { along, besideCut, closed, evenly, mouthDeep, mouthFloor, tunnelMouths, tubeSides } from '../mapped/tunnel-mouths.js';
import { PaintedBatch, addBatch } from './geometry.js';
import { Parts, partsMaterial } from './parts.js';
import { plainLand } from './plain-land.js';
import { halfSteps } from './small-attributes.js';
import { drain } from './steps.js';
import { clearGlass, panes } from './scenery.js';

const riser = .15, leastTread = .28;

export const areaOf = ring => Math.abs(ring.slice(1).reduce((sum, [x, z], index) => sum + ring[index][0] * z - x * ring[index][1], 0)) / 2;

/** The smallest rectangle around a ring: its middle, the two directions of its sides and how far it reaches along each. */
export function boxAround(ring) {
  let best;
  for (let index = 1; index < ring.length; index++) {
    const [ax, az] = ring[index - 1], [bx, bz] = ring[index], length = Math.hypot(bx - ax, bz - az);
    if (length < .05) continue;
    const u = [(bx - ax) / length, (bz - az) / length], v = [-u[1], u[0]];
    const [a, b] = [u, v].map(axis => ring.map(([x, z]) => x * axis[0] + z * axis[1])), low = [Math.min(...a), Math.min(...b)], high = [Math.max(...a), Math.max(...b)];
    const size = [high[0] - low[0], high[1] - low[1]];
    if (best && size[0] * size[1] >= best.size[0] * best.size[1]) continue;
    const mid = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2];
    best = { axes: [u, v], size, middle: [u[0] * mid[0] + v[0] * mid[1], u[1] * mid[0] + v[1] * mid[1]] };
  }
  return best;
}

/** The part of a ring between two distances along an axis. */
function band(ring, [ux, uz], from, to) {
  for (const [limit, side] of [[from, 1], [to, -1]]) {
    const out = [];
    ring.forEach((point, index) => {
      const before = ring[(index + ring.length - 1) % ring.length], p = (before[0] * ux + before[1] * uz - limit) * side, q = (point[0] * ux + point[1] * uz - limit) * side;
      if (p < 0 !== q < 0) out.push([0, 1].map(axis => before[axis] + (point[axis] - before[axis]) * p / (p - q)));
      if (q >= 0) out.push(point);
    });
    ring = out;
  }
  return ring;
}

/**
 * The steps of one recorded stair: which way it climbs and where each step begins. Its outline comes from the record. The number of steps comes from how far
 * the ground rises under it. The 12 m height grid rounds short stairs off: one beside a building climbs to its wall in as many steps as its length holds, five at most,
 * and one on open level ground has a step for every 1.2 m, two to four.
 */
export function stairPlan(record, ground, built) {
  const ring = closed(record.ring), box = boxAround(ring);
  if (!box) return undefined;
  const [mx, mz] = box.middle, ends = box.axes.map((axis, index) => [-1, 1].map(side => {
    const reach = box.size[index] / 2 * side, across = box.axes[1 - index], wide = box.size[1 - index] * .3;
    return [-1, 0, 1].reduce((sum, at) => sum + ground(mx + axis[0] * reach + across[0] * wide * at, mz + axis[1] * reach + across[1] * wide * at), 0) / 3;
  }));
  const climbs = ends.map(([a, b]) => b - a);
  let beside, way = Math.abs(climbs[0]) >= Math.abs(climbs[1]) ? 0 : 1, side = Math.sign(climbs[way]) || 1;
  if (Math.abs(climbs[way]) < riser * 2) {
    beside = box.axes.flatMap((axis, index) => [-1, 1].map(to => ({ index, to, at: box.size[index] / 2 + 1.2, axis }))).find(({ axis, to, at }) => built(mx + axis[0] * at * to, mz + axis[1] * at * to));
    if (beside) [way, side] = [beside.index, beside.to];
    else way = box.size[0] >= box.size[1] ? 0 : 1;
  }
  const axis = box.axes[way].map(value => value * side), across = box.axes[1 - way], length = box.size[way], wide = box.size[1 - way];
  const start = mx * axis[0] + mz * axis[1] - length / 2;
  // The ground under the stair on the way up, never falling back. No step may lie under it.
  const samples = Math.max(2, Math.ceil(length / .25)), rising = [];
  for (let index = 0; index <= samples; index++) {
    const t = (index / samples - .5) * length;
    const under = [-.45, -.3, -.15, 0, .15, .3, .45].map(at => [mx + axis[0] * t + across[0] * wide * at, mz + axis[1] * t + across[1] * wide * at]).filter(point => containsPoint({ ring, holes: [] }, point)).map(([x, z]) => ground(x, z));
    // On ground that also falls across the stair the steps lie level with its high side, so no grass cuts into their ends.
    const level = under.length ? Math.max(...under) + .05 : rising[index - 1] ?? ground(mx + axis[0] * t, mz + axis[1] * t);
    rising.push(Math.max(level, rising[index - 1] ?? -Infinity));
  }
  const foot = rising[0], climb = rising.at(-1) - foot, most = Math.max(1, Math.floor(length / leastTread));
  const fewest = Math.min(most, beside ? 5 : Math.max(2, Math.min(4, Math.round(length / 1.2)))), count = Math.max(fewest, Math.min(Math.round(climb / riser), most));
  const high = Math.max(climb, count * (beside ? riser : .12)) / count, starts = [0], level = !beside && climb < high * count - .01;
  for (let index = 1; index < count; index++) {
    const crossing = rising.findIndex(at => at > foot + high * index + .01), wanted = level && crossing < 0 ? length * index / count : crossing < 0 ? Infinity : (crossing - 1) / samples * length;
    // Where the ground climbs steeper than the whole stair the treads draw in to 20 cm, so the steps keep to it and do not stand out over it.
    starts.push(Math.max(starts[index - 1] + .2, Math.min(wanted, length - (count - index) * (crossing < 0 ? leastTread * 1.2 : .2))));
  }
  return { ring, axis, start, length, foot, high, count, starts: starts.map(at => Math.min(at, length)) };
}

const grey = value => new THREE.Color(value, value * .975, value * .93), treads = [.88, 1, .8, .95, .84].map(grey), risers = grey(.34), flanks = grey(.6), corner = grey(.26);
function drawStair(batch, plan, ground) {
  const { axis, start, length, foot, high, count, starts } = plan, open = plan.ring.slice(0, -1);
  const reach = ([x, z]) => x * axis[0] + z * axis[1] - start;
  let drawn = 0;
  for (let index = 0; index < count; index++) {
    const from = index ? starts[index] : -1, to = index + 1 < count ? starts[index + 1] : length + 1, top = foot + high * (index + 1);
    const ring = band(open, axis, start + from, start + to).filter((point, at, all) => Math.hypot(point[0] - all.at(at - 1)[0], point[1] - all.at(at - 1)[1]) > .004);
    if (ring.length < 3 || areaOf(closed(ring)) < .004) continue;
    drawn++;
    const points = ring.map(([x, z]) => new THREE.Vector2(x, z)), upright = THREE.ShapeUtils.area(points) > 0;
    const lay = (outline, y, into) => {
      const flat = outline.map(([x, z]) => new THREE.Vector2(x, z)), turned = THREE.ShapeUtils.area(flat) > 0;
      for (const face of THREE.ShapeUtils.triangulateShape(flat, [])) into.triangle(...(turned ? face.toReversed() : face).map(at => [outline[at][0], y, outline[at][1]]));
    };
    // Every tread its own shade of worn stone, and the grime and the shade that lie against the next riser.
    lay(ring, top, batch.in(treads[(index * 7 + (index >> 2)) % treads.length]));
    // The rough strip near the edge of a tread, which tells the steps apart from above, where their fronts are out of sight.
    const edge = band(open, axis, start + (index ? from : 0) + .03, start + (index ? from : 0) + .1);
    if (edge.length > 2 && areaOf(closed(edge)) > .002) lay(edge, top + .004, batch.in(corner));
    if (index + 1 < count) {
      const shade = band(open, axis, start + to - Math.min(.14, (to - Math.max(from, 0)) * .36), start + to);
      if (shade.length > 2 && areaOf(closed(shade)) > .002) lay(shade, top + .004, batch.in(corner));
    }
    ring.forEach((a, at) => {
      const b = ring[(at + 1) % ring.length], [p, q] = [reach(a), reach(b)];
      // The next step stands against the far side.
      if (index + 1 < count && Math.abs(p - to) < .002 && Math.abs(q - to) < .002) return;
      const low = index && Math.abs(p - from) < .002 && Math.abs(q - from) < .002 ? top - high : Math.min(ground(...a), ground(...b), top) - .2;
      const span = Math.hypot(b[0] - a[0], b[1] - a[1]) / 5, tall = (top - low) / 5;
      const [near, far] = upright ? [b, a] : [a, b];
      const face = batch.in(low > top - high - .001 ? risers : flanks);
      face.triangle([near[0], low, near[1]], [near[0], top, near[1]], [far[0], top, far[1]], [[0, 0], [0, tall], [span, tall]]);
      face.triangle([near[0], low, near[1]], [far[0], top, far[1]], [far[0], low, far[1]], [[0, 0], [span, tall], [span, 0]]);
    });
  }
  return drawn;
}

/**
 * A stair or a stand that bends: the lines its steps begin at, from the lowest, and the level of each step. A stair (SRD001) has its steps across the way it runs;
 * a stand (SRD002), where people sit, has them along it, one behind the other. Returns nothing for an outline that a rectangle describes.
 */
export function bentPlan(record, ground) {
  const ring = closed(record.ring), box = boxAround(ring), area = areaOf(ring), stand = record.attrs?.STRU === 'SRD002';
  if (!box || ring.length < 7 || area > box.size[0] * box.size[1] * .72) return undefined;
  const sides = tubeSides(ring);
  if (!sides) return undefined;
  const length = (along(sides.left) + along(sides.right)) / 2, wide = area / length;
  if (length < wide * 2.5) return undefined;
  const parts = Math.max(2, Math.ceil(length / .25)), [left, right] = [evenly(sides.left, parts), evenly(sides.right, parts)], between = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const mean = list => list.reduce((sum, value) => sum + value, 0) / list.length;
  if (stand) {
    const [a, b] = [left, right].map(line => mean(line.map(point => ground(...point)))), [low, high] = a <= b ? [left, right] : [right, left], count = Math.max(2, Math.min(30, Math.floor(wide / .85)));
    // Rows 85 cm deep, as on the aerial photographs of the two school grounds of Cheongnyangni. Each stands on the ground under it and over the one before;
    // where the height grid shows no rise the whole stand is at most 2.4 m high.
    const step = Math.max(Math.abs(b - a) / count, Math.min(.2, 2.4 / count)), thin = line => line.filter((_, index) => index % 8 === 0 || index === parts);
    const lines = Array.from({ length: count + 1 }, (_, row) => thin(low.map((point, index) => between(point, high[index], row / count))));
    return { stand, lines, levels: Array.from({ length: count }, (_, row) => lines[row].map((point, index) => Math.max(ground(...point), ground(...lines[row + 1][index]), ground(...lines[0][index]) + step * row) + step * .5)) };
  }
  const middle = left.map((point, index) => Math.max(...[0, .5, 1].map(t => ground(...between(point, right[index], t)))) + .05);
  if (mean(middle.slice(0, 5)) > mean(middle.slice(-5))) { left.reverse(); right.reverse(); middle.reverse(); }
  middle.forEach((level, index) => { if (index) middle[index] = Math.max(level, middle[index - 1]); });
  const climb = middle.at(-1) - middle[0], count = Math.max(2, Math.min(Math.round(climb / riser), Math.floor(length / leastTread))), high = Math.max(climb, count * .12) / count, starts = [0];
  for (let step = 1; step < count; step++) {
    const crossing = middle.findIndex(level => level > middle[0] + high * step + .01);
    starts.push(Math.min(parts - (count - step), Math.max(starts[step - 1] + 1, crossing < 0 ? Math.round(parts * step / count) : crossing - 1)));
  }
  return { lines: [...starts, parts].map(index => [left[index], right[index]]), levels: starts.map((_, step) => [0, 0].map(() => middle[0] + high * (step + 1))) };
}

/** Steps between one line and the next, each with its riser, its two ends and the shade against the riser behind it. */
function* bentSteps(batch, { lines, levels, stand }, ground) {
  const quad = (tone, a, b, c, d) => { const part = batch.in(tone), far = ([x, , z], [u, , w]) => Math.hypot(u - x, w - z) / 5, run = Math.max(far(a, b), far(d, c)), tall = Math.max(Math.abs(d[1] - a[1]), Math.abs(c[1] - b[1]), far(a, d) * 5) / 5; part.triangle(a, b, c, [[0, 0], [run, 0], [run, tall]]); part.triangle(a, c, d, [[0, 0], [run, tall], [0, tall]]); };
  const flip = (p, q, r) => (q[1] - p[1]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[1] - p[1]) > 0, upward = flip(lines[0][0], lines[0][1], lines[1][0]);
  const lay = (tone, p, q, r, s, yp, yq, yr, ys) => { const [a, b, c, d] = [[p[0], yp, p[1]], [q[0], yq, q[1]], [r[0], yr, r[1]], [s[0], ys, s[1]]]; if (upward) quad(tone, a, b, c, d); else quad(tone, b, a, d, c); };
  const layStep = (level, step) => {
    const [front, back] = [lines[step], lines[step + 1]];
    for (let at = 1; at < front.length; at++) {
      const [p, q, r, s] = [front[at - 1], front[at], back[at], back[at - 1]], [y, w] = [level[at - 1], level[at]], below = step ? levels[step - 1] : undefined;
      lay(treads[(step * 7 + (step >> 2)) % treads.length], p, q, r, s, y, w, w, y);
      const foot = (point, index) => below ? below[index] : Math.min(ground(...point), level[index]) - .2, up = (a, b, ya, yb, la, lb, tone) => lay(tone, a, b, b, a, la, lb, yb, ya);
      up(p, q, y, w, foot(p, at - 1), foot(q, at), risers);
      if (step === levels.length - 1) up(r, s, w, y, Math.min(ground(...r), w) - .2, Math.min(ground(...s), y) - .2, flanks);
      else {
        const t = Math.max(.6, 1 - .14 / Math.max(.1, Math.hypot(s[0] - p[0], s[1] - p[1]))), near = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        lay(corner, near(p, s), near(q, r), r, s, y + .004, w + .004, w + .004, y + .004);
      }
      if (!stand) {
        const on = (a, b, far) => { const t = Math.min(.4, far / Math.max(.1, Math.hypot(b[0] - a[0], b[1] - a[1]))); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
        lay(corner, on(p, s, .03), on(q, r, .03), on(q, r, .1), on(p, s, .1), y + .004, w + .004, w + .004, y + .004);
      }
    }
    for (const at of [0, front.length - 1]) {
      const [a, b] = at ? [front[at], back[at]] : [back[0], front[0]], y = level[at];
      lay(flanks, a, b, b, a, Math.min(ground(...a), y) - .2, Math.min(ground(...b), y) - .2, y, y);
    }
  };
  for (const [step, level] of levels.entries()) { layStep(level, step); if (step % 8 === 7) yield; }
  return levels.length;
}

/** The map records a slope as two lines, its crest and its foot, that meet at both ends or run out of the tile together. A line that is left alone is drawn as one. */
export const slopePairs = (...args) => drain(slopePairSteps(...args));

function* slopePairSteps(rows, ground, half = 480) {
  const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), left = new Set(rows), pairs = [];
  // At the edge of the tile the two lines are cut apart, as far as the slope is wide.
  const cut = ([x, z]) => Math.max(Math.abs(x), Math.abs(z)) > half - 1, gap = (p, q) => cut(p) && cut(q) ? Math.max(0, apart(p, q) - 40) : apart(p, q);
  for (const row of rows) {
    if (!left.delete(row)) continue;
    let mate, least = 3, turned;
    for (const other of left) for (const [path, back] of [[other.path, false], [other.path.toReversed(), true]]) {
      const away = Math.max(gap(row.path[0], path[0]), gap(row.path.at(-1), path.at(-1)));
      if (away < least) [mate, least, turned] = [other, away, back];
    }
    if (mate) left.delete(mate);
    const lines = mate ? [row.path, turned ? mate.path.toReversed() : mate.path] : [row.path];
    const level = line => line.reduce((sum, [x, z]) => sum + ground(x, z), 0) / line.length;
    if (mate && level(lines[0]) > level(lines[1])) lines.reverse();
    const steep = lines.flat().reduce((sum, [x, z]) => sum + Math.hypot(ground(x + 3, z) - ground(x - 3, z), ground(x, z + 3) - ground(x, z - 3)) / 6, 0) / lines.flat().length;
    pairs.push({ rows: mate ? [row, mate] : [row], foot: lines[0], crest: lines[1], steep });
    if (pairs.length % 12 === 0) yield;
  }
  return pairs;
}

// Ground steeper than this (its rise over its run on the tile's 12 m grid, which rounds banks off) is held by a lattice of concrete beams.
const latticeFrom = Math.tan(10 * Math.PI / 180);

function beam(batch, ground, a, b, wide, high) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  if (length < .05) return;
  const ox = -dz / length * wide / 2, oz = dx / length * wide / 2;
  const from = ground(...a), to = ground(...b), at = ([x, z], y, side, lift) => [x + ox * side, y + lift, z + oz * side];
  const [a0, a1, b1, b0] = [at(a, from, -1, high), at(a, from, 1, high), at(b, to, 1, high), at(b, to, -1, high)], [p0, p1, q1, q0] = [at(a, from, -1, -.3), at(a, from, 1, -.3), at(b, to, 1, -.3), at(b, to, -1, -.3)];
  const run = length / 5, tall = (high + .3) / 5, face = (p, q, r, s) => { batch.triangle(p, q, r, [[0, 0], [run, 0], [run, tall]]); batch.triangle(p, r, s, [[0, 0], [run, tall], [0, tall]]); };
  face(a0, a1, b1, b0);
  face(p0, a0, b0, q0);
  face(a1, p1, q1, b1);
}

/** Beams up and along a slope between its foot and its crest, which meet where they cross. */
function* latticeSteps(batch, ground, foot, crest, skip) {
  const count = Math.max(1, Math.round(Math.max(along(foot), along(crest)) / 2.4)), [low, high] = [evenly(foot, count), evenly(crest, count)];
  const width = low.reduce((sum, p, index) => sum + Math.hypot(p[0] - high[index][0], p[1] - high[index][1]), 0) / low.length, rows = Math.max(1, Math.round(width / 2.2));
  const at = (column, row) => [0, 1].map(axis => low[column][axis] + (high[column][axis] - low[column][axis]) * row / rows);
  let laid = 0;
  for (let column = 0; column <= count; column++) for (let row = 0; row <= rows; row++) {
    if (++laid % 40 === 0) yield;
    const here = at(column, row);
    if (skip(here)) continue;
    if (column < count && !skip(at(column + 1, row))) beam(batch, ground, here, at(column + 1, row), row === rows ? .45 : .32, row === rows ? .22 : .16);
    if (row < rows) beam(batch, ground, here, at(column, row + 1), .32, .16);
  }
}

/** The kerb along a line of a gentle bank, and the gutter at its foot. */
function* edgingSteps(batch, ground, path, skip, gutter) {
  const line = evenly(path, Math.max(1, Math.round(along(path) / 2)));
  for (let index = 1; index < line.length; index++) {
    if (index % 40 === 0) yield;
    const [a, b] = [line[index - 1], line[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, across = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    if (skip(a) || skip(b)) continue;
    for (const side of gutter ? [-.24, .24] : [0]) beam(batch, ground, ...[a, b].map(p => [p[0] + across[0] * side, p[1] + across[1] * side]), gutter ? .12 : .2, gutter ? .1 : .14);
  }
}

const distanceTo = ([x, z], path) => {
  let least = Infinity;
  for (let index = 1; index < path.length; index++) {
    const [ax, az] = path[index - 1], dx = path[index][0] - ax, dz = path[index][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    least = Math.min(least, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return least;
};

/**
 * Where a slope of the safety register stands. The register gives its lot alone, so its point is that of the lot's buildings: the slope or the retaining wall the map records
 * within 60 m is the one it means. Where there is none, it is the steepest open ground within 60 m.
 */
export function steepPlans(rows, pairs, fences, ground, open) {
  const walls = fences.filter(row => row.role === 'retaining_wall'), found = [];
  return rows.map(row => {
    const reach = 60, near = (list, path) => list.map(item => [item, distanceTo(row.point, path(item))]).filter(([, away]) => away < reach).sort((a, b) => a[1] - b[1])[0];
    const slope = near(pairs.filter(pair => pair.crest), pair => pair.foot), wall = near(walls, item => item.path);
    if (slope && (!wall || slope[1] <= wall[1])) return { row, slope: slope[0] };
    if (wall) return { row, wall: wall[0] };
    let best;
    for (let dx = -reach; dx <= reach; dx += 6) for (let dz = -reach; dz <= reach; dz += 6) {
      const x = row.point[0] + dx, z = row.point[1] + dz;
      if (Math.hypot(dx, dz) > reach || found.some(([px, pz]) => Math.hypot(x - px, z - pz) < 22)) continue;
      const gx = (ground(x + 4, z) - ground(x - 4, z)) / 8, gz = (ground(x, z + 4) - ground(x, z - 4)) / 8, steep = Math.hypot(gx, gz);
      if (best && steep <= best.steep || ![[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([a, b]) => open(x + a, z + b))) continue;
      best = { x, z, steep, up: steep > .001 ? [gx / steep, gz / steep] : [1, 0] };
    }
    if (!best) return { row };
    found.push([best.x, best.z]);
    const line = side => [-12, -6, 0, 6, 12].map(at => [best.x - best.up[1] * at + best.up[0] * side, best.z + best.up[0] * at + best.up[1] * side]);
    return { row, patch: { foot: line(-4), crest: line(4) } };
  });
}

// From the foot of one wall over the crown to the foot of the other: how far across and how high, of the width and the height.
const archShape = Array.from({ length: 13 }, (_, index) => {
  if (index === 0) return [0, 0];
  if (index === 12) return [1, 0];
  const turn = Math.PI * (index - 1) / 10;
  return [.5 - Math.cos(turn) * .5, .62 + Math.sin(turn) * .38];
});
const archAt = (a, b, floor, high) => archShape.map(([across, up]) => [a[0] + (b[0] - a[0]) * across, floor + high * up, a[1] + (b[1] - a[1]) * across]);

/** A road covered against its noise: steel arches every 4 m, clear panels between them over a low concrete wall. */
function coveredRoad(parts, glass, crownGlass, solid, { left, right }, height, travel) {
  const count = Math.max(1, Math.round(Math.max(along(left), along(right)) / 4)), [a, b] = [evenly(left, count), evenly(right, count)];
  const ribs = a.map((p, index) => archAt(p, b[index], Math.min(travel(...p), travel(...b[index])), height));
  ribs.forEach((rib, index) => {
    for (let at = 1; at < rib.length; at++) parts.bar(rib[at - 1], rib[at], index % 3 ? .07 : .12, '#8f9a9c', { sides: 4, rough: .5, metal: .55 });
    if (!index) return;
    const before = ribs[index - 1];
    for (const at of [1, 3, 6, 9, 11]) parts.bar(before[at], rib[at], .05, '#8f9a9c', { sides: 4, rough: .5, metal: .55 });
    for (let at = 1; at < rib.length; at++) {
      // The strip along the crown is open to the light; below it the panels are tinted and let little through.
      const into = at === 6 || at === 7 ? crownGlass : glass;
      const [p, q, r, s] = [before[at - 1], rib[at - 1], rib[at], before[at]], foot = at === 1 || at === rib.length - 1;
      const raise = foot ? 1.1 / Math.abs(r[1] - q[1]) : 0, mix = (u, v, t) => u.map((value, axis) => value + (v[axis] - value) * t);
      // The low wall stands at the foot on both sides. Above it the panels begin.
      if (foot) {
        const down = at === 1, [lowP, lowQ, highP, highQ] = down ? [p, q, mix(p, s, raise), mix(q, r, raise)] : [s, r, mix(s, p, raise), mix(r, q, raise)];
        solid.triangle(lowP, lowQ, highQ); solid.triangle(lowP, highQ, highP);
        into.push(...(down ? [highP, highQ, r, highP, r, s] : [p, q, highQ, p, highQ, highP]).flat());
      } else into.push(...p, ...q, ...r, ...p, ...r, ...s);
    }
  });
  return ribs.length;
}

const mouthHeight = 6.4, mouthTop = 1.3, mouthBack = 34;

/** Where the slope beside a mouth bends, from its brow (0) to its foot (1). */
const bend = [.2, .4, .6, .8, 1];

/** The mouth of a tunnel through a hill: its face, the arch into the dark, and the earth laid over the first metres until the hill takes it in. */
function* tunnelMouthSteps(solid, earth, parts, { left, right, deep, share, road }, travel, ground, beside, taken) {
  const floor = road ?? mouthFloor(travel, left[0], right[0]), reach = Math.min(mouthDeep + mouthBack, along(left) * .95 * share);
  const upTo = (path, far) => { const long = along(path); return evenly(path, Math.max(2, Math.ceil(long / 2))).filter((_, index, all) => index * long / (all.length - 1) <= far); };
  const [a, b] = [left[0], right[0]], wide = Math.hypot(b[0] - a[0], b[1] - a[1]), arch = archAt(a, b, floor, mouthHeight);
  // Where a second tube lies beside this one the earth runs on over it, with no slope between.
  const joined = [[left, right], [right, left]].map(([near, far]) => { const p = evenly(near, 8)[1], q = evenly(far, 8)[1], w = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return beside([p[0] + (p[0] - q[0]) / w * 2.5, p[1] + (p[1] - q[1]) / w * 2.5]); });
  const out = (side, far) => { const [from, to] = side < 0 ? [b, a] : [a, b]; return [to[0] + (to[0] - from[0]) / wide * far, to[1] + (to[1] - from[1]) / wide * far]; };
  // The hill beside the mouth is held by the face: where the ground stands over the road the face runs on over the cutting behind it.
  const wing = side => joined[side < 0 ? 0 : 1] || ground(...out(side, 2.5)) < floor + .6 ? .7 : besideCut + 1.9;
  const top = Math.max(floor + mouthHeight + mouthTop, ...[-1, 1].map(side => ground(...out(side, wing(side))) + .4));
  const [left0, right0] = [out(-1, wing(-1)), out(1, wing(1))], rim = t => [left0[0] + (right0[0] - left0[0]) * t, top, left0[1] + (right0[1] - left0[1]) * t];
  const quad = (batch, p, q, r, s) => { batch.triangle(p, q, r); batch.triangle(p, r, s); };
  // The face around the arch, with a rim that stands out of it. Its foot reaches the ground where a corner stands lower than the road.
  const foot = (...at) => Math.min(floor, ...at.map(([x, z]) => ground(x, z))) - .6, [leftFoot, rightFoot] = [foot(a, left0), foot(b, right0)];
  quad(solid, [left0[0], leftFoot, left0[1]], [a[0], leftFoot, a[1]], arch[1], [left0[0], arch[1][1], left0[1]]);
  quad(solid, [b[0], rightFoot, b[1]], [right0[0], rightFoot, right0[1]], [right0[0], arch[11][1], right0[1]], arch[11]);
  for (let at = 2; at < 12; at++) quad(solid, arch[at - 1], arch[at], rim((at - 1) / 10), rim((at - 2) / 10));
  quad(solid, [left0[0], arch[1][1], left0[1]], arch[1], rim(0), rim(0));
  quad(solid, arch[11], [right0[0], arch[11][1], right0[1]], rim(1), rim(1));
  for (let at = 1; at < arch.length; at++) parts.bar(arch[at - 1], arch[at], .2, '#c9c6bb', { sides: 6, rough: .85 });
  parts.bar(rim(0), rim(1), .22, '#c9c6bb', { sides: 4, rough: .85 });
  // The lining goes into the dark with a row of lamps on either side.
  const [inLeft, inRight] = [upTo(left, deep), upTo(right, deep)], lining = inLeft.slice(0, Math.min(inLeft.length, inRight.length)).map((p, index) => archAt(p, inRight[index], floor, mouthHeight));
  lining.forEach((rib, index) => {
    if (!index) return;
    const shade = new THREE.Color('#77746a').multiplyScalar(Math.max(.08, 1 - index / lining.length)), hex = '#' + shade.getHexString();
    for (let at = 1; at < rib.length; at++) parts.flat([...lining[index - 1][at - 1], ...rib[at - 1], ...rib[at], ...lining[index - 1][at - 1], ...rib[at], ...lining[index - 1][at]], hex, { rough: .95 });
    for (const at of [3, 9]) parts.bar(lining[index - 1][at].map((v, axis) => axis === 1 ? v - .15 : v), rib[at].map((v, axis) => axis === 1 ? v - .15 : v), .05, '#ffe2a6', { sides: 4, glow: 1 });
  });
  const last = lining.at(-1);
  for (let at = 2; at < last.length; at++) parts.flat([...last[0], ...last[at - 1], ...last[at]], '#0b0b0a', { rough: 1 });
  yield;
  // Earth over the tunnel: level behind the face, then down to the hill.
  const up = { triangle: (a, b, c) => ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0 ? earth.triangle(a, b, c) : earth.triangle(a, c, b)) };
  const [overLeft, overRight] = [upTo(left, reach), upTo(right, reach)], rowOf = (p, index) => {
    const q = overRight[index], far = index * 2, open = deep + 4, t = THREE.MathUtils.smoothstep(far, open, Math.max(open + 4, reach)), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    // Over the cutting the earth lies on the hill as it was; past it, it sinks into the ground.
    const buried = Math.min(ground(...p), ground(...q)) - .4, over = Math.max(top - .25, ...[p, mid, q].map(point => ground(...point) + .1));
    const level = THREE.MathUtils.lerp(over, buried, t), w = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, across = [(q[0] - p[0]) / w, (q[1] - p[1]) / w];
    const skirt = (point, side) => {
      const beyond = far => [point[0] + across[0] * far * side, point[1] + across[1] * far * side];
      if (joined[side < 0 ? 0 : 1]) return bend.map(s => { const [x, z] = beyond(.7 + .9 * s); return [x, level, z]; });
      let run = Math.max(far <= open ? besideCut + 1.9 : .1, (level - ground(...point)) * 1.4 + .7);
      // The slope stops half way to the road of the next tunnel.
      for (let step = 1; step < run * 2; step += .75) if (taken([point[0] + across[0] * step * side, point[1] + across[1] * step * side])) { run = Math.max(.75, step / 2); break; }
      // The brow and the foot are rounded: the earth leaves the top level and runs out along the hill.
      return bend.map(s => { const at = beyond(.7 + Math.max(.1, run - .7) * s), low = ground(...at) - .1; return [at[0], low + Math.max(0, level - low) * (1 + Math.cos(Math.PI * s)) / 2, at[1]]; });
    };
    const edge = (point, side) => [point[0] + across[0] * .7 * side, level, point[1] + across[1] * .7 * side];
    return [...skirt(p, -1).toReversed(), edge(p, -1), [(p[0] + q[0]) / 2, level + .25 * (1 - t), (p[1] + q[1]) / 2], edge(q, 1), ...skirt(q, 1)];
  }, rows = [];
  for (let index = 0; index < Math.min(overLeft.length, overRight.length); index++) { rows.push(rowOf(overLeft[index], index)); if (index % 5 === 4) yield; }
  const points = rows[0].length, brow = bend.length;
  for (let row = 1; row < rows.length; row++) for (let at = 1; at < points; at++) quad(up, rows[row - 1][at - 1], rows[row - 1][at], rows[row][at], rows[row][at - 1]);
  // The face runs on as a wing wall that holds the cut end of the slope.
  const ahead = [(a[0] + b[0] - left.at(-1)[0] - right.at(-1)[0]) / 2, (a[1] + b[1] - left.at(-1)[1] - right.at(-1)[1]) / 2];
  const wall = (p, q, r) => ((q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1])) * ahead[0] + ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) * ahead[1] > 0 ? solid.triangle(p, q, r) : solid.triangle(p, r, q);
  for (const [side, from, foot] of [[0, 0, brow], [1, brow + 2, brow + 2]]) if (!joined[side]) for (let at = from; at < from + brow; at++) {
    wall(rows[0][at], rows[0][at + 1], [rows[0][foot][0], floor - .6, rows[0][foot][2]]);
    parts.bar(rows[0][at], rows[0][at + 1], .16, '#c9c6bb', { sides: 4, rough: .85 });
  }
}

const wanted = new Set(['stairs', 'slope', 'steep_slope', 'tunnel_area', 'tunnel_line']);

/**
 * Draws them: one mesh of concrete for the whole tile, and, only where there is a covered road or a tunnel mouth, one each of steel, panels and earth.
 * `ground` is the bare ground, `bare` the same before the mouths of tunnels were cut into it, `travel` the height of the road or the deck. `taken` tells the places another drawing holds (a stop, a forecourt, a park).
 * Returns how many records of each kind there are, how many were drawn, and for the rest what stands for them.
 */
export function* recordSteps(group, data, { ground, bare = ground, travel = ground, taken = () => false, concrete, land, detail, half = 480 }) {
  const rows = (recordsOf(data)).filter(row => wanted.has(row.role)), by = role => rows.filter(row => row.role === role);
  const tally = Object.fromEntries([...wanted].map(role => [role, { records: by(role).length, drawn: 0, yielded: [], carried: 0 }]));
  if (!rows.length) return tally;
  const works = recordedWorks(data), built = areaIndex(data.structures.buildings.filter(item => !works.has(item.id)));
  yield;
  const street = areaIndex([...data.street.roadSurfaces, ...data.mobility.roads]);
  yield;
  const painted = new PaintedBatch(), solid = painted.in(grey(1)), parts = new Parts(), glass = [], crownGlass = [], earth = new PaintedBatch(), grass = earth.in(new THREE.Color('#7da19c').multiplyScalar(4));
  let done = 0;
  for (const row of by('stairs')) {
    if (++done % 2 === 0) yield;
    if (taken(row.point)) { tally.stairs.yielded.push(row.id); continue; }
    const bent = bentPlan(row, ground), plan = bent ?? stairPlan(row, ground, built);
    if (bent) yield;
    if (plan && (bent ? yield* bentSteps(painted, plan, ground) : drawStair(painted, plan, ground))) tally.stairs.drawn++;
    else tally.stairs.yielded.push(row.id);
  }
  yield;
  const skip = ([x, z]) => Boolean(street(x, z) || built(x, z)), pairs = yield* slopePairSteps(by('slope'), ground, half);
  yield;
  const steep = steepPlans(by('steep_slope'), pairs, data.street.fences, ground, (x, z) => !skip([x, z]));
  yield;
  const held = new Set(steep.map(plan => plan.slope).filter(Boolean));
  for (const pair of pairs) {
    const { foot, crest } = pair;
    if (crest && (pair.steep >= latticeFrom || held.has(pair))) yield* latticeSteps(solid, ground, foot, crest, () => false);
    else {
      yield* edgingSteps(solid, ground, foot, () => false, Boolean(crest));
      if (crest) yield* edgingSteps(solid, ground, crest, () => false, false);
    }
    tally.slope.drawn += pair.rows.length;
    yield;
  }
  for (const { patch, slope, wall } of steep) {
    if (patch) yield* latticeSteps(solid, ground, patch.foot, patch.crest, skip);
    if (patch) tally.steep_slope.drawn++;
    else if (slope || wall) tally.steep_slope.carried++;
  }
  tally.steep_slope.yielded = steep.filter(plan => !plan.patch && !plan.slope && !plan.wall).map(plan => plan.row.id);
  yield;
  const mouths = [];
  const hills = new Map(tunnelMouths(data, half).map(item => [item.row, item]));
  // The way into each mouth: its tube and the road 14 m before it.
  const ways = [...hills.values()].flatMap(({ ends }) => ends).map(end => {
    const [l, r] = [end.left, end.right].map(path => { const [p, q] = [path[0], evenly(path, 8)[1]], long = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [[p[0] + (p[0] - q[0]) / long * 14, p[1] + (p[1] - q[1]) / long * 14], ...path]; });
    return { end, ring: closed([...l, ...r.toReversed()]), holes: [] };
  });
  for (const row of by('tunnel_area')) {
    const hill = hills.get(row), sides = hill ? hill.sides : tubeSides(row.ring), height = Number(row.attrs?.HEIG) || 0;
    if (!sides) { tally.tunnel_area.yielded.push(row.id); continue; }
    if (coversRoad(row)) coveredRoad(parts, glass, crownGlass, solid, sides, height || 5, travel);
    else {
      // A tunnel through a hill shows a mouth at every end that is not cut by the tile.
      const { ends } = hill;
      // Both lines of the tunnel are already on the next tile: nothing of it shows here.
      if (!ends.length) { tally.tunnel_area.carried++; continue; }
      for (const end of ends) {
        const { left, right, deep } = end;
        yield* tunnelMouthSteps(solid, grass, parts, { left, right, deep, road: end.road, share: 1 / ends.length }, travel, bare, point => by('tunnel_area').some(other => containsPoint({ ring: other.ring, holes: other.holes ?? [] }, point)), point => ways.some(way => way.end !== end && containsPoint(way, point)));
        mouths.push([left[0], right[0]]);
        yield;
      }
    }
    tally.tunnel_area.drawn++;
    yield;
  }
  for (const row of by('tunnel_line')) {
    // The line of a mouth: only its wings, the short ends that leave the corner of a mouth drawn above, stand beside the arch. The rest crosses the road.
    for (let index = 1; index < row.path.length; index++) {
      const [a, b] = [row.path[index - 1], row.path[index]], middle = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const wing = mouths.some(mouth => mouth.some(corner => Math.min(Math.hypot(a[0] - corner[0], a[1] - corner[1]), Math.hypot(b[0] - corner[0], b[1] - corner[1])) < 1.2));
      if (!wing || Math.hypot(b[0] - a[0], b[1] - a[1]) > 12 || street(...middle) || mouths.some(mouth => distanceTo(middle, mouth) < 1.2)) continue;
      const floor = Math.min(travel(...a), travel(...b)), top = floor + mouthHeight + mouthTop, span = Math.hypot(b[0] - a[0], b[1] - a[1]) / 5, tall = (top - floor + .6) / 5;
      solid.triangle([a[0], floor - .6, a[1]], [b[0], floor - .6, b[1]], [b[0], top, b[1]], [[0, 0], [span, 0], [span, tall]]);
      solid.triangle([a[0], floor - .6, a[1]], [b[0], top, b[1]], [a[0], top, a[1]], [[0, 0], [span, tall], [0, tall]]);
    }
    tally.tunnel_line.drawn++;
  }
  yield;
  // Treads and beams lie open to the sky, so they are weathered darker than the upright concrete of the bridges.
  const weathered = concrete.clone();
  weathered.color.multiplyScalar(.5);
  weathered.vertexColors = true;
  plainLand(weathered);
  const stone = addBatch(group, painted, weathered, { cast: true });
  if (stone) {
    stone.name = 'Street records';
    // 원 밖은 먼 땅이 맡는다(stand-ring.js).
    stone.userData.ringed = true;
    yield;
    stone.geometry.setAttribute('uv', yield* halfSteps(stone.geometry.attributes.uv.array, 2));
    yield;
  }
  const soil = addBatch(group, earth, land, { cast: true });
  if (soil) { soil.name = 'Tunnel earth'; soil.userData.ringed = true; }
  if (parts.index.length) {
    const mesh = new THREE.Mesh(parts.build({ compact: true }), partsMaterial('Tunnel steel', detail, [0, -1000, 0]));
    mesh.name = 'Tunnel steel';
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  if (glass.length) {
    const geometry = panes([]), tinted = glass.length / 3, count = tinted + crownGlass.length / 3, tint = new Float32Array(count * 4);
    for (let index = 0; index < count; index++) tint.set(index < tinted ? [.17, .44, .33, .95] : [.62, .74, .75, .22], index * 4);
    glass.push(...crownGlass);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(glass, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(tint, 4));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, clearGlass());
    mesh.name = 'Tunnel panels';
    group.add(mesh);
  }
  return tally;
}

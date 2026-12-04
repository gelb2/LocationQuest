import { areaIndex } from '../mapped/area-index.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';

/** Road paint floats this far above the ground it is sprayed on. */
export const paintLift = .05;
const piece = 4;

/** A painted line. `dash` is [painted, period] in metres. `ground` gives the height of the road. */
export function paintLine(batch, line, ground, width, dash) {
  let travelled = 0;
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1], dx = line[i][0] - x, dz = line[i][1] - z, length = Math.hypot(dx, dz);
    if (length < .01) continue;
    const nx = dz / length * width / 2, nz = -dx / length * width / 2;
    const at = (distance, sign) => {
      const px = x + dx * distance / length + nx * sign, pz = z + dz * distance / length + nz * sign;
      return [px, ground(px, pz) + paintLift, pz];
    };
    const stroke = (from, to) => {
      const count = Math.ceil((to - from) / piece);
      for (let step = 0; step < count; step++) {
        const [start, end] = [from + (to - from) * step / count, from + (to - from) * (step + 1) / count];
        const a = at(start, -1), b = at(start, 1), c = at(end, -1), d = at(end, 1);
        batch.triangle(a, b, c);
        batch.triangle(b, d, c);
      }
    };
    if (dash) {
      for (let start = -(travelled % dash[1]); start < length; start += dash[1]) {
        if (Math.min(length, start + dash[0]) > Math.max(0, start)) stroke(Math.max(0, start), Math.min(length, start + dash[0]));
      }
    } else stroke(0, length);
    travelled += length;
  }
}

export function aside(line, shift) {
  return line.map(([x, z], index) => {
    const [ax, az] = line[Math.max(0, index - 1)], [bx, bz] = line[Math.min(line.length - 1, index + 1)];
    const length = Math.hypot(bx - ax, bz - az) || 1;
    return [x - (bz - az) / length * shift, z + (bx - ax) / length * shift];
  });
}

/** Middle, lane and edge lines for one stretch between junctions, and the stop line before a crossing. */
function markStretch({ white, yellow }, { path, widthM, stops }, ground) {
  const half = widthM / 2;
  if (widthM < 5.4) {
    for (const side of [-1, 1]) paintLine(white, aside(path, side * (half - .32)), ground, .12);
    return;
  }
  const lanes = Math.max(1, Math.floor((half - .3) / 3));
  for (const shift of widthM > 12 ? [-.16, .16] : [0]) paintLine(yellow, aside(path, shift), ground, .14);
  for (const side of [-1, 1]) {
    for (let lane = 1; lane < lanes; lane++) paintLine(white, aside(path, side * (half - .4) * lane / lanes), ground, .13, [3, 8]);
    paintLine(white, aside(path, side * (half - .4)), ground, .14);
  }
  stops.forEach((stop, end) => {
    if (!stop) return;
    const [[x, z], [bx, bz]] = end ? [path.at(-1), path.at(-2)] : path, length = Math.hypot(x - bx, z - bz);
    const right = [-(z - bz) / length, (x - bx) / length];
    paintLine(white, [[x + right[0] * .3, z + right[1] * .3], [x + right[0] * (half - .5), z + right[1] * (half - .5)]], ground, .42);
  });
}

function medianRails(metal, caps, line, ground) {
  let nextPost = 0;
  for (let i = 1; i < line.length; i++) {
    const wall = wallFrame(line[i - 1], line[i]);
    if (wall.length < .05) continue;
    const [x, , z] = wall.at(wall.length / 2, 0), y = ground(x, z);
    for (const rail of [.32, .62]) relief(metal, wall, 0, wall.length, y + rail, y + rail + .055, -.028, .028);
    while (nextPost < wall.length) {
      relief(metal, wall, nextPost - .047, nextPost + .047, y, y + .81, -.047, .047);
      relief(caps, wall, nextPost - .049, nextPost + .049, y + .7, y + .82, -.049, .049);
      nextPost += 2.6;
    }
    nextPost -= wall.length;
  }
}

/** Stones along the edge of a footway where it meets the carriageway. They stop at crossings. */
function kerbs(batch, surfaces, crossings, ground) {
  const carriageway = areaIndex(surfaces.filter(shape => shape.role !== 'sidewalk')), crossing = areaIndex(crossings);
  for (const { ring } of surfaces.filter(shape => shape.role === 'sidewalk')) {
    for (let index = 1; index < ring.length; index++) {
      const [a, b] = [ring[index - 1], ring[index]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < .15) continue;
      const [nx, nz] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length], count = Math.ceil(length / 3);
      for (let step = 0; step < count; step++) {
        const [p, q] = [step / count, (step + 1) / count].map(part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]);
        const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, side = [1, -1].find(sign => carriageway(x + nx * sign * .45, z + nz * sign * .45));
        if (!side || crossing(x + nx * side * .9, z + nz * side * .9)) continue;
        const profile = [[.10, -.06], [.08, .11], [-.10, .12], [-.42, -.02]].map(([out, lift]) => [p, q].map(([px, pz]) => [px + nx * side * out, ground(px, pz) + lift, pz + nz * side * out]));
        for (let face = 1; face < profile.length; face++) {
          const [[c, d], [e, f]] = [profile[face - 1], profile[face]];
          batch.triangle(...(side > 0 ? [c, d, e] : [c, e, d]));
          batch.triangle(...(side > 0 ? [d, f, e] : [d, e, f]));
        }
      }
    }
  }
}

/** Streets are coloured on the ground itself. This adds their kerbs, their paint and the railings between the lanes. */
export function assembleRoads(group, { mobility, street }, ground, mats) {
  const white = new GeometryBatch(), yellow = new GeometryBatch(), metal = new GeometryBatch(), caps = new GeometryBatch();
  for (const road of mobility.roads) {
    for (const stretch of road.middles ?? []) markStretch({ white, yellow }, stretch, ground);
    for (const { type, points } of road.markings ?? []) paintLine(type === 'median' ? yellow : white, points, ground, .13, type === 'median' ? undefined : [3.25, 8]);
    if (road.divider) medianRails(metal, caps, road.divider, ground);
  }
  for (const { deckY, middles = [] } of mobility.bridges) for (const stretch of middles) markStretch({ white, yellow }, stretch, () => deckY);
  for (const { role, path } of street.fences) if (role === 'median') medianRails(metal, caps, path, ground);
  const stones = new GeometryBatch();
  kerbs(stones, street.roadSurfaces, street.crosswalks, ground);
  const edge = addBatch(group, stones, mats.kerb);
  if (edge) edge.name = 'Road kerbs';
  addBatch(group, white, mats.laneWhite);
  addBatch(group, yellow, mats.laneYellow);
  for (const [batch, material] of [[metal, mats.darkMetal], [caps, mats.laneYellow]]) {
    const mesh = addBatch(group, batch, material, { cast: batch === metal });
    if (mesh) mesh.name = 'Guard fences';
  }
}

import { GeometryBatch, addBatch } from './geometry.js';
import { relief, wallFrame } from './street-buildings/exterior-geometry.js';
import { roadLift } from '../mapped/bridge-approach.js';

export const sidewalkLift = roadLift + .17;

function strip(batch, line, height, width, dash) {
  let travelled = 0;
  for (let i = 1; i < line.length; i++) {
    const [x, z] = line[i - 1];
    const dx = line[i][0] - x, dz = line[i][1] - z;
    const length = Math.hypot(dx, dz);
    if (length < .01) continue;
    const nx = dz / length * width / 2, nz = -dx / length * width / 2;
    const at = (distance, sign) => {
      const px = x + dx * distance / length + nx * sign;
      const pz = z + dz * distance / length + nz * sign;
      return [px, height(px, pz), pz];
    };
    const quad = (start, end) => {
      const a = at(start, -1), b = at(start, 1), c = at(end, -1), d = at(end, 1);
      batch.triangle(a, b, c);
      batch.triangle(b, d, c);
    };
    if (dash) {
      const [paint, period] = dash;
      for (let start = -travelled % period; start < length; start += period) {
        const end = Math.min(length, start + paint);
        if (end > Math.max(0, start)) quad(Math.max(0, start), end);
      }
    } else {
      quad(0, length);
    }
    travelled += length;
  }
}

export function streetCurb(batch, ring, ground) {
  for (let i = 1; i < ring.length; i++) {
    const [x, z] = ring[i - 1];
    const dx = ring[i][0] - x, dz = ring[i][1] - z;
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 2));
    const at = (part, lift) => {
      const px = x + dx * part, pz = z + dz * part;
      return [px, ground(px, pz) + lift, pz];
    };
    for (let j = 0; j < count; j++) {
      const a = at(j / count, 0), b = at((j + 1) / count, 0);
      const c = at((j + 1) / count, sidewalkLift), d = at(j / count, sidewalkLift);
      batch.triangle(a, d, c);
      batch.triangle(a, c, b);
    }
  }
}

function medianRails(metal, caps, line, ground) {
  let nextPost = 0;
  for (let i = 1; i < line.length; i++) {
    const wall = wallFrame(line[i - 1], line[i]);
    const [x, , z] = wall.at(wall.length / 2, 0);
    const y = ground(x, z) + roadLift;
    for (const rail of [.32, .62]) relief(metal, wall, 0, wall.length, y + rail, y + rail + .055, -.028, .028);
    while (nextPost < wall.length) {
      relief(metal, wall, nextPost - .047, nextPost + .047, y, y + .81, -.047, .047);
      relief(caps, wall, nextPost - .049, nextPost + .049, y + .7, y + .82, -.049, .049);
      nextPost += 2.6;
    }
    nextPost -= wall.length;
  }
}

export function assembleStreetDetails(group, road, ground, mats) {
  const white = new GeometryBatch(), yellow = new GeometryBatch(), metal = new GeometryBatch();
  for (const { type, points } of road.markings) {
    const divider = type === 'median';
    strip(divider ? yellow : white, points, (x, z) => ground(x, z) + roadLift + .022,
      .13, divider ? undefined : [3.25, 8]);
  }
  medianRails(metal, yellow, road.divider, ground);
  addBatch(group, white, mats.laneWhite ?? mats.paint);
  addBatch(group, yellow, mats.laneYellow ?? mats.paint);
  addBatch(group, metal, mats.darkMetal ?? mats.paint, { cast: true });
}

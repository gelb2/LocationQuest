import { areaIndex, boxIndex } from './area-index.js';
import { bridgeSites } from './bridge-sites.js';
import { roadIsFootpath } from './road-roles.js';
import { hashId } from './spatial.js';
import { shotsIn } from './shots.js';

const ring = Array.from({ length: 24 }, (_, step) => [Math.cos(step * Math.PI / 12), Math.sin(step * Math.PI / 12)]);

/** A point seen from a stop: along its kerb and towards its road. */
export function within({ point: [x, z], toRoad: [dx, dz] }, [px, pz]) {
  return [(px - x) * dz - (pz - z) * dx, (px - x) * dx + (pz - z) * dz];
}

/** Whether a small fixture would stand in front of a stop or inside it. */
export const inStop = stops => ([px, pz]) => {
  for (let i = 0; i < stops.length; i++) {
    const { point, toRoad } = stops[i], along = (px - point[0]) * toRoad[1] - (pz - point[1]) * toRoad[0], out = (px - point[0]) * toRoad[0] + (pz - point[1]) * toRoad[1];
    if (Math.abs(along) < 5.4 && out > -2.4 && out < 1.6) return true;
  }
  return false;
};

/** Where each bus stop stands: the point on the kerb before it, the way to the road and whether the footway has room for a shelter. */
export function stopSites(data, dense) {
  const steps = stopSiteSteps(data, dense);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

export function* stopSiteSteps({ manifest, street, structures, mobility, vegetation, surface, edge }, dense = false) {
  // No stop stands over a brook.
  const built = areaIndex([...structures.buildings, ...(dense ? edge?.buildings ?? [] : []), ...surface?.water ?? []]);
  yield;
  const road = areaIndex([...street.roadSurfaces.filter(shape => shape.role !== 'sidewalk'), ...mobility.roads.filter(item => !item.recorded && !roadIsFootpath(item))]);
  yield;
  const footway = areaIndex(street.roadSurfaces.filter(shape => shape.role === 'sidewalk'));
  yield;
  const until = (hit, [x, z], [dx, dz], most, from = 0) => {
    for (let away = from; away <= most; away += .2) if (hit(x + dx * away, z + dz * away)) return away;
  };
  const nearest = (hit, point) => {
    let way = ring[0], away = Infinity;
    for (const direction of ring) {
      const distance = until(hit, point, direction, Math.min(away, 14));
      if (distance < away) {
        away = distance;
        way = direction;
        if (!away) break;
      }
    }
    return { way, away };
  };
  const shots = shotsIn(manifest).filter(shot => shot.kind === '버스정류장'), known = new Set();
  // Seoul's two registers may disagree on the leading zero and on which side of
  // the kerb holds the point. Use the mission record once, including its exact digits.
  const stops = street.stops.filter(stop => !dense || !shots.some(shot =>
    Number(shot.number) === Number(stop.number) && (
      (manifest.namsanTower && ['02146', '02147', '03203'].includes(shot.number)) ||
      Math.hypot(shot.point[0] - stop.point[0], shot.point[1] - stop.point[1]) < 24))).map(stop => {
    const shot = !dense && shots.find(({ point: [x, z] }) => Math.hypot(x - stop.point[0], z - stop.point[1]) < 4);
    known.add(shot);
    return { ...stop, ...(shot ? { name: shot.name, number: shot.number } : { name: stop.name?.replace(/\s*[_,.]\s*/g, '·') }) };
  });
  // A stop that only another record has.
  for (const shot of shots) if (!known.has(shot)) stops.push({ ...shot, id: 'shot/' + shot.name, mission: true });
  const walls = street.fences.filter(({ role }) => role.endsWith('_wall')).flatMap(({ path }) => path.slice(1).map((b, index) => [path[index], b]));
  const wallsNear = boxIndex(walls.map(([a, b]) => [Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1, a, b]));
  const walled = (x, z) => wallsNear(x, z).some(([, , , , [ax, az], [bx, bz]]) => {
    const part = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1)));
    return Math.hypot(ax + (bx - ax) * part - x, az + (bz - az) * part - z) < .25;
  });
  const standing = [...street.lamps, ...street.signals.filter(({ role }) => !role || role === 'utility_pole'), ...vegetation.trees].map(item => item.point);
  // Nor does one hide the name of a photographed bridge.
  if (surface) for (const { run: { a, along, out } } of bridgeSites({ manifest, mobility, surface, street })) for (const off of [0, 2, 4, 6, 8]) standing.push([0, 1].map(axis => a[axis] - along[axis] * 1.1 + out[axis] * off));
  const placed = [];
  const overlaps = (other, point) => {
    const [a, b] = within(other, point);
    return Math.abs(b + 1) < 1.6 && (other.roofed ? a > -4 && a < 3 : Math.abs(a) < 1);
  };
  const siteSteps = function* ({ id, name, number, point, toRoad, mission }) {
    let way = toRoad ?? nearest(road, point).way, at = point;
    if (road(...at)) {
      // The record lies on the carriageway: the stop belongs to its nearest edge.
      const off = nearest((x, z) => !road(x, z), at);
      if (Number.isFinite(off.away)) {
        at = at.map((value, axis) => value + off.way[axis] * (off.away + .1));
        way = off.way.map(value => -value);
      }
    }
    const kerb = until(road, at, way, 8), out = kerb === undefined ? 1.4 : Math.min(kerb, 1.8 + (built(...at) ? 8 : 0));
    const around = standing.filter(other => Math.hypot(other[0] - at[0], other[1] - at[1]) < 12);
    const start = at.map((value, axis) => value + way[axis] * out), shifted = along => [start[0] + way[1] * along, start[1] - way[0] * along];
    // Scores stop changing at 2.4 m and a shelter only requires more than 2.3 m.
    const room = from => Math.min(...[-2, 0, 2].map(along => until((x, z) => built(x, z) || road(x, z) || walled(x, z), [from[0] + way[1] * along, from[1] - way[0] * along], way.map(value => -value), 2.4, .5) ?? 2.4));
    // The stop moves along the kerb until no wall, lamp, pole or tree stands in it.
    let origin, least = Infinity;
    for (const along of [0, 1, -1, 2, -2, 3, -3, 4.5, -4.5, 6, -6, 8, -8, 10, -10]) {
      if (Math.abs(along) * .4 >= least) break;
      const from = shifted(along), behind = reach => from.map((value, axis) => value - way[axis] * reach);
      const taken = around.filter(other => { const [x, z] = within({ point: from, toRoad: way }, other); return x > -3.9 && x < 2.5 && z > -2.6 && z < .3; });
      const cost = (built(...behind(.55)) || road(...behind(.55)) ? 20 : built(...behind(1.3)) ? 6 : 0) + taken.length * 3 + Math.abs(along) * .4 + Math.max(0, 2.4 - room(from));
      if (cost < least) [origin, least] = [from, cost];
    }
    // A station roof or a large building may contain the recorded point. Find a free kerb
    // with a clear sightline along it, keeping the record as the lookup position.
    if (dense && mission) {
      let best = Infinity, site;
      const neighbours = placed.filter(other => Math.hypot(...within(other, origin)) < 18);
      const seek = (radius, from) => {
        for (const [sx, sz] of radius ? ring.slice(from, from + 6) : [[0, 0]]) {
          const px = origin[0] + sx * radius, pz = origin[1] + sz * radius;
          if (built(px, pz) || walled(px, pz)) continue;
          for (const dir of [way, ...ring]) {
            const [dx, dz] = dir, free = (a, b) => !built(px + dz * a + dx * b, pz - dx * a + dz * b);
            // A direction that already costs more cannot win any sightline test.
            if (radius + 2 * (1 - dx * way[0] - dz * way[1]) >= best) continue;
            const cost = radius + (road(px - dx * .8, pz - dz * .8) ? 4 : 0) + (road(px + dx, pz + dz) ? 0 : 3) + 2 * (1 - dx * way[0] - dz * way[1]);
            if (cost >= best) continue;
            // Leave room for shop awnings that project beyond the building footprint.
            // The plate is wider than its post. An awning on a perpendicular
            // shop wall can reach either face even when the kerb itself is clear.
            if (![0, -1, 1].every(a => free(a, -.9) && free(a, -2.6))) continue;
            if (![-2.2, 2.2].every(a => free(a, -1.6) && free(a, -.88) && free(a, 0))) continue;
            if (neighbours.some(other => {
              const [a, b] = within(other, [px - dx * .88, pz - dz * .88]);
              return Math.abs(b + 1) < 2 && (other.roofed ? a > -4.5 && a < 3 : Math.abs(a) < 1.6);
            })) continue;
            if (![-1, 1].some(side => [2, 3, 4, 5, 6].every(a => {
              if (!free(side * a, 0) || !free(side * a, -.88) || !free(side * a, -2.1)) return false;
              const b = a * .07 - .88;
              return !neighbours.some(other => overlaps(other, [px + dz * side * a + dx * b, pz - dx * side * a + dz * b]));
            }))) continue;
            best = cost;
            site = { point: [px, pz], way: dir };
          }
        }
      };
      for (let radius = 0; radius <= 60 && radius < best; radius += 1) for (let from = 0; from < (radius ? ring.length : 1); from += 6) { seek(radius, from); yield; }
      if (site) { origin = site.point; way = site.way; }
    }
    // A shelter moves its sign 3.05 m to the left. Check the open end as well as the seats.
    const clearEnd = () => [-3.05, -4, -5, -7, -9, -10.5].every(along => {
      const x = origin[0] + way[1] * along, z = origin[1] - way[0] * along;
      return [-.65, 0, 1.4, 2.6].every(d => !built(x - d * way[0], z - d * way[1]))
        && !placed.some(other => overlaps(other, [x - .88 * way[0], z - .88 * way[1]]));
    });
    const space = room(origin) > 2.3;
    const roofed = space && (!dense || !mission || clearEnd());
    // A bare pole stays at the tested point and can be read from either end.
    if (dense) placed.push({ point: origin, toRoad: way, roofed });
    const official = manifest.namsanTower && mission && number === '03203';
    return { id, name, number, ...(official && { plateName: '용산중고.삼광초등학교' }), ...(dense && mission && { origin: point }), point: origin, toRoad: way, roofed, paved: Boolean(footway(origin[0] - way[0] * 1.2, origin[1] - way[1] * 1.2)), seed: hashId(id) };
  };
  const sites = [];
  for (const stop of stops) {
    sites.push(yield* siteSteps(stop));
    if (dense) yield;
  }
  return sites;
}

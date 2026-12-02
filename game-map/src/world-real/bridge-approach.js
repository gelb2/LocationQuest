import { containsPoint } from '../mapped/polygon-coverage.js';

export const roadLift = .52;

const startOfGrade = -16;
const shoulder = 5;
const cross = ([ax, az], [bx, bz]) => ax * bz - az * bx;
const offset = (from, to) => [to[0] - from[0], to[1] - from[1]];
const dot = ([ax, az], [bx, bz]) => ax * bx + az * bz;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => {
  const n = Math.max(0, Math.min(1, t));
  return n * n * (3 - 2 * n);
};

function firstIntersection(origin, direction, ring) {
  let hit;
  for (let i = 1; i < ring.length; i++) {
    const edge = offset(ring[i - 1], ring[i]);
    const delta = offset(origin, ring[i - 1]);
    const denominator = cross(direction, edge);
    if (Math.abs(denominator) < 1e-9) continue;
    const along = cross(delta, edge) / denominator;
    const fraction = cross(delta, direction) / denominator;
    if (along >= 0 && fraction >= 0 && fraction <= 1 && (!hit || along < hit.along)) {
      hit = { along, edge: i, fraction, point: origin.map((value, index) => value + direction[index] * along) };
    }
  }
  return hit;
}

function touchesWater(start, end, water) {
  const ring = [start[0], start[1], end[1], end[0], start[0]];
  const patch = { ring, holes: [] };
  return water.some(body => ring.some(point => containsPoint(body, point))
    || [body.ring, ...body.holes].some(boundary => boundary.some(point => containsPoint(patch, point))
      || ring.slice(1).some((point, index) => {
        const hit = firstIntersection(ring[index], offset(ring[index], point), boundary);
        return hit && hit.along <= 1;
      })));
}

export function songjeongApproach(data, ground) {
  const road = data.mobility.roads.find(item => item.id === 'osm/way/278682543:0');
  const bridge = data.mobility.bridges.find(item => item.sourceId === 'bridges/9');
  if (!road || !bridge || !road.centerlines?.[0]?.[1]) return undefined;
  const [origin, behind] = road.centerlines[0];
  const inward = offset(behind, origin);
  const length = Math.hypot(...inward);
  if (length <= 0) return undefined;
  const axis = inward.map(value => value / length);
  const sideways = [axis[1], -axis[0]];
  const along = point => dot(offset(origin, point), axis);
  const across = point => dot(offset(origin, point), sideways);
  const start = road.ring.slice(0, -1)
    .filter(point => Math.abs(along(point)) < .08 && Math.abs(across(point)) >= road.widthM * .45)
    .sort((a, b) => across(a) - across(b));
  if (start.length !== 2 || across(start[0]) >= 0 || across(start[1]) <= 0) return undefined;
  const hits = start.map(point => firstIntersection(point, axis, bridge.ring));
  if (hits.some(hit => !hit || hit.along > 12 || hit.along < .12 || hit.fraction === 0 || hit.fraction === 1)) return undefined;
  const end = hits.map(hit => hit.point);
  const deckRing = bridge.ring.flatMap((point, edge) => [
    ...hits.filter(hit => hit.edge === edge).sort((a, b) => a.fraction - b.fraction).map(hit => hit.point),
    point,
  ]);
  const near = s => origin.map((value, i) => value + axis[i] * s);
  const finalStation = Math.min(...end.map(along));
  const parentHeight = ground(...near(startOfGrade));
  const parentSlope = (ground(...near(startOfGrade + 1)) - ground(...near(startOfGrade - 1))) / 2;

  function grade(station) {
    const span = finalStation - startOfGrade;
    const t = Math.max(0, Math.min(1, (station - startOfGrade) / span));
    return lerp(parentHeight + roadLift, bridge.deckY, smooth(t))
      + (t - 2 * t * t + t * t * t) * span * parentSlope;
  }

  const frames = Array.from({ length: 7 }, (_, segment) => {
    const t = segment / 6;
    return start.map((point, edge) => {
      const location = point.map((value, i) => lerp(value, end[edge][i], t));
      return [location[0], grade(along(location)), location[1]];
    });
  });
  const water = data.surface.water;
  if (touchesWater(start, end, water)) return undefined;

  const extent = [near(startOfGrade), ...start, ...end];
  const box = [Math.min(...extent.map(point => point[0])) - road.widthM - shoulder,
    Math.min(...extent.map(point => point[1])) - shoulder,
    Math.max(...extent.map(point => point[0])) + road.widthM + shoulder,
    Math.max(...extent.map(point => point[1])) + shoulder];
  function surface(x, z) {
    const point = [x, z];
    const original = ground(x, z);
    const s = along(point);
    const width = Math.abs(across(point));
    if (s < startOfGrade || s > finalStation + 4 || width >= road.widthM / 2 + shoulder) return original;
    if (water.some(body => containsPoint(body, point))) return original;
    const edge = 1 - smooth((width - road.widthM / 2) / shoulder);
    const terminal = 1 - smooth((s - finalStation) / 4);
    const entrance = smooth((s - startOfGrade) / 3);
    return lerp(original, grade(s) - roadLift, edge * terminal * entrance);
  }

  return { box, bridgeId: bridge.id, roadId: road.id, deckRing, frames, surface };
}

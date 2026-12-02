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

function trimRoad(ring, along, limit) {
  const outline = [], ends = [];
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i];
    const sa = along(a), sb = along(b);
    if (sa <= limit) outline.push(a);
    if ((sa <= limit) !== (sb <= limit)) {
      const t = (limit - sa) / (sb - sa);
      const point = a.map((value, index) => lerp(value, b[index], t));
      outline.push(point);
      ends.push(point);
    }
  }
  if (outline.length) outline.push(outline[0]);
  return { outline, ends };
}

function connection(road, bridge, ground, water, atEnd) {
  if (!road?.centerlines?.[0]?.[1] || road.holes.length) return undefined;
  const line = road.centerlines[0];
  const [origin, behind] = atEnd ? [line.at(-1), line.at(-2)] : line;
  const inward = offset(behind, origin);
  const length = Math.hypot(...inward);
  if (length <= 0) return undefined;
  const axis = inward.map(value => value / length);
  const sideways = [axis[1], -axis[0]];
  const along = point => dot(offset(origin, point), axis);
  const across = point => dot(offset(origin, point), sideways);
  const clipped = atEnd ? trimRoad(road.ring, along, -2) : undefined;
  const start = (clipped?.ends ?? road.ring.slice(0, -1)
    .filter(point => Math.abs(along(point)) < .08 && Math.abs(across(point)) >= road.widthM * .45))
    .sort((a, b) => across(a) - across(b));
  if (start.length !== 2 || across(start[0]) >= 0 || across(start[1]) <= 0) return undefined;
  const hits = start.map(point => firstIntersection(point, axis, bridge.ring));
  if (hits.some(hit => !hit || hit.along > 12 || hit.along < .12 || hit.fraction === 0 || hit.fraction === 1)) return undefined;
  const end = hits.map(hit => hit.point);
  const halfWidth = Math.max(road.widthM / 2, ...start.map(point => Math.abs(across(point))));
  const near = s => origin.map((value, i) => value + axis[i] * s);
  const [leftStation, rightStation] = end.map(along);
  const [leftWidth, rightWidth] = end.map(across);
  const finalStation = Math.min(leftStation, rightStation);
  const farStation = Math.max(leftStation, rightStation);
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
    const lateral = across(point);
    const width = Math.abs(lateral);
    if (s < startOfGrade || s > farStation + 4 || width >= halfWidth + shoulder) return original;
    if (water.some(body => containsPoint(body, point))) return original;
    const edge = 1 - smooth((width - halfWidth) / shoulder);
    const acrossDeck = Math.max(0, Math.min(1, (lateral - leftWidth) / (rightWidth - leftWidth)));
    const deckStation = lerp(leftStation, rightStation, acrossDeck);
    const terminal = 1 - smooth((s - deckStation) / 4);
    const entrance = smooth((s - startOfGrade) / 3);
    return lerp(original, grade(s) - roadLift, edge * terminal * entrance);
  }

  return { box, roadId: road.id, roadRing: clipped?.outline ?? road.ring, hits, frames, surface };
}

export function songjeongApproaches(data, ground) {
  const bridge = data.mobility.bridges.find(item => item.sourceId === 'bridges/9');
  if (!bridge) return undefined;
  const water = data.surface.water;
  const roads = data.mobility.roads;
  const links = [
    connection(roads.find(item => item.id === 'osm/way/278682543:0'), bridge, ground, water, false),
    connection(roads.find(item => item.id === 'osm/way/278682536:0'), bridge, ground, water, true),
  ].filter(Boolean);
  if (!links.length) return undefined;
  const hits = links.flatMap(item => item.hits);
  const deckRing = bridge.ring.flatMap((point, edge) => [
    ...hits.filter(hit => hit.edge === edge).sort((a, b) => a.fraction - b.fraction).map(hit => hit.point),
    point,
  ]);
  const inBox = ([left, top, right, bottom], x, z) => x >= left && x <= right && z >= top && z <= bottom;
  return {
    bridgeId: bridge.id, deckRing, links, boxes: links.map(item => item.box),
    surface(x, z) {
      return links.find(item => inBox(item.box, x, z))?.surface(x, z) ?? ground(x, z);
    },
  };
}

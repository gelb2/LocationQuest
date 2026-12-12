// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { frameOf } from '../mapped/frame.js';
import { GeometryBatch } from './geometry.js';

export const samseongKind = '삼성거리시설';
const metal = { rough: .43, metal: .48 };
const glass = { rough: .28, metal: .38, glow: .25 };
const stone = { rough: .88 };
const flat = y => () => y;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const project = (ring, local) => ring.map(([lon, lat]) => local(lon, lat));

// OpenStreetMap w503541776, w74056399, and the two high-rise footprints on parcel 159-8.
const gbc = [
  [127.061283, 37.5131388], [127.0626048, 37.5106735], [127.0653722, 37.5115388],
  [127.0639855, 37.5140685], [127.0637251, 37.5140165], [127.061283, 37.5131388],
];
const plaza = [
  [127.0615309, 37.5096179], [127.0617681, 37.5096962], [127.0619529, 37.5093477],
  [127.0619858, 37.509322], [127.062025, 37.5093085], [127.062032, 37.509278],
  [127.061955, 37.509278], [127.0618845, 37.509252], [127.0618124, 37.5092113],
  [127.061781, 37.5091711], [127.0617591, 37.5089724], [127.0617265, 37.5089769],
  [127.0617061, 37.5089797], [127.0617295, 37.5092353], [127.0617245, 37.5092632],
  [127.0615309, 37.5096179],
];
const hotel = [
  [127.0600828, 37.5092499], [127.0601952, 37.5092885], [127.0601233, 37.5094205],
  [127.0608271, 37.5096617], [127.060854, 37.5096123], [127.0611094, 37.5091434],
  [127.0612033, 37.5091756], [127.061298, 37.5090018], [127.0610869, 37.508929],
  [127.0611677, 37.5087811], [127.0606413, 37.5086002], [127.0605605, 37.5087481],
  [127.0603883, 37.5086886], [127.0602933, 37.5088632], [127.0600828, 37.5092499],
];
const parnas = [
  [127.0609304, 37.5096386], [127.0611455, 37.5092486], [127.0613092, 37.5092288],
  [127.0613426, 37.5092397], [127.0613752, 37.5092305], [127.0615759, 37.5092977],
  [127.0615667, 37.509314], [127.0616007, 37.5093253], [127.0613757, 37.5097174],
  [127.0612391, 37.5097457], [127.0609304, 37.5096386],
];
const parnasHeight = 183.48; // OA-22424 삼성동 159-8, 업무시설동, 38층.
const oldKepco = new Set([
  'gis_buildings/11680000195560', 'gis_buildings/11680000010740',
  'gis_buildings/11680000209340', 'gis_buildings/11680000069470',
  // Older tiles used row numbers for the same footprints.
  'gis_buildings/19556', 'gis_buildings/1074', 'gis_buildings/20934', 'gis_buildings/6947',
]);

export function samseongPlan(plan, local, ground, buildings) {
  const relative = ([x, z]) => [x - plan.point[0], z - plan.point[1]];
  const sample = (x, z) => ground(x + plan.point[0], z + plan.point[1]) - plan.floor;
  if (plan.thing === 'GBC') {
    return { ...plan, ring: project(gbc, local).map(relative), ground: sample,
      removed: buildings.filter(({ sourceId }) => oldKepco.has(sourceId)).map(({ id }) => id) };
  }
  if (plan.thing === '밀레니엄') {
    return { ...plan, ring: project(plaza, local).map(relative), ground: sample,
      // w838309249 runs along the south entrance. The square supplies the other edge of the stair.
      stairs: project([[127.0617265, 37.5089769], [127.0617642, 37.5092203], [127.0617061, 37.5089797]], local).map(relative) };
  }
  // The entrance-facing side runs parallel to the west carriageway of Yeongdong-daero, w218877834.
  const [[ax, az], [bx, bz]] = project([[127.0607756, 37.5127202], [127.0617068, 37.5110024]], local);
  const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
  return { ...plan, axis: [dz / length, -dx / length] };
}

function curtainWall(parts, item, low, high, spec, { envelope, faces, panel }, bottom = flat(low)) {
  const { wall, trim, roof, storey } = spec;
  envelope(parts, item, bottom, flat(high), wall, roof);
  for (const edge of faces(item.ring).filter(({ length }) => length > 4)) {
    const bays = Math.round(edge.length / 3.8);
    for (let at = 1; at < bays; at++) {
      panel(parts, edge, edge.length * at / bays, (low + high) / 2, .14, high - low, trim, metal);
    }
    for (let y = low + storey; y < high - .2; y += storey) {
      panel(parts, edge, edge.length / 2, y, edge.length, .22, trim, metal);
    }
  }
}

export function drawCoex(parts, shells, ground, local, spec, tools) {
  const { envelope, faces, foundation, frontOf, panel } = tools;
  for (const item of shells) {
    const y = item.baseY, roof = y + item.heightM;
    envelope(parts, item, foundation(item, ground), flat(roof), spec.wall, spec.roof);
    const edges = faces(item.ring);
    for (const edge of edges.filter(({ length }) => length > 8)) {
      panel(parts, edge, edge.length / 2, roof - 2.4, edge.length, 1.2, '#b9b9b1', metal, { depth: .3 });
    }
    const front = frontOf(edges, spec.facing);
    const span = front.length * .92;
    panel(parts, front, front.length / 2, y + 9, span, 14, '#4f646b', glass, { depth: .22 });
    for (let n = 1; n < 13; n++) {
      panel(parts, front, front.length * .04 + span * n / 13, y + 9, .20, 14, '#9babad', metal, { depth: .3 });
    }
    panel(parts, front, front.length / 2, y + 3.9, span * .85, .58, '#c1c3bd', metal, { depth: 2.3 });
  }
}

function inset(item, ratio) {
  const { x, z } = frameOf(item.ring);
  const scaled = ring => ring.map(point => mix([x, z], point, ratio));
  return { ring: scaled(item.ring), holes: (item.holes ?? []).map(scaled) };
}

export function drawSamseongTower(parts, [item], ground, local, spec, tools) {
  const y = item.baseY, h = item.heightM;
  const { envelope, foundation, faces, panel } = tools;
  const top = y + h;
  const shaft = top - (spec.crown?.[0]?.[0] ?? 0);
  curtainWall(parts, item, y, shaft, { ...spec, storey: (shaft - y) / spec.storeys }, tools, foundation(item, ground));
  const crown = spec.crown ?? [];
  for (const [index, [below, ratio, finish]] of crown.entries()) {
    const next = crown[index + 1]?.[0] ?? 0;
    envelope(parts, inset(item, ratio), flat(top - below - .12), flat(top - next), finish, spec.roof);
  }
  for (const edge of faces(item.ring).filter(({ length }) => length > 9)) {
    panel(parts, edge, edge.length / 2, y + 2.8, edge.length * .65, 4.7, '#384a51', glass);
    if (spec.piers) {
      for (const at of [.16, .84]) panel(parts, edge, edge.length * at, (y + shaft) / 2, 1.25, shaft - y, spec.piers, metal, { depth: .44 });
    }
  }
}

export function drawParnas(parts, [item], ground, local, spec, tools) {
  const { envelope, foundation } = tools, y = item.baseY;
  const podium = y + 22;
  envelope(parts, item, foundation(item, ground), flat(podium), '#687174', '#777c7a');
  // The GIS outline groups both towers and the podium. The two named OSM outlines separate the towers above it.
  curtainWall(parts, { ring: project(hotel, local) }, podium - .1, y + item.heightM,
    { ...spec, wall: '#37464a', storey: (item.heightM - 22) / 28 }, tools);
  curtainWall(parts, { ring: project(parnas, local) }, podium - .1, y + parnasHeight,
    { ...spec, wall: '#3d6274', storey: (parnasHeight - 22) / 33 }, tools);
}

function stations(path, count) {
  const distances = [0];
  for (let i = 1; i < path.length; i++) {
    distances.push(distances[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  }
  let edge = 1;
  return Array.from({ length: count + 1 }, (_, i) => {
    const at = distances.at(-1) * i / count;
    while (edge < distances.length - 1 && distances[edge] < at) edge++;
    const width = distances[edge] - distances[edge - 1];
    return mix(path[edge - 1], path[edge], width ? (at - distances[edge - 1]) / width : 0);
  });
}

export function drawJabeolle(parts, [item], ground, local, spec, { envelope, faces, panel }) {
  const y = item.baseY, ring = item.ring.slice(0, -1);
  // OA-22424 records the entire elevated building as 27 m. The tube itself sits on piers.
  const soffit = y + 4.5, spring = y + 14.5, crown = y + item.heightM;
  envelope(parts, item, flat(soffit), flat(spring), '#899397', '#aeb9be');
  const nearest = ([x, z]) => ring.reduce((best, [px, pz], i) =>
    Math.hypot(px - x, pz - z) < Math.hypot(ring[best][0] - x, ring[best][1] - z) ? i : best, 0);
  // Both caps of the tube are vertices of OpenStreetMap w275617366.
  const [first, last] = project([[127.0650565, 37.5303974], [127.0662267, 37.531361]], local).map(nearest).sort((a, b) => a - b);
  if (first !== last) {
    const a = stations(ring.slice(first, last + 1), 44);
    const b = stations([...ring.slice(last), ...ring.slice(0, first + 1)].reverse(), 44);
    const spans = a.map(([x, z], i) => Math.hypot(b[i][0] - x, b[i][1] - z));
    const widest = Math.max(...spans);
    const cross = (x, z, u, v) => x * v - z * u;
    const middle = Math.floor(a.length / 2);
    const [ax, az] = a[middle], [bx, bz] = b[middle], [nx, nz] = a[middle + 1];
    // Order each row so its lit face points up.
    const reverse = cross(bx - ax, bz - az, nx - ax, nz - az) > 0;
    const roof = a.map((point, i) => Array.from({ length: 13 }, (_, col) => {
      const t = (reverse ? 12 - col : col) / 12;
      const [x, z] = mix(point, b[i], (1 - Math.cos(t * Math.PI)) / 2);
      return [x, spring + (crown - spring) * Math.sin(t * Math.PI) * spans[i] / widest, z];
    }));
    parts.skin(roof, '#aeb9be', metal);
  }
  for (const edge of faces(item.ring).filter(({ length }) => length > 8)) {
    const run = Math.ceil(edge.length / 4);
    for (let bay = 0; bay < run; bay++) {
      panel(parts, edge, edge.length * (bay + .5) / run, soffit + 5.2, edge.length / run * .84, 7.7, '#435960', glass);
    }
    for (let bay = 0; bay < run; bay += 4) {
      const along = edge.length * (bay + .5) / run;
      const x = edge.a[0] + edge.tx * along, z = edge.a[1] + edge.tz * along, foot = ground(x, z);
      if (foot < soffit) parts.box([.75, soffit - foot, .75], [x, (soffit + foot) / 2, z], '#959a98', stone);
    }
  }
}

function horseDance(parts) {
  const bronze = '#ab792f', cast = { rough: .34, metal: .7 };
  // Two arched forearms leave the centre open. The fists cross at their wrists, with thumbs on top.
  const arms = [
    [[-3.35, .18, -2.45], [-3.1, 1.8, -1.85], [-2.1, 3.37, -.94], [-.65, 4.05, -.24], [.65, 3.95, .2]],
    [[3.35, .18, 2.48], [3.05, 1.66, 2.25], [2.12, 2.95, 1.89], [.8, 3.57, 1.27], [-.4, 3.6, .72]],
  ];
  for (const [side, arm] of arms.entries()) {
    const curve = new THREE.CatmullRomCurve3(arm.map(pt => new THREE.Vector3(...pt)));
    const tube = new THREE.TubeGeometry(curve, 24, .78, 12, false);
    const positions = tube.attributes.position;
    for (let row = 0; row <= 24; row++) {
      const center = curve.getPointAt(row / 24);
      const taper = 1.06 - .27 * row / 24;
      for (let spoke = 0; spoke <= 12; spoke++) {
        const i = row * 13 + spoke;
        positions.setXYZ(i, center.x + (positions.getX(i) - center.x) * taper,
          Math.max(.04, center.y + (positions.getY(i) - center.y) * taper), center.z + (positions.getZ(i) - center.z) * taper);
      }
    }
    tube.computeVertexNormals();
    parts.add(tube, [0, 0, 0], bronze, cast);
    const [x, y, z] = arm.at(-1), sign = side ? -1 : 1;
    parts.ball([1.81, 1.48, 1.74], [x + sign * .53, y, z], bronze, cast);
    for (let finger = 0; finger < 4; finger++) {
      parts.ball([.51, .82, .49], [x + sign * (1.04 - finger * .09), y - .22, z - .57 + finger * .38], bronze, cast);
    }
    parts.ball([1.05, .66, .7], [x + sign * .26, y + 1.02, z + .18], '#b68437', cast);
  }
  parts.add(new THREE.CylinderGeometry(4.15, 4.15, .08, 48), [0, .04, 0], '#8e8478', stone);
}

function paved(parts, ring, ground, color) {
  const batch = new GeometryBatch({ textured: false });
  batch.floor({ ring, holes: [] }, ground, 8);
  parts.flat(Array.from(batch.vertices), color, stone);
}

function rail(parts, a, b, ground, color, height, fence = false) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const count = Math.max(1, Math.ceil(length / (fence ? 4 : 2.5)));
  const turn = [0, Math.atan2(a[1] - b[1], b[0] - a[0]), 0];
  for (let n = 0; n < count; n++) {
    const [x, z] = mix(a, b, (n + .5) / count);
    const base = ground(x, z);
    if (fence) {
      parts.box([length / count, height, .12], [x, base + height / 2, z], n % 7 === 3 ? '#49657b' : color, { turn, ...metal });
    } else {
      parts.box([.075, height, .075], [x, base + height / 2, z], color, metal);
      const end = p => [p[0], ground(...p) + height, p[1]];
      parts.bar(end(mix(a, b, n / count)), end(mix(a, b, (n + 1) / count)), .039, color, metal);
    }
  }
}

function millennium(parts, { ring, ground, stairs: [start, end, side] }) {
  paved(parts, ring, (x, z) => ground(x, z) + .095, '#b3b0a9');
  const [x0, z0] = start;
  const [dx, dz] = [end[0] - x0, end[1] - z0];
  const length = Math.hypot(dx, dz), ux = dx / length, uz = dz / length;
  const across = (side[0] - x0) * -uz + (side[1] - z0) * ux;
  const width = Math.abs(across);
  const turn = [0, Math.atan2(-uz, ux) + Math.PI / 2, 0];
  const steps = 12, run = 4.2, tread = run / steps;
  for (let n = 0; n < steps; n++) {
    const x = x0 + ux * tread * (n + .5), z = z0 + uz * tread * (n + .5);
    const height = (steps - n) * .14;
    parts.box([width, height, tread], [x - uz * across / 2, ground(x, z) + height / 2 + .095, z + ux * across / 2], '#989a96', { turn, ...stone });
  }
  const railBase = (x, z) => ground(x, z) + .095 + 1.68 * (1 - ((x - x0) * ux + (z - z0) * uz) / run);
  rail(parts, start, mix(start, end, run / length), railBase, '#696f71', 1.15);
}

function crane(parts, [x, z], ground, [dx, dz], height, reach) {
  const y = ground(x, z), yellow = '#c99628', steel = '#484742';
  parts.box([5.2, 1.05, 3.1], [x, y + .52, z], steel, metal);
  parts.box([3.9, 1.2, 2.6], [x, y + 1.45, z], yellow, metal);
  const root = [x, y + 1.8, z];
  const tip = [x + dx * reach, y + height, z + dz * reach];
  for (const side of [-1, 1]) {
    for (const level of [-.42, .42]) {
      const along = (t, s = side, v = level) => [x + dx * reach * t - dz * s * .38, y + 1.8 + (height - 1.8) * t + v, z + dz * reach * t + dx * s * .38];
      parts.bar(along(0), along(1), .075, yellow, { sides: 4, ...metal });
      if (level < 0) for (let i = 0; i < 12; i++) parts.bar(along(i / 12), along((i + 1) / 12, side, .42), .06, yellow, { sides: 4, ...metal });
    }
  }
  parts.bar([root[0] - dx * 1.5, root[1] + 1.2, root[2] - dz * 1.5], tip, .03, steel, metal);
  parts.bar(tip, [tip[0], y + 4.3, tip[2]], .027, steel, metal);
  parts.box([.35, .3, .38], [tip[0], y + 4.2, tip[2]], '#775b36', metal);
}

function construction(parts, { ring, ground }) {
  const centre = ring[0].map((_, dim) => ring.slice(0, -1).reduce((sum, pt) => sum + pt[dim], 0) / (ring.length - 1));
  const apron = ring.map(point => mix(point, centre, .055));
  const lip = ring.map(point => mix(point, centre, .15));
  const pit = ring.map(point => mix(point, centre, .215));
  const floor = (x, z) => ground(x, z) + .13;
  // The tile's terrain stays in place. The cut is shown in relief inside a raised spoil rim.
  paved(parts, pit, floor, '#60544a');
  const bench = (outer, inner, upper, lower, tone) => {
    for (let i = 1; i < outer.length; i++) {
      const [a, b, c, d] = [[outer[i - 1], upper], [outer[i], upper], [inner[i], lower], [inner[i - 1], lower]]
        .map(([[x, z], rise]) => [x, ground(x, z) + rise, z]);
      parts.flat([a, b, c, a, c, d].flat(), tone, stone);
    }
  };
  bench(ring, apron, .10, .35, '#817364');
  bench(apron, lip, .35, 3.6, '#92806f');
  bench(lip, pit, 3.6, .13, '#a59c88');
  // Blue protective sheets on the north and east sides of the cut.
  for (const [edge, from, to] of [[2, .13, .82], [3, .22, .69]]) {
    const a = mix(lip[edge - 1], lip[edge], from), b = mix(lip[edge - 1], lip[edge], to);
    const c = mix(pit[edge - 1], pit[edge], to), d = mix(pit[edge - 1], pit[edge], from);
    const top = ([x, z]) => [x, ground(x, z) + 3.64, z];
    const foot = ([x, z]) => [x, floor(x, z) + .04, z];
    parts.flat([top(a), top(b), foot(c), top(a), foot(c), foot(d)].flat(), '#3f6877', { rough: .82 });
  }
  for (let i = 1; i < ring.length; i++) rail(parts, ring[i - 1], ring[i], ground, '#b1b9b7', 3, true);
  const [ax, az] = ring[0], [bx, bz] = ring[1];
  const length = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / length, dz = (bz - az) / length;
  // Positions are read as proportions of the excavation in the site photograph.
  crane(parts, mix(mix(pit[0], pit[1], .42), centre, .25), floor, [dx, dz], 24, 17);
  crane(parts, mix(mix(pit[2], pit[3], .31), centre, .39), floor, [-dz, dx], 19, 13);
}

const streetModels = { GBC: construction, 밀레니엄: millennium, 말춤: horseDance };

export function drawSamseongFixture(parts, plan) {
  streetModels[plan.thing](parts, plan);
}

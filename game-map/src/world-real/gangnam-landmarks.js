// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { triangulate } from './geometry.js';
import { Parts } from './parts.js';

export const civicKind = '서울공공건물';

// GIS source IDs are stable across tile splits. The front hints choose the side of the outline
// facing the photographed entrance. See TERRAIN-DATA-CANON for the underlying survey and photos.
const buildings = {
  도산안창호기념관: { sources: ['gis_buildings/5369', 'osm/way/608019614'], facing: 340, surveyHeight: 7.35, draw: memorial },
  '국립중앙도서관 본관': { sources: ['gis_buildings/13536', 'gis_buildings/14339'], facing: 69, draw: library },
  서초문화예술회관: { sources: ['gis_buildings/6887', 'osm/way/175353456'], facing: 52, surveyHeight: 22.8, draw: seocho },
  한전아트센터: {
    sources: ['gis_buildings/2484', 'gis_buildings/6184', 'gis_buildings/19899', 'gis_buildings/22191', 'osm/way/379417019'],
    facing: 326, surveyHeight: 92.43, draw: kepco,
  },
};

const stone = { rough: .89 }, metal = { rough: .53, metal: .38 };
const glazing = { rough: .28, metal: .35, glow: .25 };
const windowBlue = '#435a66';
const podiumRatio = .18;
const isSource = (item, source) => item.sourceId === source;
const flat = y => () => y;

/** Pick an exterior edge along the front and keep its outward normal for the camera. */
const ccw = ring => THREE.ShapeUtils.area(ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z))) > 0;

function faces(ring) {
  const positive = ccw(ring);
  return ring.slice(1).map(([bx, bz], n) => {
    const [ax, az] = ring[n], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz);
    const tx = dx / length, tz = dz / length;
    return { a: [ax, az], b: [bx, bz], length, tx, tz, nx: positive ? tz : -tz, nz: positive ? -tx : tx };
  }).filter(face => face.length > .1);
}

function frontOf(edges, bearing) {
  const angle = bearing * Math.PI / 180;
  const match = face => face.nx * Math.sin(angle) - face.nz * Math.cos(angle);
  return edges.reduce((best, face) => face.length * Math.max(0, match(face)) ** 4 > best.length * Math.max(0, match(best)) ** 4 ? face : best);
}

export function civicPlan(plan, available) {
  const spec = buildings[plan.name];
  if (!spec) return undefined;
  const matched = available.filter(item => item.ring?.length > 3 && spec.sources.includes(item.sourceId));
  const gis = matched.filter(item => item.sourceId.startsWith('gis_buildings/'));
  const shells = gis.length ? gis : matched;
  const primary = shells.find(item => isSource(item, spec.sources[0])) ?? shells.find(item => item.source === 'osm');
  if (!primary) return undefined;
  const edge = frontOf(faces(primary.ring), spec.facing);
  const assigned = [primary, ...shells.filter(item => item !== primary)].map(item => {
    let heightM = item.source === 'osm' ? spec.surveyHeight : item.heightM;
    if (spec.draw === library) {
      // The GIS rows for the same parcel group the main block and the lower connecting volumes.
      // Assign the seven-storey height to the outline that contains the main-building point.
      heightM = item === primary ? shells.find(other => isSource(other, 'gis_buildings/14339'))?.heightM ?? 23 : primary.heightM;
    }
    if (spec.draw === kepco && item !== primary) heightM = primary.heightM * podiumRatio;
    return { ...item, heightM };
  });
  return { ...plan, point: primary.point, floor: primary.baseY, axis: [edge.nx, edge.nz], shells: assigned };
}

function envelope(parts, item, bottom, top, wall, roof) {
  for (const [index, ring] of [item.ring, ...(item.holes ?? [])].entries()) {
    const reverse = ccw(ring) === (index === 0);
    const sides = faces(ring).flatMap(({ a: [ax, az], b: [bx, bz] }) => {
      const a = [ax, bottom(ax, az), az], b = [bx, bottom(bx, bz), bz];
      const c = [bx, top(bx, bz), bz], d = [ax, top(ax, az), az];
      return (reverse ? [a, c, b, a, d, c] : [a, b, c, a, c, d]).flat();
    });
    parts.flat(sides, wall, stone);
  }
  const { points, faces: triangles } = triangulate({ ...item, holes: item.holes ?? [] });
  parts.flat(triangles.flatMap(face => face.toReversed().flatMap(at => {
    const { x, y: z } = points[at];
    return [x, top(x, z), z];
  })), roof, metal);
}

function panel(parts, edge, along, y, width, height, color, finish, { depth = .1, inset = 0 } = {}) {
  const { a: [ax, az], tx, tz, nx, nz } = edge;
  parts.box([width, height, depth], [ax + tx * along + nx * (depth / 2 + inset), y, az + tz * along + nz * (depth / 2 + inset)], color,
    { turn: [0, Math.atan2(-tz, tx), 0], ...finish });
}

function ribbonWindows(parts, edge, y, height, spacing, color = windowBlue) {
  const count = Math.max(1, Math.round(edge.length / spacing)), bay = edge.length / count;
  for (let i = 0; i < count; i++) panel(parts, edge, (i + .5) * bay, y, bay * .83, height, color, glazing);
}

const foundation = (item, ground) => (x, z) => Math.min(item.baseY - .15, ground(x, z));

function memorial(parts, [item], ground) {
  const { baseY: y, heightM: h } = item, front = frontOf(faces(item.ring), 340);
  const projection = ([x, z]) => x * front.nx + z * front.nz;
  const run = item.ring.map(projection), rear = Math.min(...run), depth = Math.max(...run) - rear;
  const roof = (x, z) => y + h - 1.35 * (1 - (projection([x, z]) - rear) / depth);
  envelope(parts, item, foundation(item, ground), roof, '#b4b6b3', '#a4a9a9');
  panel(parts, front, front.length * .64, y + 2.2, front.length * .38, 3.8, '#34434a', glazing);
  panel(parts, front, front.length * .64, y + 4.12, front.length * .44, .25, '#a8adae', metal, { depth: .42 });
  for (let i = 1; i <= 5; i++) panel(parts, front, front.length * (.45 + i * .06), y + 2.2, .08, 3.8, '#abb0af', metal, { inset: .11 });
  for (let at = .5; at < front.length * .41; at += .45) panel(parts, front, at, y + 2.9, .06, 5.45, '#9b9e9d', metal);
}

function library(parts, [item, connecting], ground) {
  if (connecting) envelope(parts, connecting, foundation(connecting, ground), flat(connecting.baseY + connecting.heightM), '#c6c7bd', '#8f9890');
  const { baseY: y, heightM: h } = item;
  envelope(parts, item, foundation(item, ground), flat(y + h * .88), '#d4d2c8', '#64766b');
  const inset = point => point.map((value, n) => item.point[n] + (value - item.point[n]) * .91);
  const crown = { ring: item.ring.map(inset), holes: (item.holes ?? []).map(ring => ring.map(inset)) };
  envelope(parts, crown, flat(y + h * .873), flat(y + h), '#c4c4ba', '#64766b');
  const edges = faces(item.ring), front = frontOf(edges, 69);
  for (const edge of edges.filter(edge => edge.length > 9)) {
    for (const portion of [.31, .46, .61, .76]) ribbonWindows(parts, edge, y + h * portion, h * .105, 3.7);
    panel(parts, edge, edge.length / 2, y + h * .862, edge.length, h * .035, '#dbd9ce', stone, { depth: .24 });
  }
  panel(parts, front, front.length / 2, y + h * .137, front.length * .58, h * .225, '#4a6573', glazing);
  panel(parts, front, front.length / 2, y + h * .257, front.length * .64, h * .035, '#e0ddd0', stone, { depth: .72 });
  for (let i = -4; i <= 4; i++) panel(parts, front, front.length * (.5 + .065 * i), y + h * .14, .48, h * .235, '#d4d2c8', stone, { depth: .3 });
}

function seocho(parts, [item], ground) {
  const { baseY: y, heightM: h } = item;
  const edges = faces(item.ring), front = frontOf(edges, 52);
  envelope(parts, item, foundation(item, ground), flat(y + h), '#bfb7ac', '#868482');
  for (const edge of edges.filter(edge => edge.length > 8)) {
    panel(parts, edge, edge.length / 2, y + h - .65, edge.length, .55, '#d5cdc2', stone);
    if (edge !== front) ribbonWindows(parts, edge, y + h * .64, 2.25, 4.0);
  }
  const goesRight = front.tx * front.nz - front.tz * front.nx > 0;
  const fromLeft = metres => goesRight ? metres : front.length - metres;
  const lift = fromLeft(front.length * .81);
  panel(parts, front, fromLeft(front.length * .43), y + 3.05, front.length * .63, 5.15, '#424e54', glazing);
  panel(parts, front, lift, y + h * .49, 3.1, h * .84, '#5b7781', glazing, { depth: .75 });
  for (const ratio of [.24, .43, .62, .81]) panel(parts, front, lift, y + h * ratio, 3.2, .15, '#bcc6c5', metal, { depth: .8 });
  const led = '#354254', lit = { rough: .37, glow: .72 }, ledY = y + h * .52;
  const width = Math.min(10.1, front.length * .52);
  panel(parts, front, fromLeft(width / 2), ledY, width, 5.15, led, lit, { depth: .21 });
  const side = edges[(edges.indexOf(front) + (goesRight ? -1 : 1) + edges.length) % edges.length];
  const returnWidth = Math.min(2.2, side.length);
  panel(parts, side, goesRight ? side.length - returnWidth / 2 : returnWidth / 2, ledY, returnWidth, 5.15, led, lit, { depth: .21 });
}

function kepco(parts, shells, ground, local) {
  const [tower] = shells;
  for (const item of shells) {
    const { baseY: y, heightM: h } = item;
    const podium = y + (item === tower ? h * podiumRatio : h);
    const edges = faces(item.ring), front = frontOf(edges, 326);
    envelope(parts, item, foundation(item, ground), flat(podium), '#bab9ae', '#777d7d');
    for (const edge of edges.filter(edge => edge.length > 8)) {
      for (const ratio of [.22, .46, .7]) ribbonWindows(parts, edge, y + (podium - y) * ratio, 2.25, 3.25, '#4a6771');
      panel(parts, edge, edge.length / 2, podium - .55, edge.length, .45, '#cbc9bf', metal, { depth: .24 });
    }
    panel(parts, front, front.length * .5, y + 3.2, front.length * .62, 5.25, '#405b68', glazing);
    if (item !== tower) continue;
    // A setback over the west wing of the surveyed podium. The height is the register's full 17-storey height.
    const ring = [[127.0275066, 37.4851788], [127.0276744, 37.4853927], [127.0273101, 37.4855742], [127.0271422, 37.4853603], [127.0275066, 37.4851788]].map(([lon, lat]) => local(lon, lat));
    envelope(parts, { ring }, flat(podium - .12), flat(y + h), '#aeb4b6', '#717b80');
    for (const edge of faces(ring)) {
      for (let row = 0; row < 14; row++) ribbonWindows(parts, edge, podium + (h * .78) * (row + .5) / 14, h * .034, 3.1, '#475e6a');
      panel(parts, edge, edge.length / 2, y + h - 1.1, edge.length, 1.0, '#c4c8c8', metal, { depth: .25 });
    }
  }
}

/** Walls, glass, trim and roofs share one geometry and material per tile. */
export function assembleGangnamBuildings(group, plans, ground, local, material) {
  const parts = new Parts();
  for (const plan of plans) buildings[plan.name].draw(parts, plan.shells, ground, local);
  const mesh = new THREE.Mesh(parts.build(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
}

export function dosanStatue(parts) {
  const base = 1.8, cast = '#48473d', patina = { rough: .48, metal: .66 };
  parts.box([2.2, .28, 1.85], [0, .14, 0], '#b9b3a9', stone);
  parts.box([1.92, 1.35, 1.57], [0, .955, 0], '#aca69c', stone);
  parts.box([2.2, .17, 1.85], [0, 1.715, 0], '#b9b3a9', stone);
  for (const side of [-1, 1]) {
    parts.box([.4, .24, .7], [side * .27, base + .12, .17], cast, patina);
    parts.bar([side * .27, base + .15, .015], [side * .23, base + 1.52, 0], .18, cast, { end: .22, ...patina });
    parts.bar([side * .46, base + 3.02, -.04], [side * .51, base + 2.28, -.23], .14, cast, patina);
    parts.bar([side * .51, base + 2.28, -.23], [side * .12, base + 2.02, -.45], .12, cast, patina);
  }
  parts.add(new THREE.CylinderGeometry(.36, .57, 1.42, 10).scale(1, 1, .76), [0, base + 2.04, -.03], cast, patina);
  parts.ball([1.3, .68, .68], [0, base + 2.98, -.02], cast, patina);
  parts.ball([.39, .27, .23], [0, base + 2.01, -.46], cast, patina);
  parts.ball([.53, .72, .6], [0, base + 3.64, .03], cast, patina);
  parts.ball([.52, .21, .55], [0, base + 3.89, -.03], '#3b3b34', patina);
}

export function dosanGrave(parts) {
  const mound = new THREE.SphereGeometry(.5, 20, 8, 0, 2 * Math.PI, 0, Math.PI / 2).scale(5, 2.8, 3.45);
  parts.add(mound, [0, .12, 0], '#586e39', { rough: 1 });
  parts.box([2.4, .28, 1.08], [0, .14, 2.45], '#b2aca0', stone);
  parts.box([.82, .22, .57], [-2.85, .11, .95], '#aaa497', stone);
  parts.box([.46, 1.35, .24], [-2.85, .89, .95], '#a3a095', stone);
}

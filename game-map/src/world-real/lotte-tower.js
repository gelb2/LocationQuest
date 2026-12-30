// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { Parts } from './parts.js';
import { crowd } from './scenery.js';
import { drain } from './steps.js';

export const lotteKind = '잠실롯데';
const towerHeight = 555, towerFloors = 123, crownBase = 510;
const towerFaces = 48, glassSteps = 32;
const glass = { rough: .16, metal: .46 };
const steel = { rough: .32, metal: .62 };
// The mall's scaled silver-champagne metal cladding (photograph: Lotte World Mall from Seokchon Lake), not mirror glass.
const cladding = { rough: .38, metal: .5 };
const towerGlass = '#b3c3cf', crownMetal = '#acc2cf';

// GIS 11710-21902 gives the proportions and turn. The OSM outline w914963586
// gives the scale, and n12520558001 gives the position of the model.
const turn = Math.atan2(-2.310, 5.522);
const brush = Array.from({ length: towerFaces }, (_, i) => {
  const angle = i * 2 * Math.PI / towerFaces;
  const rounded = value => Math.sign(value) * Math.abs(value) ** .53;
  const x = 36 * rounded(Math.cos(angle)), z = 33.5 * rounded(Math.sin(angle));
  return [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
});

// Metres east and south of EPSG:5186 (209200, 546040). The parent outline
// is OSM w357630219. Subtract the two mapped wings to get Avenuel.
const mallWings = [
  { name: '에비뉴엘동', height: 60.55, floors: 10, tint: '#cdd0d2', ring: [
    [-97.4, 6.7], [-98, 4.8], [19.1, -45], [21.7, -38.8], [34.8, -44.4], [38, -36.8],
    [39, -37.2], [39.4, -32.7], [40.6, -28.5], [63.5, 24.3], [65.7, 28.2], [69, 31.4],
    [67.6, 31.9], [70.5, 38.8], [59.8, 43.4], [53.6, 30], [49.5, 23.1], [42.6, 13.2],
    [35.7, 6.4], [28.3, 1.4], [24.6, -.2], [20.4, -1.2], [15.7, -1.6], [8.5, -1.3],
    [2.1, -.4], [-7.5, 2.2], [-17.5, 5.9], [-28.9, 11], [-37.8, 16.1], [-44.4, 21.1],
    [-49.6, 25.6], [-53.2, 29.7], [-56.5, 34.4], [-42.7, 42.8], [-37.2, 47.3], [-32, 52.3],
    [-27.3, 57.6], [-23.7, 62.7], [-19.1, 70.5], [-16.3, 76.7], [-21, 68.6], [-26.9, 61.7],
    [-33.4, 55.6], [-39.9, 51], [-46.9, 47.4], [-53.1, 44.9], [-61.1, 42.8], [-67.2, 41.8],
    [-73.5, 41.5], [-81.9, 42], [-90.4, 44.2], [-103.3, 15.3], [-102.8, 14], [-105.6, 10.5],
  ] },
  { name: '엔터테인먼트동', height: 78, floors: 12, tint: '#d3d0c8', ring: [
    [39.7, -41.8], [40.8, -45.5], [42.9, -48.8], [45.9, -52.3], [49.6, -55.3], [55.9, -59.3],
    [63.1, -62.7], [70.9, -65.8], [78.3, -68.2], [83.3, -69.4], [87.5, -69.7], [91.6, -69.1],
    [96.3, -67.5], [101.2, -64.5], [104.7, -61.1], [108.1, -54.7], [112.2, -46.4], [126.9, -12.6],
    [125.7, -11.8], [129.2, -3.3], [130.2, .1], [130.6, 3.7], [130.4, 6.3], [131.4, 7.8],
    [130.1, 11.8], [128.4, 15.5], [121.5, 22], [113.4, 26.8], [104.9, 30.8], [95.5, 34.3],
    [86.5, 36.5], [78.8, 36.3], [72.4, 33.7], [69, 31.4], [65.7, 28.2], [63.5, 24.3],
    [40.6, -28.5], [39.4, -32.7], [39, -37.2],
  ] },
  { name: '캐주얼동', height: 76.25, floors: 12, tint: '#c9ced1', arch: true, ring: [
    [60.6, 46.9], [60.5, 49.4], [59.5, 51.7], [57.1, 53.8], [53.2, 56.3], [19.8, 70.6],
    [11.3, 73.7], [-2.5, 77.8], [-14.2, 81.9], [-19.1, 70.5], [-23.7, 62.7], [-27.3, 57.6],
    [-32, 52.3], [-37.2, 47.3], [-42.7, 42.8], [-56.5, 34.4], [-53.2, 29.7], [-49.6, 25.6],
    [-44.4, 21.1], [-37.8, 16.1], [-28.9, 11], [-17.5, 5.9], [-7.5, 2.2], [2.1, -.4],
    [8.5, -1.3], [15.7, -1.6], [20.4, -1.2], [24.6, -.2], [28.3, 1.4], [31.9, 3.6],
    [35.7, 6.4], [42.6, 13.2], [49.5, 23.1], [53.6, 30], [59.8, 43.4],
  ] },
];

function insideRing(ring, x, z) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
  }
  return hit;
}

export function lottePlan(plan, buildings, { anchor }) {
  const isTower = plan.thing === '월드타워동';
  // The records hold the complex as many small parts (a 192 m box on one lot, gates, a flat slab under the tower) under several keys.
  // Everything that stands on the ground of the model gives way to it.
  const [e, s] = anchor, shift = [209200 - 210240 - e, 551040 - 546040 - s];
  const stands = ([x, z]) => isTower ? Math.hypot(x - plan.point[0], z - plan.point[1]) < 46
    : mallWings.some(({ ring }) => insideRing(ring, x - shift[0], z - shift[1]));
  const shells = buildings.filter(item => item.ring && stands(item.point)).map(({ id }) => ({
    id, baseY: plan.floor, heightM: isTower ? towerHeight : 78,
  }));
  // The cream block in front of the tower (OSM way 357630220, 61 m) is its own building; the photographs show it as white cladding.
  const round = isTower ? undefined : buildings.find(item => ['osm/way/357630220', 'ngii/B0010000000RHJMVK'].includes(item.sourceId));
  if (round) shells.push({ id: round.id, baseY: round.baseY ?? plan.floor, heightM: round.heightM });
  return { ...plan, anchor, isTower, shells, round };
}

/** An outward-facing wall with shared vertices around each ring. */
function wall(parts, rings, tint, finish) {
  const geometry = new THREE.BufferGeometry();
  const sides = rings[0].length, indices = [];
  for (let row = 1; row < rings.length; row++) {
    for (let i = 0; i < sides; i++) {
      const bottom = (row - 1) * sides, next = (i + 1) % sides;
      indices.push(bottom + i, bottom + sides + i, bottom + sides + next,
        bottom + i, bottom + sides + next, bottom + next);
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(rings.flat(2), 3));
  geometry.setIndex(indices).computeVertexNormals();
  parts.add(geometry, undefined, tint, finish);
}

function roof(parts, ring, tint) {
  const outline = ring.map(([x, , z]) => new THREE.Vector2(x, z));
  const vertices = THREE.ShapeUtils.triangulateShape(outline, []).flatMap(([a, b, c]) => [...ring[a], ...ring[c], ...ring[b]]);
  parts.flat(vertices, tint, { rough: .48, metal: .3 });
}

const mix = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);
const scaleAt = y => 1 - .84 * (Math.max(0, y) / towerHeight) ** 1.42;
function brushRing(y, extra = 0) {
  const scale = scaleAt(y) + extra;
  return brush.map(([x, z]) => [x * scale, y, z * scale]);
}

function towerBody(parts, glassRings) {
  wall(parts, [brushRing(-1.5), ...glassRings], towerGlass, glass);
  roof(parts, glassRings.at(-1), '#455a69');
  const tiers = [crownBase, 526, 541, 554.4].map(y => brushRing(y, .01));
  const step = 3;
  for (let tier = 1; tier < tiers.length; tier++) {
    const bottom = tiers[tier - 1], top = tiers[tier];
    for (let i = 0; i < towerFaces; i += step) {
      const next = (i + step) % towerFaces;
      parts.bar(bottom[i], top[next], .38, crownMetal, { sides: 6, ...steel });
      parts.bar(bottom[next], top[i], .38, crownMetal, { sides: 6, ...steel });
      parts.bar(bottom[i], bottom[next], .29, crownMetal, { sides: 6, ...steel });
    }
  }
  wall(parts, [tiers.at(-1), brushRing(towerHeight, .01)], crownMetal, steel);
}

function quad(vertices, a, b, c, d) {
  vertices.push(...a, ...d, ...c, ...a, ...c, ...b);
}

function towerFacade(rings, lights) {
  const vertices = [];
  const storey = towerHeight / towerFloors;
  const count = lights ? Math.floor(crownBase / storey) : glassSteps;
  const offset = lights ? 1.004 : 1.006;
  const at = (i, y) => {
    const level = y * glassSteps / crownBase, row = Math.min(glassSteps - 1, Math.floor(level));
    const [x, , z] = mix(rings[row][i], rings[row + 1][i], level - row);
    return [x * offset, y, z * offset];
  };
  for (let side = 0; side < towerFaces; side++) {
    const next = (side + 1) % towerFaces;
    const start = lights ? .23 : 0, end = lights ? .9 : side % 12 === 0 ? .18 : .045;
    for (let row = 0; row < count; row++) {
      // Break the light at the mullions and leave groups of offices dark.
      if (lights && (row * 13 + side * 7 + Math.floor(row / 8) * side) % 19 >= 8) continue;
      const low = lights ? (row + 1) * storey - 1.35 : row * crownBase / glassSteps;
      const high = lights ? low + .95 : (row + 1) * crownBase / glassSteps;
      const a = at(side, low), b = at(next, low), c = at(next, high), d = at(side, high);
      quad(vertices, mix(a, b, start), mix(a, b, end), mix(d, c, end), mix(d, c, start));
    }
  }
  return new Parts().flat(vertices, lights ? '#52687a' : '#d3dde2', lights ? { ...glass, glow: -.5 } : steel).build({ compact: true });
}

function mallWing(parts, { ring, height, floors, tint, finish = cladding, arch }, shift, ground, floor) {
  const outline = ring.map(([x, z]) => [x + shift[0], z + shift[1]]);
  const middle = new THREE.Box2().setFromPoints(outline.map(point => new THREE.Vector2(...point))).getCenter(new THREE.Vector2());
  const base = ground(middle.x, middle.y) - floor;
  const at = (y, scale = 1) => outline.map(([x, z]) => [
    middle.x + (x - middle.x) * scale, base + y, middle.y + (z - middle.y) * scale,
  ]);
  const top = at(height, .965);
  if (arch) {
    // The mall's lower front is gold-copper cladding under the silver scales (photograph: Lotte World Mall from Seokchon Lake).
    wall(parts, [at(-1.5), at(4, .992), at(height * .5, .99)], '#c7a67b', cladding);
    wall(parts, [at(height * .5, .99), at(height - 3), top], tint, finish);
  } else wall(parts, [at(-1.5), at(4, .992), at(height - 3), top], tint, finish);
  roof(parts, top, '#58636a');
  for (let level = 1; level < floors; level++) {
    const y = height * level / floors;
    wall(parts, [at(y - .38, 1.004), at(y, 1.004)], '#aeb9bd', steel);
  }
  if (arch) mallArch(parts, outline, middle, base, height);
}

/** The south front of the mall: a rounded silver vault over the roof and a half-round glass window in the wall below it. */
function mallArch(parts, outline, middle, base, height) {
  let best;
  for (let i = 0; i < outline.length; i++) {
    const [ax, az] = outline[i], [bx, bz] = outline[(i + 1) % outline.length], length = Math.hypot(bx - ax, bz - az);
    if (length < 30) continue;
    let nx = bz - az, nz = ax - bx;
    const norm = Math.hypot(nx, nz); nx /= norm; nz /= norm;
    if (((ax + bx) / 2 - middle.x) * nx + ((az + bz) / 2 - middle.y) * nz < 0) { nx = -nx; nz = -nz; }
    if (!best || nz > best.nz) best = { ax, az, bx, bz, nx, nz, length };
  }
  if (!best) return;
  const { ax, az, bx, bz, nx, nz, length } = best, mx = (ax + bx) / 2, mz = (az + bz) / 2, dx = (bx - ax) / length, dz = (bz - az) / length;
  const radius = Math.min(18, length * .45), wide = Math.min(length, 60);
  const rows = Array.from({ length: 9 }, (_, k) => {
    const angle = Math.PI * k / 8;
    return Array.from({ length: 13 }, (_, j) => {
      const t = (j / 12 - .5) * wide, across = radius * (Math.cos(angle) - .9);
      return [mx + dx * t + nx * across, base + height - 4 + radius * Math.sin(angle) * .55, mz + dz * t + nz * across];
    });
  });
  parts.skin(rows, '#d3d6d8', cladding);
  parts.skin(rows.toReversed(), '#d3d6d8', cladding);
  // Measured on the morning photograph across the lake (towers' base width 72 m as the scale): a tall glass atrium with an arched top at the
  // west end of the front (24 m wide, about 40 m high), a small half-round window high on the vault (14 m across) a little east of the middle.
  const west = -Math.sign(dx || 1), place = (shape, along, y) => {
    const geometry = new THREE.ShapeGeometry(shape, 24);
    geometry.rotateY(Math.atan2(nx, nz)).translate(mx + dx * west * along + nx * 1.2, base + y, mz + dz * west * along + nz * 1.2);
    parts.add(geometry, undefined, '#6c97a8', glass);
  };
  const atrium = new THREE.Shape(), aw = Math.min(24, length * .35), ah = Math.min(30, height * .4);
  atrium.moveTo(-aw / 2, 0); atrium.lineTo(aw / 2, 0); atrium.lineTo(aw / 2, ah); atrium.absarc(0, ah, aw / 2, 0, Math.PI, false); atrium.lineTo(-aw / 2, 0);
  place(atrium, length * .24, 3);
  const small = new THREE.Shape(); small.absarc(0, 0, 7, 0, Math.PI, false); small.lineTo(7, 0);
  place(small, -length * .06, height * .62);
}

export const assembleLotte = (...args) => drain(lotteSteps(...args));

export function* lotteSteps(group, plan, ground, material) {
  const [x, z] = plan.point;
  if (plan.isTower) {
    const parts = new Parts();
    const rings = Array.from({ length: glassSteps + 1 }, (_, i) => brushRing(i * crownBase / glassSteps));
    towerBody(parts, rings);
    yield;
    addBuilding(group, parts.build({ compact: true }), material, plan.name, x, plan.floor, z);
    yield;
    addBuilding(group, towerFacade(rings, true), material, '롯데월드타워 창', x, plan.floor, z, false);
    yield;
    const matrices = [new THREE.Matrix4().makeTranslation(x, plan.floor, z)];
    crowd(group, () => towerFacade(rings, false), material, matrices, { range: [0, drawRules().landmark.end.m], cast: false });
  } else {
    const [e, s] = plan.anchor;
    const shift = [209200 - 210240 - e, 551040 - 546040 - s];
    for (const wing of mallWings) {
      const body = new Parts();
      mallWing(body, wing, shift, ground, plan.floor);
      addBuilding(group, body.build({ compact: true }), material, wing.name, 0, plan.floor, 0);
      yield;
    }
    if (plan.round) {
      const { ring, heightM, baseY } = plan.round, body = new Parts();
      const middle = ring.reduce((sum, [px, pz]) => [sum[0] + px / ring.length, sum[1] + pz / ring.length], [0, 0]);
      const floorAt = ground(middle[0], middle[1]) - plan.floor, h = heightM, open = ring[0][0] === ring.at(-1)[0] && ring[0][1] === ring.at(-1)[1] ? ring.slice(0, -1) : ring;
      const at = y => open.map(([px, pz]) => [px, floorAt + y, pz]);
      wall(body, [at(-1.5), at(4), at(h - 1.2), at(h)], '#e8e3d6', cladding);
      roof(body, at(h), '#9a9a94');
      // The photograph from Seokchon Lake shows dark glass bands between white floors.
      const out = k => y => at(y).map(([px, py, pz]) => [middle[0] + (px - middle[0]) * k, py, middle[1] + (pz - middle[1]) * k]), band = out(1.003);
      for (let level = 2; level < Math.round(h / 5); level++) wall(body, [band(level * 5), band(level * 5 + 2.6)], '#3d4d58', glass);
      addBuilding(group, body.build({ compact: true }), material, '원통동', 0, plan.floor, 0);
    }
  }
}

function addBuilding(group, geometry, material, name, x, y, z, cast = true) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
}

// 정본: [홍대 건물 외관](../../../../design/landmarks/HONGDAE-CANON.md)
// 건물 외관을 부위별 정본 표(hongdae/buildings.js)대로 세운다. 외곽은 GIS건물통합정보의 외곽 그대로이고,
// 벽은 기둥·층 띠·창틀처럼 길게 이어지는 부재로 짜서 상자 하나를 그대로 세우지 않는다.
import * as THREE from 'three';
import { triangulate } from '../geometry.js';
import { chiseled, seeded } from '../mesh-utils.js';

const unit = new THREE.BoxGeometry(1, 1, 1), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), place = new THREE.Vector3();
export const finishes = {
  stone: { rough: .86 }, concrete: { rough: .91 }, brick: { rough: .93 }, render: { rough: .88 }, tile: { rough: .55 },
  metal: { rough: .42, metal: .62 }, paint: { rough: .5, metal: .25 }, glass: { rough: .12, metal: .55 }, dark: { rough: .3, metal: .4 },
};

/** Darker towards the foot over the parts added since `from`: the lowest `reach` metres above `base` (bakeVerticalAO's curve). */
function shade(parts, from, base, reach, bottom = .62) {
  for (let i = from; i < parts.position.length / 3; i++) {
    const ao = bottom + (1 - bottom) * Math.pow(Math.min(1, Math.max(0, (parts.position[i * 3 + 1] - base) / reach)), .55);
    for (let k = 0; k < 3; k++) parts.color[i * 3 + k] *= ao;
  }
}

/** The edges of a ring with their outward normals. */
export function edgesOf(ring) {
  const area = THREE.ShapeUtils.area(ring.slice(0, -1).map(([x, z]) => new THREE.Vector2(x, z))) > 0;
  return ring.slice(1).map(([bx, bz], n) => {
    const [ax, az] = ring[n], dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz), tx = dx / length, tz = dz / length;
    return { a: [ax, az], b: [bx, bz], length, tx, tz, nx: area ? tz : -tz, nz: area ? -tx : tx };
  }).filter(edge => edge.length > .1);
}

/** The edge that best faces a compass bearing (0 north, 90 east). */
export function frontEdge(edges, bearing) {
  const angle = bearing * Math.PI / 180, facing = edge => Math.max(0, edge.nx * Math.sin(angle) - edge.nz * Math.cos(angle)) ** 4 * edge.length;
  return edges.reduce((best, edge) => facing(edge) > facing(best) ? edge : best);
}

/** A point on an edge: `along` it, `out` from the wall, at height `y`. */
export const onEdge = ({ a, tx, tz, nx, nz }, along, out, y) => [a[0] + tx * along + nx * out, y, a[1] + tz * along + nz * out];

/** A block on an edge's frame: width along the edge, height, depth out of the wall. 12 triangles. */
export function member(parts, edge, along, out, y, [width, height, depth], hex, finish) {
  if (width <= 0 || height <= 0 || depth <= 0) return;
  turn.setFromAxisAngle(up, Math.atan2(-edge.tz, edge.tx));
  const matrix = new THREE.Matrix4().compose(place.set(...onEdge(edge, along, out, y)), turn, size.set(width, height, depth));
  parts.add(unit, matrix, hex, finish);
}

/** A worn stone or concrete block (mesh-utils `chiseled`) on an edge's frame; Parts.add multiplies its baked foot shade. */
export function block(parts, edge, along, out, y, [width, height, depth], hex, finish, seed = 1) {
  turn.setFromAxisAngle(up, Math.atan2(-edge.tz, edge.tx));
  const geometry = chiseled(width, height, depth, seed);
  parts.add(geometry, new THREE.Matrix4().compose(place.set(...onEdge(edge, along, out, y)), turn, size.set(1, 1, 1)), hex, finish);
  geometry.dispose();
}

/** A flat pane just in front of the wall: a window, a sign face. */
export function pane(parts, edge, along, out, y, width, height, hex, finish) {
  const corners = [[-width / 2, -height / 2], [width / 2, -height / 2], [width / 2, height / 2], [-width / 2, height / 2]].map(([u, v]) => onEdge(edge, along + u, out, y + v));
  const [a, b, c, d] = corners, outward = edge.tx * edge.nz - edge.tz * edge.nx > 0;
  parts.flat((outward ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat(), hex, finish);
}

/** Walls between two heights along a ring, and its roof. */
export function shell(parts, ring, bottom, top, wall, roof, wallFinish = finishes.render, roofFinish = finishes.concrete) {
  const sides = edgesOf(ring).flatMap(({ a: [ax, az], b: [bx, bz] }) => {
    const a = [ax, bottom(ax, az), az], b = [bx, bottom(bx, bz), bz], c = [bx, top(bx, bz), bz], d = [ax, top(ax, az), az];
    return [a, b, c, a, c, d].flat();
  });
  parts.flat(sides, wall, { ...wallFinish });
  // Each wall shows its front whichever way the ring turns: the parts material draws both sides.
  const { points, faces } = triangulate({ ring, holes: [] });
  parts.flat(faces.flatMap(face => face.toReversed().flatMap(at => [points[at].x, top(points[at].x, points[at].y), points[at].y])), roof, roofFinish);
}

/**
 * One volume of a building after its table. `volume` holds the ring, the base height `y` and the top `h` above it.
 * The table gives the storeys, the grid of the facade and the finishes:
 *   glass       colour of the glazing behind the grid, and `lit` the share of windows lit at night
 *   grid        { bay, pier, pierDepth, sill, spandrelDepth } — pier width and spandrel height in metres
 *   kind        'punched' (piers and spandrels), 'ribbon' (spandrels and thin mullions), 'curtain' (thin mullions and transoms)
 *   plinth      { h, color } stone base; ground { h, glass, frame } the shop front of the first storey
 *   parapet     { h, color } coping; top [{ at: [u, v], size: [w, h, d], color }] plant rooms on the roof
 *   bands       [{ y, h, color, depth }] continuous bands, `walls` lists edge indices drawn plain (party walls)
 */
export function facadeVolume(parts, volume, ground, table, seed = 1) {
  const { ring, y, h } = volume, edges = edgesOf(ring), random = seeded(seed), from = parts.position.length / 3;
  const foot = (x, z) => Math.min(y - .15, ground(x, z)), plinth = table.plinth ?? { h: 0 }, groundFloor = table.ground ?? { h: 0 };
  const parapet = table.parapet ?? { h: .9, color: table.wall }, top = y + h, body = top - parapet.h;
  const floors = Math.max(1, table.floors ?? Math.round(h / 3.4)), upper = Math.max(1, floors - (groundFloor.h ? 1 : 0)), start = y + (groundFloor.h || plinth.h || 0);
  const storey = (body - start) / upper, grid = { bay: 3.2, pier: .55, pierDepth: .32, sill: .9, spandrelDepth: .26, ...table.grid };
  shell(parts, ring, foot, () => top, table.glass, table.roof ?? '#8a8f8c', finishes.glass, table.roofFinish ?? finishes.concrete);
  const wallFinish = finishes[table.finish ?? 'render'];
  const front = table.frontKind && frontEdge(edges, table.facing ?? 0);
  for (const [index, edge] of edges.entries()) {
    const plain = table.walls?.includes(index) || edge.length < 2.4;
    const kind = edge === front ? table.frontKind : table.kind;
    if (plain) { member(parts, edge, edge.length / 2, .02, (y + top) / 2, [edge.length, top - y, .1], table.wall, wallFinish); continue; }
    const bays = Math.max(1, Math.round(edge.length / grid.bay)), width = edge.length / bays;
    // Piers and spandrels run the whole edge and storey: the windows are what they leave open.
    if (kind === 'blank') {
      // A stone wall without windows: horizontal joints every `joint` metres.
      member(parts, edge, edge.length / 2, .06, (y + top) / 2, [edge.length, top - y, .12], table.wall, wallFinish);
      for (let rise = y + (table.joint ?? 1.2); rise < top - .3; rise += table.joint ?? 1.2) member(parts, edge, edge.length / 2, .125, rise, [edge.length, .035, .01], table.jointColor ?? '#6f6559', wallFinish);
      member(parts, edge, edge.length / 2, .12, top - .09, [edge.length + .24, .18, .5], parapet.color ?? table.wall, finishes.concrete);
      continue;
    }
    if (kind !== 'curtain') for (let i = 0; i <= bays; i++) {
      const pier = i % bays === 0 ? grid.pier * 1.4 : kind === 'ribbon' ? .08 : grid.pier;
      member(parts, edge, Math.min(edge.length - pier / 2, Math.max(pier / 2, i * width)), grid.pierDepth / 2, (start + body) / 2, [pier, body - start, grid.pierDepth], table.wall, wallFinish);
    }
    for (let row = 0; row <= upper; row++) {
      const level = start + row * storey, band = row === upper ? .35 : kind === 'curtain' ? .12 : grid.sill;
      const depth = kind === 'curtain' ? .1 : grid.spandrelDepth;
      member(parts, edge, edge.length / 2, depth / 2, level + (row === upper ? -band / 2 : band / 2 - (row ? .05 : 0)), [edge.length, band, depth], kind === 'curtain' ? table.mullion ?? '#5d666b' : table.wall, kind === 'curtain' ? finishes.metal : wallFinish);
    }
    if (kind === 'curtain') for (let i = 0; i <= bays; i++) member(parts, edge, Math.min(edge.length - .06, Math.max(.06, i * width)), .09, (start + body) / 2, [.12, body - start, .18], table.mullion ?? '#5d666b', finishes.metal);
    // A pane for each window, some lit at dusk.
    for (let row = 0; row < upper; row++) for (let bay = 0; bay < bays; bay++) {
      const low = start + row * storey + (kind === 'curtain' ? .06 : grid.sill), high = start + (row + 1) * storey - (kind === 'curtain' ? .06 : .12);
      const lit = random() < (table.lit ?? (kind === 'curtain' ? .25 : .45));
      pane(parts, edge, (bay + .5) * width, .015, (low + high) / 2, width - .1, high - low, lit ? table.litGlass ?? table.glass : table.glass, { ...finishes.glass, glow: lit ? .3 + random() * .3 : 0 });
    }
    for (const band of table.bands ?? []) member(parts, edge, edge.length / 2, (band.depth ?? .3) / 2, y + band.y, [edge.length + .2, band.h, band.depth ?? .3], band.color, finishes[band.finish ?? 'stone']);
    if (groundFloor.h) {
      const mullions = Math.max(1, Math.round(edge.length / (groundFloor.bay ?? 2.4)));
      pane(parts, edge, edge.length / 2, .03, y + groundFloor.h * .45, edge.length - .5, groundFloor.h * .86, groundFloor.glass ?? '#3c4c52', { ...finishes.glass, glow: .4 });
      for (let i = 0; i <= mullions; i++) member(parts, edge, Math.min(edge.length - .05, Math.max(.05, i * edge.length / mullions)), .06, y + groundFloor.h / 2, [.09, groundFloor.h, .12], groundFloor.frame ?? '#3a3f42', finishes.metal);
      member(parts, edge, edge.length / 2, .2, y + groundFloor.h - .25, [edge.length, .5, .4], table.wall, wallFinish);
    }
    if (plinth.h) for (let i = 0, count = Math.ceil(edge.length / 1.8); i < count; i++) {
      const piece = edge.length / count;
      block(parts, edge, (i + .5) * piece, .17, y + plinth.h / 2 - .15, [piece - .015, plinth.h + .3, .34], plinth.color, finishes.stone, seed + index * 31 + i);
    }
    member(parts, edge, edge.length / 2, .12, top - .09, [edge.length + .24, .18, .5], parapet.color ?? table.wall, finishes.concrete);
  }
  // Plant rooms and stair heads on the roof, placed in the ring's own box.
  const xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z), box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  for (const item of table.top ?? []) {
    const [u, v] = item.at, [w, height, d] = item.size, x = box[0] + (box[2] - box[0]) * u, z = box[1] + (box[3] - box[1]) * v;
    const roofEdge = { a: [x, z], tx: 1, tz: 0, nx: 0, nz: 1, length: 0 };
    block(parts, roofEdge, 0, 0, top + height / 2 - .05, [w, height, d], item.color ?? '#9c9f9a', finishes.concrete, seed + 7);
  }
  shade(parts, from, y, 5, .58);
}

/** The flat roof of a ring at a height. */
export const level = y => () => y;

/** A hipped roof over a ring: eaves `over` metres out at `y`, rising `rise` to a ridge band `ridge` of the ring's size. */
export function hippedRoof(parts, ring, y, rise, color, { over = .6, ridge = .35, fascia = '#e8e4da' } = {}) {
  const points = ring.slice(0, -1), cx = points.reduce((sum, [x]) => sum + x, 0) / points.length, cz = points.reduce((sum, [, z]) => sum + z, 0) / points.length;
  const outer = points.map(([x, z]) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1; return [x + dx / d * over, y, z + dz / d * over]; });
  const inner = points.map(([x, z]) => [cx + (x - cx) * ridge, y + rise, cz + (z - cz) * ridge]);
  parts.skin([[...outer, outer[0]], [...inner, inner[0]]], color, finishes.tile);
  const { points: flat, faces } = triangulate({ ring: [...inner.map(([x, , z]) => [x, z]), [inner[0][0], inner[0][2]]], holes: [] });
  parts.flat(faces.flatMap(face => face.flatMap(at => [flat[at].x, y + rise, flat[at].y])), color, finishes.tile);
  for (let i = 0; i < outer.length; i++) {
    const a = outer[i], b = outer[(i + 1) % outer.length], length = Math.hypot(b[0] - a[0], b[2] - a[2]), edge = { a: [a[0], a[2]], tx: (b[0] - a[0]) / length, tz: (b[2] - a[2]) / length, nx: 0, nz: 0, length };
    member(parts, edge, length / 2, 0, y - .1, [length, .22, .08], fascia, finishes.paint);
  }
}

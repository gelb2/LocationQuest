// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { triangulate } from './geometry.js';

export const hongdaeGateKind = '홍대정문';
export const hongdaeFixtureKind = '홍대시설';

const concrete = { rough: .91 };
const glass = { rough: .27, metal: .33 };
const steel = { rough: .55, metal: .46 };
const level = y => () => y;

// The GIS register identifies the shell. The OSM building parts locate the raised span and its wings.
const hongmunParts = [
  { bottom: 0, top: 45, floors: 10, ring: [ // w1252834300
      [126.9243492, 37.5522577], [126.9245027, 37.5521514], [126.9245546, 37.5521949],
      [126.9244748, 37.5522536], [126.9244391, 37.5522799], [126.9244031, 37.5523051],
      [126.9243492, 37.5522577],
  ] },
  { bottom: 0, top: 45, floors: 10, ring: [ // w1252834301
      [126.9247527, 37.5526158], [126.9248274, 37.5525576], [126.9249021, 37.5524993],
      [126.9249302, 37.5525191], [126.9250891, 37.55266], [126.9252554, 37.5527838],
      [126.9251059, 37.5529004], [126.9247869, 37.5526434], [126.9247527, 37.5526158],
  ] },
  { bottom: 20, top: 45, floors: 4, ring: [ // w1252834302
      [126.9249021, 37.5524993], [126.9248889, 37.5524881], [126.9248371, 37.552444],
      [126.9248115, 37.5524223], [126.9247687, 37.5523838], [126.9247464, 37.5523641],
      [126.9245546, 37.5521949], [126.9244748, 37.5522536], [126.9244391, 37.5522799],
      [126.9244031, 37.5523051], [126.9245914, 37.5524724], [126.9246168, 37.5524951],
      [126.9246725, 37.5525225], [126.9246763, 37.5525479], [126.9247351, 37.5526002],
      [126.9247527, 37.5526158], [126.9248274, 37.5525576], [126.9249021, 37.5524993],
  ] },
  { bottom: 0, floors: 16, ring: [ // w168370555
      [126.9249302, 37.5525191], [126.9249444, 37.5525087], [126.924914, 37.552484],
      [126.9249378, 37.5524674], [126.9251878, 37.5522939], [126.9252096, 37.5523152],
      [126.9252301, 37.5523352], [126.9253129, 37.5522796], [126.9254485, 37.5524203],
      [126.9253712, 37.5524699], [126.9254361, 37.5525409], [126.925456, 37.5525626],
      [126.9253039, 37.5526585], [126.9252151, 37.5525651], [126.9250891, 37.55266],
      [126.9249302, 37.5525191],
  ] },
];

export function drawHongmun(parts, [item], ground, local, _spec, { envelope, faces, panel }) {
  const y = item.baseY;
  for (const { ring, bottom, top = item.heightM, floors } of hongmunParts) {
    const shell = { ring: ring.map(([lon, lat]) => local(lon, lat)), holes: [] };
    const wallBottom = bottom ? level(y + bottom) : (x, z) => Math.min(y - .15, ground(x, z));
    envelope(parts, shell, wallBottom, level(y + top), '#b5b6ac', '#8d9692');
    if (bottom) {
      const { points, faces: triangles } = triangulate(shell);
      parts.flat(triangles.flatMap(face => face.flatMap(i => [points[i].x, y + bottom, points[i].y])), '#8c928c', concrete);
    }
    const storey = (top - bottom) / floors;
    for (const edge of faces(shell.ring).filter(({ length }) => length >= 3.5)) {
      hongmunWindows(parts, edge, y + bottom, floors, storey);
      if (bottom) panel(parts, edge, edge.length / 2, y + bottom + 1.3,
        edge.length, 1.1, '#c2c5bd', concrete);
    }
  }
}

function hongmunWindows(parts, { a, tx, tz, nx, nz, length }, base, floors, storey) {
  const bays = Math.round(length / 2.7), width = length / bays;
  const at = (along, y) => [a[0] + tx * along + nx * .026, y, a[1] + tz * along + nz * .026];
  const outward = tx * nz - tz * nx > 0;
  const windows = [];
  for (let row = 0; row < floors; row++) {
    const lower = base + (row + .31) * storey, upper = lower + storey * .53;
    for (let bay = 0; bay < bays; bay++) {
      const start = (bay + .07) * width, end = (bay + .93) * width;
      const a = at(start, lower), b = at(end, lower), c = at(end, upper), d = at(start, upper);
      for (const point of outward ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) windows.push(...point);
    }
  }
  parts.flat(windows, '#527275', glass);
}

// The photographed openings sit in the eastern and southern concrete faces.
export function drawSangsang(parts, [item], ground, _local, _spec, { envelope, faces, frontOf, foundation }) {
  const { baseY: y, heightM: h } = item, edges = faces(item.ring);
  const east = frontOf(edges, 90), south = frontOf(edges, 180);
  const openings = new Map([
    [east, [
      [[.10, .022], [.47, .022], [.51, .105], [.42, .18], [.29, .21], [.16, .16]],
      [[.09, .28], [.23, .24], [.49, .33], [.63, .50], [.72, .76], [.70, .91], [.57, .87], [.40, .67], [.23, .49]],
      [[.63, .14], [.88, .20], [.93, .35], [.87, .51], [.77, .42]],
    ]],
    [south, [
      [[.10, .13], [.20, .09], [.40, .13], [.46, .24], [.38, .37], [.25, .35], [.12, .25]],
      [[.30, .49], [.53, .38], [.79, .46], [.90, .58], [.89, .70], [.74, .75], [.53, .72], [.36, .62]],
      [[.63, .82], [.80, .77], [.92, .82], [.90, .94], [.77, .96]],
    ]],
  ]);
  const foot = foundation(item, ground);
  envelope(parts, item, foot, level(y + h), '#999a95', '#818680',
    ({ a: [x, z] }) => [...openings.keys()].some(({ a }) => a[0] === x && a[1] === z));
  for (const [edge, profiles] of openings) drawConcreteFace(parts, edge, profiles, y, h, foot);
}

function drawConcreteFace(parts, edge, profiles, y, height, bottom) {
  const { a, b, tx, tz, nx, nz, length } = edge;
  const left = tx * nz - tz * nx > 0 ? a : b;
  const right = left === a ? b : a;
  const across = [(right[0] - left[0]) / length, (right[1] - left[1]) / length];
  const matrix = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(across[0], 0, across[1]), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz),
  ).setPosition(left[0], y, left[1]);

  const curve = knots => {
    const path = new THREE.Path();
    const points = knots.map(([x, rise]) => new THREE.Vector2(x * length, rise * height));
    const middle = (a, b) => a.clone().lerp(b, .5);
    path.moveTo(...middle(points.at(-1), points[0]));
    points.forEach((point, i) => path.quadraticCurveTo(...point, ...middle(point, points[(i + 1) % points.length])));
    path.closePath();
    return path;
  };
  const wall = new THREE.Shape();
  wall.moveTo(0, bottom(...left) - y);
  wall.lineTo(length, bottom(...right) - y);
  wall.lineTo(length, height);
  wall.lineTo(0, height);
  wall.closePath();
  wall.holes = profiles.map(curve);

  const recess = .52;
  const skin = new THREE.ExtrudeGeometry(wall, { depth: recess, bevelEnabled: false, curveSegments: 4 });
  parts.add(skin.translate(0, 0, -recess), matrix, '#a4a39c', concrete);
  skin.dispose();
  for (const [index, path] of wall.holes.entries()) {
    const outline = path.getPoints(4);
    const panel = new THREE.Shape(outline);
    const pane = new THREE.ShapeGeometry(panel);
    parts.add(pane.translate(0, 0, -recess), matrix, index === 0 ? '#34474a' : '#557176', glass);
    pane.dispose();
    if (index !== 1) continue;
    const low = Math.min(...outline.map(point => point.y)), high = Math.max(...outline.map(point => point.y));
    for (let rise = low + .45; rise < high - .25; rise += .48) {
      const cuts = outline.slice(1).flatMap((point, i) => {
        const prev = outline[i];
        return (rise < point.y) !== (rise < prev.y) ? [prev.x + (point.x - prev.x) * (rise - prev.y) / (point.y - prev.y)] : [];
      }).sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2) {
        const [start, end] = cuts.slice(i, i + 2);
        if (end - start < .15) continue;
        const from = new THREE.Vector3(start + .03, rise, -.20).applyMatrix4(matrix);
        const to = new THREE.Vector3(end - .03, rise, -.20).applyMatrix4(matrix);
        parts.bar(from.toArray(), to.toArray(), .045, '#6b6f68', { sides: 4, ...steel });
      }
    }
  }
}

// OSM amenity=bench ways and the long side of the mapped bicycle-parking area.
const parkFixtures = {
  w605263231: [[126.9249092, 37.5592132], [126.9250392, 37.5590582]],
  w605263234: [[126.9247535, 37.5594086], [126.924621, 37.5595704]],
  w605263257: [[126.9240321, 37.5602329], [126.9241414, 37.5601024]],
  w605263258: [[126.9241699, 37.5600762], [126.9242507, 37.5599759]],
  w605263259: [[126.9242786, 37.5599444], [126.9243686, 37.5598361]],
  w605263260: [[126.9244036, 37.5597958], [126.9244987, 37.5596725]],
  w605545319: [[126.9241931, 37.5604123], [126.9243091, 37.5602642]],
  w605545321: [[126.9251952, 37.5588383], [126.9253783, 37.5586328]],
};

// The long edge of the plaza (OSM w1275296596) aligns the point-mapped table with the street.
const plazaEdge = [[126.9271572, 37.5565659], [126.9268144, 37.5565332]];

export function hongdaeFixturePlan(plan, local, ground) {
  const trace = parkFixtures[plan.thing];
  const [[ax, az], [bx, bz]] = (trace ?? plazaEdge).map(([lon, lat]) => local(lon, lat));
  const run = Math.hypot(bx - ax, bz - az);
  const axis = [(az - bz) / run, (bx - ax) / run];
  if (!trace) return { ...plan, axis };
  const point = [(ax + bx) / 2, (az + bz) / 2];
  const floor = ground(...point);
  const heightAt = along => ground(point[0] + along * axis[1], point[1] - along * axis[0]) - floor;
  return { ...plan, point, floor, axis, run, heightAt };
}

export function drawHongdaeFixture(parts, plan) {
  if (plan.thing === 'w605545321') drawBikeRack(parts, plan);
  else if (plan.run) drawParkBench(parts, plan);
  else drawPicnicTable(parts);
}

function drawParkBench(parts, { run, heightAt, thing }) {
  const segments = Math.ceil(run / 2.4), width = run / segments;
  for (let i = 0; i < segments; i++) {
    const x = -run / 2 + (i + .5) * width, y = heightAt(x);
    const stone = thing === 'w605263231';
    parts.box([width - .025, .11, .48], [x, y + .42, 0], stone ? '#8f8c82' : '#7c6651', concrete);
    parts.box([stone ? width - .025 : .31, .44, .37], [x, y + .17, 0], '#7e817b', concrete);
  }
}

function drawBikeRack(parts, { run, heightAt }) {
  const slots = Math.floor(run / .86), spacing = run / slots, color = '#777f7c';
  for (let i = 0; i < slots; i++) {
    const x = -run / 2 + (i + .5) * spacing, y = heightAt(x);
    parts.bar([x, y, -.37], [x, y + .71, -.37], .035, color, steel);
    parts.bar([x, y + .71, -.37], [x, y + .71, .37], .035, color, steel);
    parts.bar([x, y + .71, .37], [x, y, .37], .035, color, steel);
  }
}

function drawPicnicTable(parts) {
  const wood = '#79644e';
  parts.box([1.68, .09, .74], [0, .73, 0], wood, concrete);
  for (const side of [-1, 1]) {
    parts.box([1.68, .08, .26], [0, .45, side * .57], wood, concrete);
    parts.box([.08, .08, 1.33], [side * .62, .39, 0], '#474948', steel);
    for (const end of [-1, 1]) {
      parts.bar([side * .62, 0, end * .49], [side * .62, .70, end * .24], .045, '#474948', { sides: 4, ...steel });
    }
  }
}

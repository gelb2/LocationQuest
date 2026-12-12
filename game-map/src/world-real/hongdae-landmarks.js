// 정본: [서울 랜드마크](../../../design/TERRAIN-DATA-CANON.md#도시)
import * as THREE from 'three';
import { triangulate } from './geometry.js';
import { chiseled, lofted } from './hongdae/mesh-utils.js';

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

// Colours and openings from the gate photographs (design/HONGDAE-EXTERIORS.md): salmon-pink stone, orange brick wings with
// square windows, a green ribbon of glass with thin sunshades along the raised span and the tower.
const hongmunLooks = [
  { wall: '#d98e6c', roof: '#a7735c', ribbon: false },
  { wall: '#d98e6c', roof: '#a7735c', ribbon: false },
  { wall: '#d7b59e', roof: '#b0937f', ribbon: true },
  { wall: '#d4b8a6', roof: '#ad9585', ribbon: true },
];

export function drawHongmun(parts, [item], ground, local, _spec, { envelope, faces, panel }) {
  const y = item.baseY;
  for (const [index, { ring, bottom, top = item.heightM, floors }] of hongmunParts.entries()) {
    const look = hongmunLooks[index], shell = { ring: ring.map(([lon, lat]) => local(lon, lat)), holes: [] };
    const wallBottom = bottom ? level(y + bottom) : (x, z) => Math.min(y - .15, ground(x, z));
    envelope(parts, shell, wallBottom, level(y + top), look.wall, look.roof);
    if (bottom) {
      const { points, faces: triangles } = triangulate(shell);
      parts.flat(triangles.flatMap(face => face.flatMap(i => [points[i].x, y + bottom, points[i].y])), '#8c7b70', concrete);
    }
    const storey = (top - bottom) / floors;
    for (const edge of faces(shell.ring).filter(({ length }) => length >= 3.5)) {
      if (look.ribbon) hongmunRibbon(parts, edge, y + bottom, floors, storey, look.wall);
      else hongmunWindows(parts, edge, y + bottom, floors, storey);
      if (bottom) panel(parts, edge, edge.length / 2, y + bottom + 1.3, edge.length, 1.1, look.wall, concrete);
    }
  }
}

function hongmunRibbon(parts, { a, tx, tz, nx, nz, length }, base, floors, storey, wall) {
  const at = (along, rise, out) => [a[0] + tx * along + nx * out, rise, a[1] + tz * along + nz * out];
  const angle = Math.atan2(-tz, tx);
  for (let row = 0; row < floors; row++) {
    const low = base + row * storey;
    parts.box([length, storey * .5, .05], at(length / 2, low + storey * .62, .03), '#4f857c', { ...glass, glow: -.4 * (row % 3 === 1), turn: [0, angle, 0] });
    // The sunshade over each ribbon and the stone band below it.
    parts.box([length, .08, .7], at(length / 2, low + storey * .9, .35), '#e6dccf', { rough: .5, metal: .3, turn: [0, angle, 0] });
    parts.box([length, storey * .32, .12], at(length / 2, low + storey * .2, .06), wall, { ...concrete, turn: [0, angle, 0] });
  }
  for (let along = 1.8; along < length - .5; along += 1.8) parts.box([.06, floors * storey, .1], at(along, base + floors * storey / 2, .08), '#3f5c57', { ...steel, turn: [0, angle, 0] });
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
  parts.flat(windows, '#3f5d5c', glass);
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

// Street landmarks placed on a recorded point (geodata/cities/seoul/landmarks.json) whose long side runs along a bearing:
// the street (양화로, 어울마당로) or the park edge they stand beside. Sizes are display values from photographs (HONGDAE-EXTERIORS.md).
const streetSites = { 출구9: 55, 출구1: 55, 버스킹존: 50, 숲길표지: 40 };

export function hongdaeFixturePlan(plan, local, ground) {
  if (Object.hasOwn(streetSites, plan.thing)) {
    const angle = streetSites[plan.thing] * Math.PI / 180, along = [Math.sin(angle), -Math.cos(angle)];
    return { ...plan, axis: [-along[1], along[0]] };
  }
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
  if (plan.thing === '출구9' || plan.thing === '출구1') drawStationExit(parts, plan.thing === '출구9' ? 10 : 12, plan.thing === '출구9' ? 4.5 : 4);
  else if (plan.thing === '버스킹존') drawBuskingStage(parts);
  else if (plan.thing === '숲길표지') drawForestSign(parts);
  else if (plan.thing === 'w605545321') drawBikeRack(parts, plan);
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

const stone = { rough: .86 }, metal = { rough: .4, metal: .6 };

/** A block with worn edges (mesh-utils `chiseled`), its foot darker. */
function stoneBlock(parts, size, at, hex, seed) {
  const geometry = chiseled(...size, seed), from = parts.position.length / 3, ao = geometry.attributes.color.array;
  parts.add(geometry, at, hex, stone);
  for (let i = 0; i < ao.length / 3; i++) for (let k = 0; k < 3; k++) parts.color[(from + i) * 3 + k] *= ao[i * 3];
  geometry.dispose();
}

/** 홍대입구역 9번·1번 출구: stairs down between stone balustrades with a glass windscreen, thin columns and a flat roof with the number band. */
function drawStationExit(parts, length, width) {
  parts.box([length - .6, .3, width - .9], [0, -.2, 0], '#202224', { rough: .9 });
  for (const side of [-1, 1]) {
    for (let i = 0, count = Math.ceil(length / 1.6); i < count; i++) stoneBlock(parts, [length / count - .02, .95, .32], [-length / 2 + (i + .5) * length / count, .47, side * (width / 2 - .16)], '#a5a49c', 11 + i + side * 7);
    parts.box([length - .2, 1.1, .03], [0, 1.5, side * (width / 2 - .16)], '#9fc3c8', { rough: .08, metal: .5 });
    for (let x = -length / 2 + .3; x <= length / 2 - .2; x += length / 4) parts.bar([x, .95, side * (width / 2 - .2)], [x, 3.2, side * (width / 2 - .2)], .06, '#4d5357', { sides: 8, ...metal });
  }
  parts.box([length + .4, .22, width + .5], [0, 3.32, 0], '#8d9396', metal);
  parts.box([length + .3, .06, width + .4], [0, 3.2, 0], '#d9dcd8', { rough: .5, glow: .6 });
  // The front band: dark grey with the line circles and the yellow number plate.
  parts.box([.08, .55, width + .2], [length / 2 + .24, 3.05, 0], '#3a3e41', metal);
  parts.box([.1, .42, .42], [length / 2 + .29, 3.05, width / 2 - .35], '#e3b52d', { rough: .5, glow: .3 });
  for (const [z, hex] of [[-.9, '#3eae5a'], [-.4, '#77c4a3'], [.1, '#0a8fd8']]) parts.box([.1, .3, .3], [length / 2 + .29, 3.05, z], hex, { rough: .5 });
}

/** A busking zone of 걷고싶은거리: a dark round floor and three stone steps that wrap it and run off in a comma. */
function drawBuskingStage(parts) {
  parts.add(new THREE.CylinderGeometry(3, 3, .04, 40), [0, .02, 0], '#62616a', { rough: .7 });
  for (let step = 0; step < 3; step++) {
    const r = 3.4 + step * .45, rise = .18 + step * .2;
    const points = Array.from({ length: 13 }, (_, i) => { const t = i / 12, angle = -.4 + t * Math.PI * 1.35; return new THREE.Vector3(Math.cos(angle) * (r + t * t * 2.4 * (step === 0 ? 1.6 : 1)), rise / 2, Math.sin(angle) * r); });
    parts.add(lofted(new THREE.CatmullRomCurve3(points), u => [rise / 2, .24 * (1 - u * .35)], 24, 4), [0, 0, 0], '#cbc8c2', stone);
  }
  // Two blue lamp posts curving over the walk.
  for (const side of [-1, 1]) {
    const base = new THREE.Vector3(side * 5.2, 0, -4.2), curve = new THREE.QuadraticBezierCurve3(base, base.clone().add(new THREE.Vector3(0, 5.5, 0)), base.clone().add(new THREE.Vector3(-side * 1.4, 6.2, 1.2)));
    parts.add(lofted(curve, u => .09 - u * .03, 10, 8), [0, 0, 0], '#2f7fc1', metal);
    parts.ball([.36, .2, .36], base.clone().add(new THREE.Vector3(-side * 1.4, 6.05, 1.2)).toArray(), '#f4f1e6', { rough: .4, glow: 1.2 });
  }
}

/** The weathering-steel sign at the 연남동 entrance of 경의선숲길, on white gravel. */
function drawForestSign(parts) {
  parts.box([8.6, .08, 1.6], [0, .04, -.4], '#e4e1da', { rough: .95 });
  parts.box([8, .95, .05], [0, .48, .3], '#6e3a24', { rough: .55, metal: .5, turn: [-.12, 0, 0] });
  parts.box([3.1, .26, .02], [-1.7, .55, .34], '#d7b45c', { rough: .35, metal: .8, turn: [-.12, 0, 0] });
  parts.box([3.6, .12, .02], [1.9, .5, .34], '#cdb683', { rough: .35, metal: .8, turn: [-.12, 0, 0] });
  for (const x of [-3.9, 3.9]) parts.box([.05, .95, 1.2], [x, .48, -.3], '#6e3a24', { rough: .55, metal: .5 });
}

// How far the arrival camera stands from each street landmark and from the tall named buildings (seoul-landmarks.js framing).
const tower = height => ({ reach: height * 1.4, ideal: height * 1.6, wide: height * 2.6, target: [0, height * .4, 0], shown: [[0, height, 0], [-height * .35, height * .3, 0], [height * .35, height * .3, 0]], away: [height * 1.3, height * 1.6, height * 2], up: [6, 12, height * .3] });
export const hongdaeFraming = {
  출구9: { target: [0, 1.8, 0], shown: [[0, 3.4, 0], [-5.2, 1, 0], [5.2, 1, 0]], away: [11, 14, 18], up: [1.6, 2.4, 3.6] },
  출구1: { target: [0, 1.8, 0], shown: [[0, 3.4, 0], [-6.2, 1, 0], [6.2, 1, 0]], away: [12, 15, 19], up: [1.6, 2.4, 3.6] },
  버스킹존: { target: [0, .4, 0], shown: [[0, 6, -4], [-6, .3, 0], [6, .3, 0]], away: [12, 15, 19], up: [2.4, 3.6, 6] },
  숲길표지: { small: true, target: [0, .5, 0], shown: [[0, 1, .3], [-4.1, .5, .3], [4.1, .5, .3]], away: [8, 10, 13], up: [1.4, 1.8, 2.6] },
  'AK플라자 홍대': tower(65.5), '롯데호텔 L7 홍대': tower(80), 라이즈호텔: tower(79.6), 'MERCURE 앰배서더 HOTEL 홍대': tower(74), 서교타워: tower(72.7),
  LG팰리스빌딩: tower(71.94), 파라다이스텔: tower(70.35), '마젤란21 오피스텔': tower(65.5), 미래프라자: tower(65.21), '토로스 쇼핑타워': tower(57.5),
  제2기숙사: tower(74.5), 메세나폴리스: tower(164), '마포 한강 2차 푸르지오': tower(118.22), 'DMC 래미안 e편한세상': tower(104.05), '세브란스병원 본관': tower(104),
};

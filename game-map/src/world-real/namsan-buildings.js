// 정본: [남산 구역 이름 있는 건물](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-구역-이름-있는-건물)
import * as THREE from 'three';
import { Parts } from './parts.js';
import { bakeVerticalAO, chiseled, lofted, seeded, turnedProfile } from './mesh-utils.js';
import { hanokRoof } from './hanok.js';
import { drain } from './steps.js';

// The entrance can be on a short return, or a curve with no single edge normal.
function theatre(source, facing, build, [text, at, size, background, ink, vertical = false, run], target, span, away, up, ideal = 6, view = {}) {
  const angle = (180 - facing) * Math.PI / 180, axis = [Math.sin(angle), Math.cos(angle)];
  const [x, z, y] = target;
  const camera = { target, shown: [[x, z, y * 1.8], [x - span, z, y * .45], [x + span, z, y * .45]],
    away, up, ideal, wide: ideal + 18, least: Math.max(0, ideal - 15), ...view };
  return { sources: Array.isArray(source) ? source : [source], combined: Array.isArray(source), facing, axis, camera,
    plaque: { text, at, size, background, ink, vertical, run: run ?? [1, 0] },
    draw(...args) { drain(this.steps(...args)); },
    /** 채가 여럿인 건물은 채마다 쉬어 가며 만든다. */
    *steps(parts, shells, ground) {
      const p = new Parts(), { point: [cx, cz], baseY } = shells[0];
      const rings = shells.map(item => item.ring.slice(0, -1).map(([a, b]) =>
        [(a - cx) * axis[1] - (b - cz) * axis[0], (a - cx) * axis[0] + (b - cz) * axis[1]]));
      const low = Math.min(-.6, ...shells.flatMap(item => item.ring.map(([a, b]) => ground(a, b) - baseY - .35)));
      const made = build(p, rings, low);
      if (made?.next) yield* made;
      join(parts, p, angle, cx, baseY, cz);
    } };
}

export const namsanBuildings = {
  회현체육센터: theatre('gis_buildings/11140000212740', 84, sportsCentre,
    ['중구회현체육센터', [-6.5, 4.08, 15.29], [9.2, .91], '#b4b3ad', '#20345c'],
    [0, 14.8, 3.9], 16, [28, 35, 43], [3, 6, 10], 36),
  후암교회: { sources: ['gis_buildings/11170000099490', 'gis_buildings/11170000099420', 'gis_buildings/11170000142140'],
    facing: 79.45, draw: huam },
  '한국의집 민속극장': theatre('gis_buildings/11140000096310', 292, koreaHouse,
    ['한국의집 민속극장', [-10.6, 2.32, 30.89], [5.1, .74], '#38261b', '#ffedbc'],
    [-7, 31, 2.43], 11, [18, 21, 24], [3.8, 5.5, 6.5], 15, { low: true, zoom: .92, openSide: -1 }),
  '초전섬유 퀼트박물관': theatre('gis_buildings/11140000010260', 86, quiltMuseum,
    ['초전섬유 퀼트박물관', [5.47, .95, 20.24], [2.94, .46], '#9b664b', '#fff5cc'],
    [6.24, 19.4, .38], 4.4, [5.2, 6.1, 7.4, 8.5], [1.6, 2.6, 4], 12, { zoom: .65, low: true, narrow: 1.05 }),
  '소슬금 갤러리': theatre('gis_buildings/11170000089890', 56.7, sosulgeum,
    ['소슬금 갤러리', [-1.52, 2.52, 3.87], [1.46, .27], '#435458', '#ffffff'],
    [0, 1.85, 2.63], 3.25, [6.1, 6.5, 7.1], [1.65, 1.9, 2.2], 12, { zoom: .69, narrow: 1.05 }),
  안중근의사기념관: theatre('osm/way/464461416', 204.94, ahnHall,
    ['안중근의사기념관', [17.6, 7.27, 14.84], [1.13, 5.22], '#bfcfc3', '#283737', true],
    [0, 14, 4.8], 19, [39, 44, 49], [2.4, 4, 7], 24, { least: 17, openSide: 1 }),
  '한양도성 유적전시관': theatre('osm/way/1050453984', 206.8, wallShelter,
    ['한양도성 유적전시관', [-23, 1.77, 10.95], [6.8, .89], '#393c38', '#fffce6'],
    [-16, 7, 3.6], 23, [30, 33, 39], [3, 4, 6], 32, { least: 24, openSide: -1 }),
  '남산케이블카 하부 승차동': theatre('gis_buildings/11140000070710', 148.50835, lowerStation,
    ['남산케이블카', [-5.04, 10.14, 8.86], [1.42, 8.6], '#c8baa1', '#203967', true],
    [0, 8.4, 10.5], 10, [34, 38, 44], [4, 7, 10]),
  국립극장: theatre('gis_buildings/11140000181590', 136, haeoreum,
    ['해오름극장', [-1, 28.82, 65.8], [15, 2.9], '#766c5d', '#fffce6'], [-1, 63, 13], 32, [72, 83, 96], [3, 6, 10], 6, { zoom: .85 }),
  '국립극단 명동예술극장': theatre('gis_buildings/11140000144780', 169, myeongdong,
    ['명동예술극장 MYEONGDONG THEATER', [17.35, 4.95, 15.72], [8, .74], '#766148', '#fff2cb', false, [.707, -.707]],
    [15, 15, 11.8], 6, [23, 25, 27], [3, 5, 7], 19, { zoom: .76, openSide: 1, wide: 25 }),
  서울남산국악당: theatre('osm/relation/6070716', 355, gugak,
    ['서울남산국악당', [10.5, 4.1, 10.66], [3.6, .68], '#33251d', '#fff1cb'], [10.5, 10, 3.3], 7, [14, 19, 22], [1.6, 2.2, 3]),
  충무아트센터: theatre('gis_buildings/11140000189640', 171, chungmu,
    ['충무아트센터', [-14, 24, 30.78], [2.4, 13], '#67534e', '#fff5df', true], [3, 30, 16], 16, [46, 51, 57], [5, 8, 12], 8, { zoom: .9 }),
  국립정동극장: theatre(['gis_buildings/11140000110770', 'osm/way/768725783'], 218, jeongdong,
    ['정 동 극 장', [7, 4.5, 16.19], [4, .72], '#c3b6a2', '#26242a'], [7, 16, 4.4], 9, [19, 23, 30], [1.6, 3, 5]),
  드라마센터: theatre('gis_buildings/11140000156470', 11, drama,
    ['남산예술센터 드라마센터', [.8, 4.65, 13.98], [9, .75], '#252123', '#e4bd77'], [3.4, 11.5, 6.5], 5, [16, 18, 20], [3, 5, 7], 32, { openSide: 1, zoom: .69 }),
  남산도서관: { sources: ['gis_buildings/11170000088000'], facing: 209.5, draw: library },
};

const concrete = '#dedbd3', brick = '#804637', silver = '#a2a7a6';
const cement = { rough: .78, soft: .09 }, stone = { rough: .9, soft: .08 };
const metal = { rough: .32, metal: .65, soft: .04 }, glass = { rough: .16, metal: .38, soft: .04 };
const pane = i => i % 3 ? '#35494b' : '#50666a';

// A bevelled footprint with a darker soffit. Coordinates in the plan are east/right and forward.
function mass(p, ring, bottom, top, color, finish = cement, shade = 1) {
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: top - bottom - .12, bevelSize: .06, bevelThickness: .06, bevelSegments: 1,
  }).rotateX(-Math.PI / 2);
  p.add(bakeVerticalAO(geometry, .42, shade), [0, bottom + .06, 0], color, finish);
}

const square = r => [[-r, -r], [r, -r], [r, r], [-r, r]];
function join(p, section, rotation, x = 0, y = 0, z = 0) {
  const geometry = section.build();
  p.add(geometry, new THREE.Matrix4().makeRotationY(rotation).setPosition(x, y, z), '#ffffff');
  // Parts.add supplies a single finish. Keep each piece's original surface in the tile batch.
  const finish = geometry.attributes.finish.array;
  const start = p.finish.length - finish.length;
  for (let i = 0; i < finish.length; i++) p.finish[start + i] = finish[i];
}

// Strokes on a ten-unit grid, also used for the small wooden tablet by the door.
const letters = [
  ['00 05 55', '70 75', '72 92', '17 87 89 19 17'],
  ['30 33 05', '33 55', '70 76', '72 92', '16 19 89'],
  ['81 11 15 85', '55 59', '09 99'],
  ['30 34 08', '34 68', '44 94', '90 99'],
  ['00 50 54', '23 26', '06 56', '70 77', '73 93', '18 19 89'],
];
function sign(p, vertical = false) {
  const unit = (vertical ? .26 : 1.22) / 10;
  letters.forEach((paths, i) => {
    const cx = vertical ? 15.2 : -17 + i * 3.6, cy = vertical ? 3 - i * .34 : 23.2;
    for (const path of paths) {
      const points = path.split(' ').map(([x, y]) => [cx + (x - 4.5) * unit, cy + (4.5 - y) * unit]);
      for (let k = 1; k < points.length; k++) {
        const [x, y] = points[k - 1], [u, v] = points[k], width = vertical ? .03 : .16;
        p.box([Math.hypot(u - x, v - y) + width * .8, width, width],
          [(x + u) / 2, (y + v) / 2, vertical ? 23.76 : 23.09], vertical ? '#362b25' : '#075449',
          { rough: .4, metal: .35, soft: width * .24, turn: [0, 0, Math.atan2(v - y, u - x)] });
      }
    }
  });
}

// One side of the deep galleries. The ribs run back from the thin fascia to the window wall.
function stile(p, x, y, z, width, height) {
  const row = h => [[x - width / 2, h, z], [x, h, z + width * .45], [x + width / 2, h, z]];
  p.skin([row(y), row(y + height)], silver, metal);
}

function gallery(p, side) {
  p.box([.55, 8.6, .55], [-18.5, 4.3, 18.5], concrete, cement);
  for (let floor = 0; floor < 3; floor++) {
    const y = 8.6 + floor * 4.6;
    for (let i = 0; i < 20; i++) {
      const x = (i - 9.5) * 1.8;
      p.skin([[[x - .9, y + .94, 18.03], [x + .9, y + .94, 18.03]],
        [[x - .9, y + 3.74, 18.03], [x + .9, y + 3.74, 18.03]]], pane(i + floor),
      { ...glass, glow: [0, .08, 0, .18, 0][(i + floor + side) % 5] });
      stile(p, x - .9, y + .94, 18.04, .085, 2.8);
    }
    p.box([36, .09, .13], [0, y + 3.14, 18.07], silver, metal);
    for (let i = -5; i <= 5; i++) {
      const x = i * 3.7;
      p.box([.23, .28, 3.5], [x, y - .54, 19.7], concrete, cement);
      if (i % 2 && i < 5) p.box([.55, 4.6, .55], [x, y + 2.3, 18.5], concrete, cement);
      if (side || x < 12) stile(p, x, y + .43, 21.24, .055, .96);
    }
    for (const h of [.58, 1.39]) p.box([side ? 42.5 : 33, .08, .1], [side ? 0 : -4.75, y + h, 21.24], silver, metal);
  }
  if (side) for (let i = 0; i < 20; i++) {
    const x = (i - 9.5) * 1.8;
    p.skin([[[x - .83, 4, 18.03], [x + .83, 4, 18.03]],
      [[x - .83, 7.7, 18.03], [x + .83, 7.7, 18.03]]], pane(i), glass);
  }
  if (side < 2) sign(p);
}

function entrance(p, low) {
  // Glazed stair with a return along each side and a landing every half storey.
  p.box([4.2, 18, 4.6], [13, 13.4, 20.55], '#708893', { ...glass, glow: .08 });
  for (let i = 0; i <= 7; i++) {
    const y = 22.3 - i * 2.3;
    p.box([4.34, .13, 4.74], [13, y, 20.55], silver, metal);
  }
  for (let i = 0; i < 8; i++) {
    const y = 4.4 + i * 2.3;
    p.skin([[[10.86, y, 18.3], [10.86, y, 22.8]], [[10.86, y + 2.1, 18.3], [10.86, y + 2.1, 22.8]]], pane(i), glass);
  }
  for (const x of [10.9, 13, 15.1]) p.box([.12, 18, .15], [x, 13.4, 22.88], silver, metal);
  for (let i = 0; i < 40; i++) {
    const y = 3.33 + i * .13;
    p.skin([[[-3, y, 18.09], [11, y, 18.09]], [[-3, y + .025, 18.09], [11, y + .025, 18.09]]], '#593832', stone);
  }
  p.box([14, 5.3, .4], [4, 5.9, 17.86], brick, stone);
  p.box([8, 4.1, .16], [-7, 5.94, 18.04], '#35494b', { ...glass, glow: .18 });
  p.box([8, .085, .13], [-7, 7.16, 18.16], silver, metal);
  for (const x of [-9, -7, -5]) p.box([.09, 4.1, .14], [x, 5.94, 18.13], silver, metal);
  p.box([14, 4.3, 4.5], [10, 2.15, 20.2], brick, stone);
  for (let i = 0; i < 32; i++) {
    const y = .1 + i * .13;
    p.skin([[[3, y, 22.49], [7.8, y, 22.49]], [[3, y + .025, 22.49], [7.8, y + .025, 22.49]]], '#593832', stone);
  }
  p.box([6.4, 4.2, 1.8], [11, 2.3, 23.32], '#265155', { ...glass, glow: .18 });
  for (const x of [7.8, 8.5, 9.75, 11, 12.25, 13.5, 14.2]) p.box([.085, 4.2, .12], [x, 2.3, 24.25], silver, metal);
  for (const y of [.26, 2.66, 3.52, 4.35]) p.box([6.5, .1, .14], [11, y, 24.26], silver, metal);
  for (const x of [9.64, 9.86, 12.14, 12.36]) p.box([.045, .64, .1], [x, 1.4, 24.36], silver, metal);
  p.add(chiseled(.92, 4.6, .92, 29, { rough: .12 }), [15.2, 2.3, 23.2], '#bdb6a8', stone);
  p.box([.46, 1.86, .12], [15.2, 2.32, 23.69], '#d69e55', stone);
  sign(p, true);
  p.box([12, .68, 6.4], [11, 4.64, 24], silver, metal);
  const post = turnedProfile([[.23, 0], [.23, .28], [.17, .34], [.17, 4.1], [.22, 4.3]], 12);
  for (const x of [5.6, 16.4]) p.add(post, [x, 0, 26.55], silver, metal);
  mass(p, [[5, 21], [17, 21], [17, 27.34], [5, 27.34]], low, 0, '#938e86', stone);
  for (let step = 0; step < 14; step++) {
    const y = -.18 * step, z = 27.54 + .4 * step;
    p.add(chiseled(12, .24, .44, step + 9, { rough: .12 }), [11, y - .1, z], '#bdb6a8', stone);
    if (y > low + .14) p.box([11.94, y - low - .12, .41], [11, (y + low - .12) / 2, z], '#938e86', stone);
  }
  for (let i = 0; i < 6; i++) p.add(chiseled(2, .38, 5, i + 1, { rough: .18 }), [6 + i * 2, .01, 24.9], '#bdb6a8', stone);
}

function library(parts, [item], ground, local, spec, { faces, frontOf }) {
  const edge = frontOf(faces(item.ring), spec.facing);
  const angle = Math.atan2(edge.nx, edge.nz), r = edge.length / 2;
  const x = edge.a[0] - (edge.nx + edge.nz) * r, z = edge.a[1] + (edge.nx - edge.nz) * r;
  const p = new Parts(), ring = item.ring.slice(0, -1).map(([u, v]) =>
    [(u - x) * edge.nz - (v - z) * edge.nx, (u - x) * edge.nx + (v - z) * edge.nz]);
  const low = Math.min(-.3, ...item.ring.map(([u, v]) => ground(u, v) - item.baseY - .3));
  mass(p, ring, low, .02, '#938e86', stone);
  // The rear and right wings follow the survey's setbacks around the square reading rooms.
  // Vertices 0–2 turn around the square block. Close the remaining outline inside its walls.
  const wing = [...ring.slice(3), [17, ring.at(-1)[1]], [17, -17], [ring[3][0], -17]];
  mass(p, wing, 0, 13.2, concrete);
  for (let j = 1; j < wing.length - 3; j++) {
    const [a, b] = wing[j - 1], dx = wing[j][0] - a, dz = wing[j][1] - b, length = Math.hypot(dx, dz);
    const count = Math.round(length / 1.8);
    for (let i = 0; i < count; i++) for (const y of [5.8, 10.4]) {
      const at = (n, h) => [a + dx * (i + n) / count + dz * .09 / length, y + h, b + dz * (i + n) / count - dx * .09 / length];
      p.skin([[at(.12, -1.85), at(.88, -1.85)], [at(.12, 1.85), at(.88, 1.85)]], pane(i), glass);
    }
  }
  mass(p, square(18), 0, 3.2, '#938e86', stone);
  mass(p, square(17.92), 3.2, 22.4, concrete, cement, .65);
  for (const y of [8.6, 13.2, 17.8]) mass(p, square(21.4), y - .43, y + .43, concrete);
  mass(p, square(23), 22.4, 24, concrete);
  p.box([45, .12, 45], [0, 23.94, 0], '#878984', cement);
  for (let side = 0; side < 4; side++) {
    const section = new Parts();
    gallery(section, side);
    join(p, section, -side * Math.PI / 2);
  }
  entrance(p, low);
  join(parts, p, angle, x, item.baseY, z);
}

const bronze = '#665344', limestone = '#d6c4a6', ash = '#948d83';
const range = n => Array.from({ length: n }, (_, i) => i);
function block(p, x, z, w, d, bottom, top, color, finish = cement) {
  mass(p, [[x-w/2,z-d/2], [x+w/2,z-d/2], [x+w/2,z+d/2], [x-w/2,z+d/2]], bottom, top, color, finish);
}

function glazing(p, x, z, w, bottom, top, cols, rows, trim = silver, theatreGlass = false) {
  const h = top - bottom;
  for (const j of range(rows)) {
    const y = bottom + j * h / rows;
    for (const i of range(cols)) {
      const a = x - w / 2 + w * i / cols;
      p.skin([y, y + h / rows].map(v => [[a, v, z], [a + w / cols, v, z]]),
        theatreGlass ? ['#245567', '#296276', '#32718a', '#39798c', '#438699'][j]
          : ['#365467', '#486775', '#46616c', '#587887'][(j + i * 3) % 4],
        theatreGlass ? { ...glass, glow: j ? .34 : -.09 } : { ...glass, glow: (i + 2 * j) % 7 === 2 ? .24 : -(j ? .21 + (i % 4) * .12 : .66) });
    }
    if (theatreGlass && j) {
      p.box([w, .38, .28], [x, y, z + .08], '#28434a', metal);
      p.box([w, .1, .34], [x, y + .18, z + .09], '#a18b67', metal);
    } else p.box([w, .12, .17], [x, y, z + .05], trim, metal);
    p.box([w, .07, .14], [x, y + h / rows * .77, z + .05], trim, metal);
  }
  for (const i of range(cols + 1)) p.box([.1, h, .2], [x - w / 2 + w * i / cols, bottom + h / 2, z + .08], trim, metal);
}

function steps(p, x, z, w, top, count, rise, tread) {
  const run = count * tread;
  // Close the sides of the flight down to grade, including the last tread on a slope.
  for (const side of [-1, 1]) {
    const u = x + side * (w / 2 - .12);
    const row = [0, run].map(d => [u, top - count * rise - .6, z + d]);
    const slope = [0, run].map(d => [u, top - rise * d / tread - .04, z + d]);
    p.skin(side === 1 ? [slope, row] : [row, slope], ash, stone);
  }
  for (const i of range(count)) {
    const y = top - rise * i;
    p.add(chiseled(w, rise + .08, tread + .04, 10 + i, { rough: .09 }),
      [x, y - rise / 2, z + tread * (i + .5)], i % 2 ? '#bcb5a9' : '#c8bfb1', stone);
  }
}

// Tile simplification changes the number of vertices. Locate the surveyed corner
// in the building frame instead of assuming a fixed offset in the vertex list.
function corner(ring, x, z) {
  let best = 0;
  const distance = i => Math.hypot(ring[i][0] - x, ring[i][1] - z);
  for (let i = 1; i < ring.length; i++) if (distance(i) < distance(best)) best = i;
  return best;
}

function haeoreum(p, [ring], low) {
  mass(p, ring, low, 4.8, ash);
  mass(p, ring.slice(corner(ring, -38.121, .262)).concat([[-36, 8]]), 4.8, 13, '#afa899');
  // The west service lane curves towards the landing. Taper the paving
  // before the bend and close its exposed downhill edge below grade.
  const slab = (x, z, lift = 0) => [x, .13 - .012 * x - .027 * (z - 80) + lift, z];
  const edge = z => -25.5 + (z - 80) * .19;
  for (const i of range(12)) {
    const z = 80 + 3 * i;
    const row = [z, z + 3].map(t => [slab(edge(t), t), slab(24, t)]);
    p.skin(row.reverse(), i % 2 ? '#bab6ad' : '#b4b0a8', stone);
  }
  const rim = [[edge(80), 80], [24, 80], [24, 116], [edge(116), 116], [edge(80), 80]];
  p.skin([rim.map(([x,z]) => slab(x,z)), rim.map(([x,z]) => [x,-4,z])], '#908a83', stone);
  // h0 shows concentric dark paving with radial joints.
  const arc = (r, lift) => range(97).map(i => {
    const t = Math.PI * i / 48;
    return slab(-1 + r * Math.cos(t), 98 - r * Math.sin(t), lift);
  });
  for (const [inner, outer] of [[.02, 1.8], [2, 9.2], [12.4, 13], [16, 17.2]])
    p.skin([arc(outer, .035), arc(inner, .035)], '#625f5e', stone);
  for (const i of range(24)) {
    const t = Math.PI * i / 12;
    p.skin([2, 17.2].map(r => [-.035, .035].map(dx =>
      slab(-1 + r * Math.cos(t) + dx * Math.sin(t), 98 - r * Math.sin(t) + dx * Math.cos(t), .052))), '#978f88', stone);
  }
  block(p, -1, 12, 62, 88, 4.8, 27, '#686660');
  block(p, -1, -7, 38, 34, 27, 35, ash);
  glazing(p, -1, 56.2, 62, 4.8, 27, 26, 5, bronze, true);
  for (const side of [-1, 1]) {
    const wing = new Parts();
    glazing(wing, 0, 0, 84, 4.8, 27, 36, 5, bronze, true);
    join(p, wing, side * Math.PI / 2, side * 31.2 - 1, 0, 14);
  }
  const post = turnedProfile([[.92, 0], [.92, .45], [.73, .72], [.62, 20.6], [.86, 21.6], [1.45, 22.3]], 12);
  for (const i of range(14)) {
    const x = -1 + (i - 6.5) * 5.2;
    p.add(post, [x, 4.8, 62], limestone, stone);
    p.box([1, 1.2, 10], [x, 26.7, 59], limestone, cement);
    if (i === 0 || i === 13) for (let j = 1; j <= 17; j++) p.add(post, [x, 4.8, 62 - j * 5.2], limestone, stone);
  }
  block(p, -1, 15, 75, 99, 27, 30.4, '#ad9d84');
  const lip = range(113).map(i => [-39 + i * 76 / 112, 65 + .6 * Math.cos(i * Math.PI / 4)]);
  mass(p, [...lip, [37, 61], [-39, 61]], 27.1, 30.55, limestone);
  p.box([15.4, 3, 1.1], [-1, 28.82, 65.2], '#776a57', stone);
  for (const i of range(13)) {
    const x = -1 + (i - 6) * 5.2;
    p.box([3.8, .13, .68], [x, 26.94, 62], '#ffe4b6', { ...metal, glow: -1.3 });
  }
  // Recessed doors under the shared canopy, aligned between the stone columns.
  p.box([44, .42, 6], [-1, 9, 59.5], bronze, metal);
  for (const bay of range(7)) {
    const x = -1 + (bay - 3) * 5.2;
    p.box([4.12, 3.4, .34], [x, 6.5, 56.54], '#203237', metal);
    for (const side of [-1, 1]) {
      p.box([1.8, 2.95, .1], [x + side * .97, 6.34, 56.79], '#417474', { ...glass, glow: .54 });
      p.box([.08, 1, .14], [x + side * .24, 6.2, 56.9], limestone, metal);
    }
    p.box([3.6, .15, .45], [x, 8.73, 60.5], '#fbe4bc', { ...metal, glow: -.85 });
  }
  steps(p, -1, 69, 47, 4.8, 24, .2, .48);
  for (const side of [-1, 1]) p.box([1, .9, 13], [-1 + side * 24, 2.8, 74.6], limestone, { ...stone, turn: [.395, 0, 0] });
}

function myeongdong(p, [ring], low) {
  mass(p, ring, low, .3, ash);
  mass(p, ring, .3, 4.4, bronze);
  mass(p, ring, 4.4, 20.8, limestone);
  for (const y of [4.4, 16, 20.8]) mass(p, ring.map(([x, z]) => [x * 1.025, z * 1.025]), y, y + .42, '#f2dfb9');
  block(p, 0, -7, 20, 24, 21, 28.4, '#716d67');
  p.add(turnedProfile([[10, 20], [10, 24], [10.3, 24.3], [0, 24.3]], 48), [6, 0, 5], '#477380', glass);
  for (let i = 0; i < 32; i++) {
    const t = i * Math.PI / 16;
    p.box([.16, 3.1, .16], [6 + 10 * Math.sin(t), 22.55, 5 + 10 * Math.cos(t)], bronze, metal);
  }
  // Repeated tall arches and a separate arcade above the string course.
  for (const side of [0, 1]) {
    const wall = new Parts(), w = side ? 30 : 24;
    glazing(wall, 0, .12, w, .3, 4, w / 1.5, 1, bronze);
    wall.box([w, .4, 2.3], [0, 4, 1], bronze, metal);
    for (const [bottom, top, n] of [[5.6, 14, w / 3 - 2], [16.5, 18.8, w / 2]]) {
      for (const i of range(n)) {
        const x = (i + .5 - n / 2) * w / n, r = bottom < 10 ? .91 : .55;
        const arc = range(11).map(j => new THREE.Vector3(x - r * Math.cos(j * Math.PI / 10), top + r * Math.sin(j * Math.PI / 10), .28));
        wall.skin([arc.map(v => [v.x, bottom, .23]), arc.map(v => [v.x, v.y, .23])], pane(i), { ...glass, glow: i % 3 ? -.26 : .14 });
        wall.add(lofted(new THREE.CatmullRomCurve3(arc), () => .115, 10, 6), null, '#fff0ce', stone);
        for (const dx of [-r, 0, r]) wall.box([.11, top-bottom, .18], [x+dx, (top+bottom)/2, .28], dx ? '#f4dfbb' : bronze, metal);
        wall.box([r*2+.46, .18, .54], [x, bottom, .3], '#e5d0aa', stone);
      }
    }
    wall.box([w, .14, .24], [0, 20, .37], '#eacf93', { ...metal, glow: -.68 });
    for (const i of range(w)) wall.box([.46, .6, .7], [i - w/2, 20.32, .15], '#f4dfbb', cement);
    join(p, wall, side * Math.PI / 2, side ? 19.25 : 0, 0, side ? -5.5 : 17.58);
  }
  const center = [11.6, 0, 10.1];
  p.box([8.2, .86, 1.48], [16.8, 4.95, 15.17], bronze, { ...metal, turn: [0, Math.PI / 4, 0] });
  p.add(turnedProfile([[7.1, .3], [7.1, 3.7], [9, 3.85], [9, 4.2], [7.5, 4.45], [7.5, 21.6],
    [7.9, 21.9], [7.9, 22.4], [7.5, 22.55], [7, 23.5], [5, 24.5], [2, 25.1], [0, 25.2]], 48), center, '#bea581', stone);
  for (const i of range(5)) {
    const bay = new Parts();
    glazing(bay, 0, 7.18, 2, .4, 3.7, 2, 1, bronze);
    for (const j of range(4)) {
      const y = 6.8 + j * 3.15;
      bay.box([1.45, 1.95, .18], [0, y, 7.54], pane(j), { ...glass, glow: (i + j) % 3 ? -.28 : .14 });
      bay.box([1.8, .24, .4], [0, y - 1.05, 7.6], limestone, cement);
    }
    bay.add(turnedProfile([[0, 0], [.63, 0], [.68, .09], [0, .09]], 18).rotateX(Math.PI / 2), [0, 19.55, 7.54], bronze, metal);
    bay.box([.44, 16.7, .5], [1.22, 13.4, 7.46], '#e4c69a', cement);
    for (const j of range(20)) bay.box([.3, .3, .15], [1.22, 5.85+j*.8, 7.75], bronze, { ...metal, turn: [0, 0, .785] });
    join(p, bay, Math.PI / 4 + (i - 2) * .33, ...center);
  }
}

function* gugak(p, rings, low) {
  const wood = '#69412d', paper = '#ddd0b8';
  for (const ring of rings) mass(p, ring, low, .6, ash, stone);
  function* hall(x, z, w, d, h, turn = 0, gate = false) {
    const section = new Parts();
    const bays = gate ? 9 : Math.round(w / 3.6);
    if (!gate) block(section, 0, 0, w, d, .6, h, paper);
    for (const side of [-1, 1]) {
      for (let i = 0; i <= bays; i++) {
        const u = (i / bays - .5) * w;
        section.box([.31, h - .6, .34], [u, h/2+.3, side*d/2], wood, cement);
        section.add(chiseled(.52, .48, .52, i + 8, { rough: .13 }), [u, .74, side*d/2], ash, stone);
        section.box([.53, .35, 1.2], [u, h - .22, side*d/2], wood, cement);
        if (i === bays || gate) continue;
        const center = u + w / bays / 2;
        section.box([w/bays-.45, 2, .13], [center, 2.3, side*(d/2+.02)], '#40342d', cement);
        for (const j of range(9)) section.box([.045, 2, .08], [center+(j-4)*(w/bays-.48)/8, 2.3, side*(d/2+.1)], '#946949', stone);
      }
      for (const y of [h-.52, h-.12]) section.box([w+.5, .28, .38], [0, y, side*d/2], wood, cement);
    }
    yield;
    hanokRoof(section, w/2+.75, d/2+.92, h+.13, true, { rise: gate ? 1.45 : 1.85, gable: true });
    yield;
    join(p, section, turn, x, 0, z);
    yield;
  }
  yield* hall(10.5, 5.5, 27, 9, 4.6, 0, true);
  yield* hall(0, -.9, 18, 7, 4, Math.PI/2);
  yield* hall(-9, 15.5, 11, 7, 4, Math.PI/2);
  yield* hall(23, -4, 25, 6, 4, Math.PI/2);
  yield* hall(10, -20, 34, 12, 4.3);
  p.box([4, .85, .42], [10.5, 4.1, 10.4], wood, stone);
  for (const side of [-1, 1]) for (const bay of range(3)) {
    const x = 10.5 + side * (6 + 3 * bay);
    block(p, x, 5.5, 2.95, 8.85, .6, 4.45, paper);
    for (const y of [.82, 2.25, 3.75]) p.box([3, .16, .26], [x, y, 10], wood, stone);
    p.box([1.68, 1.28, .16], [x, 3, 10], '#3a2e29', stone);
    for (const i of range(7)) stile(p, x + (i-3)*.25, 2.36, 10.1, .054, 1.28);
  }
  // The paved court runs up to three open bays. A timber ramp follows the right wall.
  p.box([24, .35, 11], [10, -.32, 15.44], '#b5ada0', { ...stone, turn: [.14, 0, 0] });
  p.box([3, .32, 11], [16, -.26, 15.44], '#86604b', { ...stone, turn: [.14, 0, 0] });
  for (const x of [14.5, 17.5]) {
    for (const i of range(6)) p.box([.06, 1.04, .06], [x, 1.16-i*.28, 10+i*2], silver, metal);
    for (const y of [.88, .42]) p.box([.07, .07, 10.2], [x, y, 15], silver, { ...metal, turn: [.14, 0, 0] });
  }
  yield;
  const cap = turnedProfile([[.11, 0], [.11, .08], [.08, .1], [0, .1]], 8).rotateX(Math.PI/2);
  for (const i of range(80)) {
    if (i % 20 === 19) yield;
    const x = -3.32 + i * .35;
    const h = 4.73 + .62 * (Math.abs(x - 10.5) / 14.25) ** 3;
    p.box([.18, .21, 1.4], [x, h - .19, 10.23], wood, stone);
    p.add(cap, [x, h, 10.86], '#757777', stone);
    const roll = [0, .18, .42, .68, .94].map(t => [x + (10.5-x) * t * .3, 4.74+1.45*t*(.6+.4*t)+(h-4.73)*(1-t)**2, 10.92-5.42*t]);
    p.skin([-.08, 0, .08].map(dx => roll.map(([u,y,z]) => [u+dx, y+(dx ? 0 : .07), z])).reverse(), '#737579', stone);
  }
  const upper = new Parts();
  yield;
  hanokRoof(upper, 3.1, 3.2, 5.25, true, { rise: 1.25, gable: true });
  yield;
  join(p, upper, 0, 10.5, 0, 8.5);
  // A split landing leads down into the recessed hall on the courtyard side.
  block(p, 11, -6, 9, 4, low, 2.4, ash);
  const descent = new Parts();
  steps(descent, 0, 0, 6, 2.4, 14, .17, .37);
  join(p, descent, Math.PI, 11, 0, -8);
  glazing(p, 11, -13.85, 6, .16, 3.5, 4, 1, wood);
  for (const x of [7.9, 14.1]) p.box([.25, 1.5, 6], [x, 1.8, -10.5], ash, { ...stone, turn: [-.42, 0, 0] });
}

function chungmu(p, [ring], low) {
  mass(p, ring, low, .6, ash);
  mass(p, ring, .6, 21, '#aeaaa2');
  // The long north wing sits behind the fly tower. The glass lobby faces the open southern forecourt.
  block(p, 0, -18, 35, 48, 21, 43.15, '#a59b91');
  block(p, 36, -36, 46, 40, 21, 27, '#958982');
  block(p, 5, 15, 23, 30, .6, 31, '#958982');
  block(p, -14, 15, 7, 30, .6, 34, '#79675f');
  block(p, -8.5, 15, 4, 30, .6, 36, '#6a6761');
  p.box([2.55, 13.2, .8], [-14, 24, 30.34], bronze, metal);
  glazing(p, -8.5, 30.15, 4, .6, 33, 2, 8);
  for (const j of range(8)) p.box([5.1, .18, .19], [-8.5, 2.6 + j * 4, 30.44], bronze, { ...metal, turn: [0, 0, j%2 ? .74 : -.74] });
  glazing(p, 5, 30.18, 23, .6, 31, 12, 6);
  glazing(p, 37, -14.3, 36, 5, 21, 16, 3);
  const flank = new Parts();
  glazing(flank, 0, 0, 43, .7, 21, 24, 5);
  join(p, flank, Math.PI / 2, 19, 0, 6);
  for (const y of [31, 6]) {
    p.box([24, .65, 7], [5, y, 30], silver, metal);
    p.box([23.6, .12, .3], [5, y-.38, 33.1], '#ffcd83', { ...metal, glow: -1.25 });
  }
  for (const y of [6, 12, 18, 20.7]) p.box([23, .4, .55], [5, y, 30.44], silver, metal);
  for (const i of range(6)) {
    p.box([4, 2.35, .24], [14, 23 + i*3.4, 6.2], pane(i), glass);
    p.box([33, 2.35, .24], [36, 2.4+i*4.5, -15.5], pane(i), glass);
  }
  steps(p, 5, 30, 21, .6, 9, .17, .45);
  steps(p, 30, -14, 18, 5, 30, .2, .44);
}

function jeongdong(p, [ring, street], low) {
  // The OSM frontage overlaps the GIS gate. Keep its eastern run and reopen the passage.
  if (street) {
    mass(p, street, low, .24, ash);
    mass(p, [[16, 11], ...street.slice(4, 7), [16, 17.5]], .24, 6.3, brick, stone);
    glazing(p, 23, 17.95, 13, .4, 3, 7, 1, bronze);
    p.box([14, .26, 2], [23, 3.25, 18], ash, metal);
    for (const x of [19, 23, 27]) p.box([3.6, 2.55, .25], [x, 4.78, 17.9], x === 23 ? '#416184' : '#ae532f', stone);
  }
  mass(p, ring, low, .3, ash);
  mass(p, ring.slice(5, 15), .3, 10.2, brick, stone);
  mass(p, ring.slice(5, 15), 10.2, 10.55, ash);
  mass(p, ring.slice(8, 14), 10.55, 13.63, '#998477');
  // Keep the opening through the street wall clear.
  const west = new Parts();
  glazing(west, 0, 0, 9.5, 4.6, 10, 6, 2, bronze);
  join(p, west, -.51, -6.5, 0, 1.1);
  for (const x of [1, 13]) {
    block(p, x, 12, 7, 6.7, .3, 6.4, '#a05842', stone);
    for (const i of range(47)) {
      const h = .36 + i*.128;
      p.skin([h,h+.019].map(y => [[x-3.5,y,15.43],[x+3.5,y,15.43]]), '#693931', stone);
    }
    p.box([7.2, .28, 7], [x, 6.5, 12], ash, stone);
    p.box([2.1, 2.7, .18], [x, 3.6, 15.48], bronze, metal);
    p.box([1.9, 2.5, .12], [x, 3.6, 15.62], x === 1 ? '#d8c498' : '#4d7882', cement);
  }
  block(p, 7, 12, 5, 6.7, 4.8, 6.6, brick, stone);
  glazing(p, 6, 8.6, 5, .3, 4.2, 4, 1);
  for (const i of range(6)) p.box([4.2, .16, .48], [7, .36 + .145*i, 13.6 - .46*i], limestone, stone);
  const post = turnedProfile([[.41, 0], [.41, .45], [.28, .6], [.28, 3.45], [.42, 3.62], [.53, 3.72], [.53, 3.94]], 16);
  for (const x of [4.77, 9.23]) p.add(post, [x, .3, 15.55], limestone, stone);
  p.add(chiseled(7.2, .96, 1.22, 34, { rough: .06 }), [7, 4.54, 15.5], limestone, stone);
  steps(p, 7, 15.7, 5, .3, 3, .15, .42);
}

function drama(p, [ring], low) {
  mass(p, ring, low, .3, ash);
  // Recess the lobby behind the northern property line. The neighbouring school meets the site there.
  const back = [...ring.slice(1, 6), [9, 10], [9, 4.5], [-10, 4.5], [-10, 14]];
  mass(p, back, .3, 14.6, concrete);
  mass(p, back, 14.6, 15, ash);
  block(p, 11, 5, 6, 8, .3, 16, '#d1cec4');
  const arc = range(25).map(i => {
    const t = (i - 12) * .06;
    return [15.5 * Math.sin(t), 15.5 * Math.cos(t) - 3.9];
  });
  const fan = [...arc, [9, 3], [-11, 3]];
  mass(p, fan, .3, 14.1, '#32444a', glass);
  mass(p, fan, 14.1, 14.45, concrete);
  mass(p, fan.map(([x,z]) => [x*1.06,z+2.18]), 4.15, 5.05, '#242427', metal);
  p.box([9.2, .88, 1.1], [.8, 4.65, 13.38], '#242427', metal);
  for (const [i, [x, z]] of arc.entries()) {
    if (i === arc.length - 1) break;
    const [a,b] = arc[i+1], t = Math.atan2(z-b, a-x);
    const bay = new Parts();
    // d2 and d6 show the curved lobby behind the dark projecting canopy.
    const pane = (bottom, top, color, glow) => bay.skin([bottom, top].map(y =>
      [[-.47, y, .17], [.47, y, .17]]), color, { rough: .42, metal: .06, glow });
    pane(.35, 1.02, '#7b8789', -.22);
    pane(1.02, 2.34, i % 4 < 2 ? '#dea35e' : '#bd8651', -.8);
    pane(2.34, 3.52, '#749599', -.19);
    pane(3.52, 4.15, '#af674e', -.47);
    for (const h of [.4, 1.02, 2.34, 3.52]) bay.box([.94, .064, .11], [0, h, .24], bronze, metal);
    bay.box([.075, 3.8, .16], [-.46, 2.25, .24], bronze, metal);
    for (const j of range(3)) {
      const y = 5.05 + j * 2.98;
      pane(y, y + 2.98, ['#658494', '#81a3af', '#a4bdc5'][j], .2);
      bay.box([.95, .065, .14], [0, y, .24], bronze, metal);
    }
    if (!(i%2)) bay.box([.34, 9, .66], [-.46, 9.5, .38], concrete, cement);
    bay.box([.95, .1, 1.94], [0, 4.09, 1.17], '#915437', stone);
    if (i % 5 === 2) bay.box([.32, .08, .32], [0, 4, 1.78], '#ffe6a3', { ...metal, glow: -1.2 });
    if (i >= 8 && i < 16) bay.box([.08, .86, .14], [i % 2 ? -.32 : .32, 1.52, .39], silver, metal);
    join(p, bay, t, (x+a)/2, 0, (z+b)/2);
  }
  for (const y of range(9)) for (const x of [9, 11, 13]) {
    p.box([.08, .08, .04], [x, 1+y*1.7, 11.08], ash, stone);
  }
  // Entrance directory, freestanding display and the handrail on the right.
  p.box([.67, 2.08, .36], [3.6, 1.34, 12.2], '#243948', metal);
  for (const h of [1.23, 1.37, 1.51, 2.13]) p.box([.5, .042, .03], [3.6, h, 12.39], limestone, stone);
  for (const x of [4.29, 5.19]) p.box([.05, 1, .05], [x, .8, 12.26], silver, metal);
  p.box([1.12, .73, .09], [4.74, 1.38, 12.26], '#477578', { ...cement, turn: [-.49, 0, 0] });
  for (const y of [1.29, 1.39, 1.49]) p.box([.62, .027, .028], [4.74, y, 12.32 - (y - 1.38) * .53], limestone, stone);
  for (const j of range(9)) p.box([.045, 1.6, .045], [7.2 + .55*j, .7, 12.55], bronze, metal);
  p.box([4.5, .07, .07], [9.4, 1.51, 12.55], bronze, metal);
  steps(p, 0, 16.8, 12, .3, 13, .15, .4);
}

// c04, viewed from the road. The two open bays face uphill along OSM way 61855801.
function lowerStation(p, [ring], low) {
  const wall = '#c8baa1', green = '#237354', dark = '#303939';
  mass(p, ring, low, 12.6, wall, stone);
  mass(p, ring, 12.6, 12.86, concrete);
  block(p, 1.55, -5.6, 9.84, 14.7, 12.86, 20.83, dark);
  block(p, -5.04, 2.95, 2.94, 11.55, 1.3, 15.5, wall);
  for (let y = 2; y < 15.5; y += .72) p.box([2.93, .026, .03], [-5.04, y, 8.74], '#847961');
  for (const y of [5.4, 8.8, 12.2, 15.25]) p.box([3, .16, .12], [-5.04, y, 8.77], concrete);
  glazing(p, 1.48, 8.79, 9.64, 1.3, 5, 6, 1, dark);
  glazing(p, 1.48, 8.77, 9.64, 5.3, 12.28, 5, 2, dark);
  glazing(p, -8.92, 8.24, 4.57, 1.1, 12.31, 3, 3, dark);
  for (const x of [-3.44, 6.42]) p.box([.32, 11.43, .48], [x, 6.98, 8.75], wall);
  p.box([13.32, .51, 2.55], [.06, 5.1, 9.6], wall);
  p.box([13.4, .08, 2.63], [.06, 4.83, 9.6], dark);
  p.box([10.54, .38, 1.7], [1.5, 12.65, 8.59], wall);
  p.box([6.4, .35, 10.1], [-9.42, 12.99, 3.15], green);
  // The mullions continue down to the pair of glazed street doors.
  for (const x of [-1.74, 4.7]) {
    p.box([.21, 3.36, .68], [x, 3.15, 10.13], dark, metal);
    p.box([.32, .3, .8], [x, 1.7, 10.13], silver, metal);
  }
  for (const x of [1.3, 1.66]) {
    p.box([.07, .82, .12], [x, 2.71, 9.04], silver, metal);
    for (const y of [2.38, 3.04]) p.box([.07, .07, .26], [x, y, 8.96], silver, metal);
  }
  for (const y of [1.83, 3.94]) p.box([9.64, .07, .12], [1.48, y, 8.93], silver, metal);
  for (const x of [-2.78, 5.53]) {
    p.box([.17, .17, .72], [x, 5.26, 11.1], dark, metal);
    p.box([.31, .18, .26], [x, 5.17, 11.4], '#eee6d2', { glow: .7 });
  }
  // Short rows of windows follow the side walls of the registered footprint.
  for (const i of [9, 12, 13, 14, 16, 18]) {
    const [x, z] = ring[i], [a, b] = ring[i + 1], span = Math.hypot(a - x, b - z);
    const windows = new Parts();
    glazing(windows, 0, .13, span - .9, 3.4, 11.86, Math.round(span / 2), 3, dark);
    join(p, windows, Math.atan2(b - z, x - a), (x + a) / 2, 0, (z + b) / 2);
  }
  for (const x of [-3.33, 1.263, 6.14]) {
    p.box([.78, 8.05, 1.24], [x, 16.84, 8.05], wall);
    p.box([1.08, 1.24, 1.57], [x, 16.45, 8.1], dark, metal);
  }
  for (const x of [1.263 - 2.35, 1.263 + 2.35]) {
    p.box([3.1, .14, 6.66], [x, 13, 5.27], dark);
    p.add(new THREE.CylinderGeometry(1.26, 1.26, .3, 32).rotateZ(Math.PI / 2), [x, 16.34, 3.746], silver, metal);
    for (const u of [-.46, .46]) p.box([.17, 3.52, .44], [x + u, 14.68, 3.746], dark, metal);
  }
  p.box([10.7, .38, 22.94], [1.49, 20.85, -2.08], dark);
  p.box([11.08, .16, 23.35], [1.49, 21.12, -2.08], green);
}

// The three by four cluster at the park pin, separate from the northern building.
function ahnHall(p, [ring], low) {
  const seam = '#768b87', rim = '#475957';
  mass(p, ring, low, .48, '#747b77');
  for (const x of [-15, -5, 5, 15]) for (const z of [-10, 0, 10]) {
    const clear = x === -15 && z === 10;
    const shade = clear ? '#456269' : '#bfd4c5';
    p.box([9.24, 9.72, 9.24], [x, 5.34, z], shade, { ...glass, glow: clear ? -.32 : .48 });
    for (const y of [.52, 3.62, 6.94, 10.22]) p.box([9.38, .13, 9.38], [x, y, z], rim, metal);
    p.box([9.42, .17, 9.42], [x, 10.31, z], '#e1e6df');
    for (const sign of [-1, 1]) for (let i = -4; i <= 4; i++) {
      if (z === sign * 10) p.box([.046, 9.64, .06], [x + i, 5.34, z + sign * 4.64], seam, metal);
      if (x === sign * 15) p.box([.06, 9.64, .046], [x + sign * 4.64, 5.34, z + i], seam, metal);
    }
  }
  glazing(p, 5, 14.77, 5.8, .47, 3.53, 4, 1, rim);
  for (const x of [1.34, 8.66]) p.box([.36, 1.28, 7.6], [x, .57, 18.36], '#a1a49a');
  block(p, 5, 18.38, 7.2, 7.5, low, .12, '#838580');
  p.box([7.2, .23, 7.5], [5, .34, 18.38], '#858986', { turn: [.03, 0, 0] });
  for (const z of [-5, 5]) for (const side of [-1, 1]) p.box([.23, 10.3, .86], [side * 19.38, 5.18, z], rim, glass);
  for (const x of [-10, 0, 10]) p.box([.82, 9.25, 27.8], [x, 5, 0], rim, glass);
  for (const z of [-5, 5]) p.box([38, 9.25, .82], [0, 5, z], rim, glass);
}

// The outline is the cover, not an enclosed building. A gallery borders the masonry.
function wallShelter(p, [ring], low) {
  const grey = '#777c79', steel = '#a2a6a4';
  mass(p, ring, 7.7, 8, '#d3d5cf', metal);
  for (let x = -44; x <= 36; x += 8) {
    for (const z of [-5.9, 8.7]) p.box([.28, 7.5 - low, .28], [x, (7.5 + low) / 2, z], steel, metal);
    p.box([.25, .54, 17.1], [x, 7.49, 1.32], grey, metal);
  }
  for (const z of [-5.9, 8.7]) p.box([81, .36, .35], [-3.8, 7.27, z], grey, metal);
  for (const [x, z] of [[-65, 8], [-60, 17], [-51, -3], [-49, 12]]) p.box([.32, 7.9 - low, .32], [x, (7.9 + low) / 2, z], steel);
  const rand = seeded(1050453984);
  block(p, -3, .2, 80, 11.65, low, 1.14, '#9e9584');
  p.box([80, .19, 3.7], [-3, 1.24, 4.1], '#c7b198');
  for (let i = 0; i < 12; i++) {
    const top = 1.34 - .16 * i;
    p.box([6, top - low, .38], [-15, (low + top) / 2, 6.14 + i * .37], '#bcb4a7');
  }
  for (let x = -43; x < 37; x += 1.6) p.box([.09, .12, 17.4], [x, 7.67, 1.31], grey, metal);
  for (let x = -43; x < 37; x += 2) {
    p.box([.065, 1.2, .065], [x, 1.9, 2.33], grey, metal);
    for (let j = 0; j < 4; j++) p.box([1.98, .66, 2.8], [x + j % 2, 1.09 + j * .65, .28 - j * .16],
      ['#a1937a', '#b3a590', '#998a78'][Math.floor(rand() * 3)], { rough: 1, soft: .09 });
  }
  p.box([80, .09, .09], [-3, 2.49, 2.33], grey, metal);
  p.box([7.05, 1.13, .2], [-23, 1.77, 10.82], '#393c38');
  for (const x of [-26, -20]) p.box([.15, 2 - low, .15], [x, (2 + low) / 2, 10.78], grey);
}

// The street at the east entrance runs below the parcel's centre.
function quiltMuseum(p, [ring], low) {
  const pink = '#b78677', pale = '#d5afa0', trim = '#dacabb', shade = '#583b34';
  mass(p, ring, low, 11.72, pink, stone);
  mass(p, ring, 11.68, 11.9, '#6c645e', metal);
  for (const y of [-1.33, 1.61, 5.97, 9.9, 11.42]) mass(p, ring, y, y + .2, pale, stone);
  for (let i = 0; i < 13; i++) {
    p.box([9.11, .024, .04], [7.58, -.55 + i * .96, 18.934], '#8d685f');
  }
  for (const y of [3.24, 7.45]) {
    glazing(p, 4.96, 18.99, 3.26, y, y + 1.97, 2, 1, '#3e413f');
    for (const v of [y - .13, y + 2.1]) p.box([3.74, .27, .52], [4.96, v, 19.12], trim, stone);
    p.box([.75,.82,.12], [10.62,y+1.365,18.98], '#473837', metal);
    glazing(p, 10.62, 19.06, .56, y + 1.05, y + 1.68, 1, 1, '#585452');
    p.box([.78,.09,.22], [10.62,y+1,19.08], trim, stone);
    const side = new Parts();
    glazing(side, 0, 0, 4.45, y, y + 2.38, 4, 2);
    join(p, side, Math.PI / 2 + .037, 12.42, 0, 16.37);
  }
  const start = corner(ring, 3.062, 17.857), end = corner(ring, -2.061, 16.286);
  for (let i = start; i < end; i++) {
    const a = ring[i], b = ring[i+1];
    const wall = new Parts();
    const dx = a[0] - b[0], dz = a[1] - b[1];
    glazing(wall, 0, .1, Math.hypot(dx, dz), 7.46, 9.48, 1, 1, '#4b4a41');
    join(p, wall, -Math.atan2(dz, dx), (a[0]+b[0])/2, 0, (a[1]+b[1])/2);
  }
  const door = 5.47;
  p.box([3.28, 3.68, .17], [door, -.72, 19.02], shade);
  glazing(p, door, 19.16, 2.46, -2.34, .52, 2, 1, '#775443');
  for (const x of [3.81, 7.13]) p.box([.38, 3.7, .57], [x, -.59, 19.22], pale, stone);
  for (const i of range(24)) {
    const a = (i + .5) * Math.PI / 24;
    const x = door + Math.cos(a) * 1.63, y = 1.07 + Math.sin(a) * 1.63;
    p.box([.15, .23, 1.37], [x, y, 19.57], '#765640', { turn: [0, 0, a] });
    p.box([.28, .247, .18], [x, y, 20.26], trim, { turn: [0, 0, a] });
  }
  p.box([3.98, .21, 1.28], [door, 1.03, 19.56], '#a07254');
  // Visit Seoul 3588, file 4. The small opening is between the doorway and the garage.
  p.box([.53,.75,.13], [7.57,-.82,18.98], shade, stone);
  glazing(p, 7.57, 19.06, .4, -1.11, -.54, 1, 1, bronze);
  p.box([.61,.08,.2], [7.57,-1.18,19.09], pale, stone);
  p.box([.39,.45,.08], [7.13,.1,19.55], '#a63931', metal);
  p.box([.24,.08,.09], [7.13,.12,19.56], '#eee4c5');
  for (const x of [5.33,5.61]) p.box([.045,.62,.12], [x,-.94,19.32], silver, metal);
  p.box([4.03, 3.67, .19], [10.04, -1.39, 19.01], '#302c2d');
  for (const x of [8.36, 11.73]) p.box([.25, 3.92, .23], [x, -1.31, 19.15], shade);
  p.box([4.55, .42, 1.65], [9.92, .62, 19.67], '#a4a5a3', metal);
  p.box([4.44, .13, 1.68], [9.92, 1.01, 19.68], '#344b45', { turn: [.23, 0, 0] });
  for (let i = 0; i < 6; i++) p.box([4.01,.06,.06], [10.04,.45,19.16+i*.24], '#605549', metal);
  for (const x of [9.12,10.94]) p.box([.62,.055,.14], [x,.39,19.63], '#ffe9b9', {...metal, glow:-1.2});
  steps(p, door, 18.95, 3.2, -2.29, 4, .16, .31);
  for (const x of [3.96, 6.98]) for (let i = 0; i < 3; i++)
    p.box([.05, .97, .05], [x, -1.85 - i * .22, 19.23 + i * .45], silver, metal);
  for (const x of [3.96, 6.98]) p.box([.07, .07, 1.25], [x, -1.59, 19.68], silver, { ...metal, turn: [.46, 0, 0] });
}

// Recess the display room behind the glass entrance. Keep the studio upstairs separate.
function sosulgeum(p, [ring], low) {
  const plaster = '#dddcd4', frame = '#696c6a', dark = '#353b3e';
  mass(p, ring, low, 1.21, '#9c9991');
  mass(p, ring, 4.05, 7.07, '#a09d93');
  mass(p, ring, 7.04, 7.3, '#757a78', metal);
  block(p, 0, -1.33, 7.43, 4.92, 1.18, 4.14, plaster);
  for (const x of [-3.55, 3.55]) {
    block(p, x, 2.38, .39, 2.77, 1.18, 4.12, '#999991');
    glazing(p, x * .51, 3.97, 2.76, 4.67, 6.49, 3, 1, dark);
  }
  p.box([7.6, .13, 3], [0, 1.22, 2.52], '#ddd2c2');
  p.box([7.6, .13, 3], [0, 4.01, 2.52], '#b79872');
  for (let x = -3; x < 3; x += .8) {
    p.box([.88, .025, .45], [x, 1.292, 2.54], '#b08472', { turn: [0, .64, 0] });
    p.box([.14, .13, .16], [x, 3.9, 1.58], '#fff3ca', { glow: 1.6 });
  }
  for (const x of [-3.25, -.59, 1.61, 3.24]) p.box([.095, 2.74, .12], [x, 2.61, 3.8], frame, metal);
  glazing(p, -1.92, 3.68, 2.66, 1.29, 3.99, 2, 1, frame);
  for (const x of [-2.34, -2.21]) p.box([.038, .6, .06], [x, 2.31, 3.91], silver, metal);
  for (let i = 0; i < 8; i++) {
    const angle = i * Math.PI / 4;
    p.box([.045, .27, .026], [-1.52 + .3 * Math.cos(angle), 3.07 + .3 * Math.sin(angle), 3.87], '#fffcee', { turn: [0, 0, angle], glow: .32 });
  }
  // Gallery location film, 13 s: eight horizontal ribs, opposing triangles and a single display.
  const screen = '#c5bfb1', pitch = .195, step = pitch * Math.sqrt(3) / 2;
  p.box([1.61, 1.38, .055], [1.36, 2.94, 1.17], '#414750');
  for (let row = 0; row < 8; row++) {
    const y = 2.35 + step * row;
    p.box([1.6, .035, .059], [1.36, y, 1.27], screen);
    if (row === 7) break;
    for (let i = 0; i < 16; i++) {
      const x = .58 + pitch * i/2, rises = (row+i)%2 === 0;
      p.bar([x, rises ? y : y+step, 1.24], [x+pitch/2, rises ? y+step : y, 1.24], .017, screen, {sides:4});
    }
  }
  block(p, 1.36, 2.36, 1.96, 1.1, 1.31, 1.94, '#f5f1ea');
  p.box([1.76, .07, .95], [1.36, 1.305, 2.36], dark);
  p.add(new THREE.CylinderGeometry(.39,.39,.018,8), [1.36,1.95,2.36], '#42414a', stone);
  p.add(new THREE.LatheGeometry([[.09,0],[.15,.04],[.17,.15],[.135,.24],[.046,.32],[.04,.45]]
    .map(([r,h]) => new THREE.Vector2(r,h)), 14), [1.36,1.96,2.36], '#c2d0c8');
  for (const [dx,h] of [[-.26,.88],[.07,1.16],[.29,.72]]) {
    const end = [1.36+dx,2.41+h,2.36];
    p.bar([1.36,2.4,2.36],end,.012,'#738950',{sides:5});
    p.add(new THREE.IcosahedronGeometry(.056),end,'#fbefd1');
  }
  for (const y of [1.35, 3.96]) p.box([7.41, .095, .15], [0, y, 3.81], frame, metal);
  p.box([7.87, .21, .64], [0, 4.13, 3.87], '#505655', metal);
}

// The cadastral outline wraps around a courtyard. Its four-storey height belongs to Chwiseongwan.
function* koreaHouse(p, [ring], low) {
  const wood = '#633826', dark = '#39261e', paper = '#eadac0';
  mass(p, ring, low, -.38, '#94897a', stone);
  function* hall(x, z, width, depth, eave, turn = 0, entrance = false) {
    const row = new Parts(), half = depth / 2, bays = Math.round(width / 3.45), pitch = width / bays;
    block(row, 0, 0, width + .7, depth + 1, low, -.28, '#b2a592', stone);
    block(row, 0, 0, width, depth - 1.4, -.28, eave, paper);
    for (const side of [-1, 1]) {
      const face = side * half;
      for (let i = 0; i <= bays; i++) {
        const a = i * pitch - width / 2;
        row.bar([a, -.29, face], [a, .02, face], .26, '#c2b59f', { end: .21 });
        row.bar([a, .02, face], [a, eave, face], .154, wood, { sides: 10 });
        row.box([.46, .25, 1.08], [a, eave - .46, face], dark);
        row.box([.78, .21, .65], [a, eave - .26, face], wood);
        if (i === bays) continue;
        const u = a + pitch / 2, door = entrance && Math.abs(u) < 3.6;
        const sill = door ? -.24 : .36, top = eave - .83, h = top - sill;
        row.box([pitch - .19, h + .21, .16], [u, sill + h/2, face - side * .61], dark);
        for (const k of [-1, 1]) {
          const c = u + k * pitch * .235;
          row.box([pitch * .42, h - .14, .13], [c, sill + h/2, face - side * .53], door ? '#704432' : '#ba9f7f');
          for (const j of range(7)) row.box([.04, h, .055], [c + (j-3)*pitch*.056, sill + h/2, face - side * .45], wood);
        }
        for (let j = 0; j < 6; j++) row.box([pitch-.28, .053, .06], [u, sill + j*h/5, face - side*.44], wood);
        if (entrance && side > 0 && i % 2 === 0) {
          row.bar([u, top, face], [u, top+.34, face], .14, '#ffbd6d', { glow: 2 });
          for (const y of [top, top+.34]) row.box([.3,.05,.3], [u,y,face], dark);
        }
      }
      for (const h of [.75,.14]) row.box([width+.36,.24,.37], [0,eave-h,face], wood);
    }
    yield;
    hanokRoof(row, width/2 + .94, half + 1.15, eave, !entrance, { gable: true, figures: false, rise: 5.11 - eave, curl: .54, rafters: [wood, paper] });
    yield;
    join(p, row, turn, x, 0, z);
    yield;
  }
  yield* hall(-9.45, 14.15, 28, 17.4, 3.57, Math.PI/2);
  yield* hall(10.17, 24.9, 19.1, 14.35, 3.47, 0, true);
  yield* hall(14, -7.2, 17.4, 14.2, 3.31);
  yield* hall(-6.9, -2.1, 23, 4.1, 3.16);
  // Tiled portico across the theatre's short end.
  yield;
  const porch = new Parts();
  hanokRoof(porch, 10.11, 3.36, 3.42, false, { rise: 1.47, gable: true, figures: false, rafters: [wood, paper] });
  join(p, porch, 0, -9.7, 0, 29.74);
  yield;
  block(p, -9.7, 29.1, 17.1, 2.4, -.35, 3.25, dark);
  p.box([18.3, .22, .62], [-9.7, 3.14, 30.76], wood);
  for (const a of [-16.15, -5.05]) {
    p.bar([a, 2.36, 31.04], [a, 2.8, 31.04], .19, '#ffbd6d', { glow: 3 });
    for (const y of [2.36, 2.8]) p.box([.39, .07, .39], [a,y,31.04], dark);
  }
  for (const a of [-18,-14.3,-10.6,-6.9,-3.2]) {
    p.bar([a,-.4,30.5], [a,3.25,30.5], .17, wood);
    p.box([.5,.32,.5], [a,-.14,30.5], '#bdb19e', stone);
  }
  p.box([17,.34,.38], [-10.6,2.9,30.5], wood);
  for (let i = 0; i < 4; i++) {
    const a = -16.15 + i*3.7;
    p.box([3.6,3.2,.36], [a,1.3,30.11], wood);
    p.box([3.26,2.63,.3], [a,1.12,30.42], dark);
    for (const j of range(17)) p.box([.047,2.5,.07], [a+(j-8)*.18,1.12,30.6], '#aa7751');
    for (const j of range(10)) p.box([3.15,.044,.07], [a,j*.24,30.62], wood);
  }
  for (const a of [-1.16, .31]) p.box([.29, 3.55, .38], [a, 1.38, 30.1], wood);
  p.box([2.52, .29, .48], [-.3, 2.9, 30.1], wood);
  steps(p,-10.6,30.47,8.2,-.26,10,.16,.33);
  steps(p,10.17,32,8.6,-.26,7,.16,.32);
  yield;
  // Recessed glass on the ground floor and timber screens above.
  block(p,29.3,21.9,11.9,32.2,low,17.4,'#68544a');
  const screen = new Parts();
  glazing(screen,0,0,30.8,.14,3.75,12,1,dark);
  for (let i = 0; i < 51; i++) screen.box([32,.135,.41],[0,4.02+i*.26,.17], '#956b52');
  for (const x of [-15.9,-8,0,8,15.9]) screen.box([.13,13.4,.4],[x,10.63,.23],dark);
  join(p,screen,-Math.PI/2,23.27,0,21.9);
}

// 후암교회 · NGII B0010000000R7HFCI. Local origin is the south corner of the east front.
function huam(parts, [hall, wing, entry], ground, local, spec) {
  const p = new Parts(), y = hall.baseY, x = hall.point[0] + 24.51, z = hall.point[1] + 2.44;
  const low = Math.min(-.5, ...[hall, wing, entry].flatMap(b => b.ring.map(([u, v]) => ground(u, v) - y - .4)));
  const zinc = '#c5cccb', dark = '#303740', blue = '#56878c', trim = '#a8babb';
  const box = (w, h, d, a, b, c, color, finish = metal) => p.box([w, h, d], [a, b, c], color, finish);
  const rear = [[0, -20.2], [-10.2, -20.2], [-10.1, -27.4], [-.7, -34.6], [5.9, -39], [10.5, -42.3],
    [14.1, -42.2], [17.9, -33.7], [18.3, -27.6], [18.3, -3.8], [0, -3.8]];
  mass(p, rear, low, 10, dark);
  mass(p, [[-10.2,-20.2],[-10.1,-27.4],[0,-32],[3,-20.2]], 9.9, 10.55, dark);
  const extrude = (shape, depth, front, color) => p.add(new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: false, curveSegments: 14,
  }), [0, 0, front - depth], color, metal);
  // Two staggered vaults. The right wing returns into the hillside behind the nave.
  const cap = (a, b, left, right, bottom) => new THREE.Shape().moveTo(a, bottom).lineTo(b, bottom)
    .lineTo(b, right).quadraticCurveTo(left > right ? b - 1 : a + 1, Math.max(left, right) - 2, a, left).closePath();
  extrude(cap(15.5, 31.3, 14, 3, low), 15.8, -11.3, dark);
  extrude(cap(0, 7.7, 15, 23.1, low), 32, 0, zinc);
  extrude(cap(7.7, 15.6, 19.6, 12.8, low), 32, -.9, '#aeb8ba');
  mass(p, [[0, -31], [15.6, -31], [15.6, -39], [10.5, -42.3], [5.9, -39]], 9.95, 14, silver);
  for (let i = 0; i < 9; i++) {
    box(.65, .8, .16, -8.9 + i, 8.65, -20.08, blue, glass);
    box(.87, 2.1, .19, -8.9 + i, 4.9, -20.07, blue, glass);
  }
  box(.23, 4.2, .24, 7.27, hall.heightM - 2.1, -.46, '#e2dfd2');
  box(2.2, .2, .25, 7.27, hall.heightM - .98, -.46, '#e2dfd2');
  for (let i = 0; i < 15; i++) {
    const a = i + .56, h = i < 8 ? 14.4 + Math.sqrt(a / 8) * 7.4 : 18.2 - (a - 8) ** 2 * .105;
    box(.038, h, .04, a, h / 2, i < 8 ? .012 : -.89, silver);
  }
  for (let i = 0; i < 10; i++) {
    const c = -3 - i * 2.85;
    box(.13, .77, .77, -.04, 13.8, c, dark);
    box(.14, .53, .53, -.06, 13.8, c, blue, glass);
    if (i < 6) box(.16, 7.1, .49, -.05, 8, c, '#45616b', glass);
  }
  // The head of the curtain wall follows the two vaults, with a step at the crest.
  for (const side of [0, 1]) {
    const front = side ? -.53 : .26;
    const head = Array.from({ length: 25 }, (_, i) => {
      const u = i / 24, t = side ? u : 1 - u;
      return [3.7 + 4 * (side + u), (side ? 13 : 14.7) + 4.4 * Math.sqrt(1 - t * t), front];
    });
    p.skin([head.map(([a]) => [a, 0, front]), head], '#76a7a6', glass);
    for (let i = 0; i <= 24; i += 6) {
      const [a, h] = head[i];
      box(.055, h, .06, a, h / 2, front + .025, trim);
    }
    for (const h of [9.4, 11.7, 14, 16.3]) {
      const span = head.filter(point => point[1] >= h);
      const a = span[0][0], b = span.at(-1)[0];
      box(b - a, .05, .06, (a + b) / 2, h, front + .025, trim);
    }
  }
  // The porch joins the south block via the two single-storey returns in B0010000.
  mass(p, [[-1.3, -18.1], [-9.6, -19.6], [-9.6, -20.2], [0, -20.2], [0, -18.1]], low, 3.82, silver);
  box(1.32, 3.8 - low, 8.25, -.65, (3.8 + low) / 2, -14, zinc);
  for (let i = 0; i < 7; i++) box(.09, 2.6, 1.04, -1.33, 1.9, -10.5 - i * 1.15, blue, glass);
  const radial = i => Math.PI * (i / 20 - .5);
  const arc = (h, r) => Array.from({ length: 21 }, (_, i) => [9 + r * Math.sin(radial(i)), h, -3.25 + r * Math.cos(radial(i))]);
  mass(p, arc(0, 5).map(([u,,v]) => [u, v]), 8.62, 8.79, trim, metal);
  p.skin([arc(low, 5), arc(8.7, 5)], '#50787e', glass);
  for (const h of [0, 2.6, 4.65, 6.7, 8.65]) p.skin([arc(h, 5.04), arc(h + .09, 5.04)], trim, metal);
  for (const [u,,v] of arc(0, 5.03)) box(.07, 8.7, .07, u, 4.35, v, silver);
  for (const u of [-4, 2.1, 5.7]) box(1.1, 5.2 - low, 1.4, u, (5.2 + low) / 2, 2, zinc);
  box(10.8, 1.1, 4, .85, 5.35, .7, zinc);
  box(3.9, 4.7, 9.9, -1.94, 2.28, -4.88, dark);
  for (let i = 0; i < 5; i++) box(.72, 3.25, .16, -3.45 + .76 * i, 1.66, .11, blue, glass);
  for (const h of [3.1, 5.9]) for (let i = 0; i < (h < 4 ? 10 : 9); i++)
    box(1.04, 1.5, .2, 16.4 + 1.17 * i, h, -11.26, '#526b75', glass);
  join(parts, p, (180 - spec.facing) * Math.PI / 180, x, y, z);
}

// 회현체육센터 가동 · Seoul Sports FID00000786/0. The top hall is set back behind a strip of glazing.
function sportsCentre(p, [ring], low) {
  const panel = '#b4b3ad', frame = '#a5afb5', steel = '#ccd0d2', blue = '#395b75';
  const box = (w, h, d, x, y, z, color, finish = metal) => p.box([w, h, d], [x, y, z], color, finish);
  const grid = (x, y, z, w, h, columns, rows) => {
    box(w, h, .14, x, y, z, blue, glass);
    for (let i = 0; i <= columns; i++) box(.07, h, .09, x + w * (i / columns - .5), y, z + .1, frame);
    for (let i = 0; i <= rows; i++) box(w, .065, .1, x, y + h * (i / rows - .5), z + .1, frame);
  };
  mass(p, ring, low, .22, '#777b7b', stone);
  mass(p, ring, .22, 5.44, panel, cement);
  // One hall. The recessed entrance, high lights and metal parapet share the same storey.
  grid(8.6, 2.82, 14.98, 17.5, 5.2, 12, 5);
  grid(-5.95, 1.52, 14.96, 11.4, 2.76, 8, 2);
  for (const x of [-6.74, -5.16]) {
    box(1.48, 2.38, .08, x, 1.4, 15.13, '#44596a', glass);
    box(.055, .64, .11, x + (x < -6 ? .54 : -.54), 1.38, 15.23, steel);
  }
  box(12.2, 1.76, 1.66, -6.15, 3.86, 14.43, panel, stone);
  for (let i = 0; i < 5; i++) box(12.18, .016, .03, -6.15, 3.12 + i*.35, 15.266, '#929697');
  box(12.2, .17, .32, -6.15, 5.5, 15.1, panel, stone);
  grid(-7.7, 5.08, 15, 2.5, .68, 3, 3);
  for (const [x,w] of [[-11.73,1.04],[-9.36,.82],[-3.25,6.4]])
    box(w, .68, .32, x, 5.08, 15.1, panel, stone);
  box(11.9, .19, 3.5, -6, 2.96, 16.3, steel);
  for (const x of [-11.52, -.5]) box(.23, 2.9-low, .23, x, (2.9+low)/2, 17.5, silver);
  box(31.2, .46, 23.6, 1.3, 5.67, .5, blue, glass);
  grid(1.3, 5.67, 12.3, 31.2, .46, 22, 1);
  box(31.6, 1.8, 24.1, 1.3, 6.8, .5, steel);
  for (let i = 0; i < 45; i++) box(.045, 1.78, .06, -14.1+i*.7, 6.8, 12.57, frame);
  for (const x of [-14.53,17.13]) for (let i=0;i<33;i++)
    box(.055, 1.78, .055, x, 6.8, -11+i*.72, frame);
  grid(-7.9, 7.08, 12.65, 10.4, .68, 7, 1);
  for (let i=0;i<6;i++) box(.24,3.52,1.5,25.44,2.52,-4.1+i*1.6,blue,glass);
  grid(-2.2, 2.62, -14.89, 16, 3.34, 8, 2);
}

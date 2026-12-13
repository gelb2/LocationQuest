// 정본: [남산 구역 이름 있는 건물](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-구역-이름-있는-건물)
import * as THREE from 'three';
import { Parts } from './parts.js';
import { bakeVerticalAO, chiseled, turnedProfile } from './mesh-utils.js';

export const namsanBuildings = {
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

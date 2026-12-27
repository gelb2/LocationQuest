// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 퇴계로 67 A동. 호텔과 독립된 업무동이며 남쪽 모서리가 도로를 따라 꺾인다.
import { Mason } from '../mason.js';
import { deck } from '../curtain.js';
import { block, glazed, grid, plain, shopfront, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, panels, plinth, rect, reveal, roof, soffit } from './parts-hotel4.js';
import { corner, parapet, returnSides, sill, skin, slots } from './parts-hotel4-lescape.js';

const office = [[7.95, 0], [32.4, -10.75], [31.75, -25.2], [12.5, -25], [12.6, -21], [1.45, -15.35]];
export const footprint = [office];

const offices = [[7.95, .3], [31.53, -9.9], [31.78, -25.16], [12.66, -25.02], [12.62, -20.64], [2, -14.55]];

function officeRoof(m, stone) {
  const y = 99.9, gray = m.finish('metal-cassette', '#bfc3bf'), blue = '#415761';
  roof(m, offices, y, 101.05, stone, m.finish('concrete', '#7a8571'), parapet);
  const edges = sides(offices), face = edges[0], left = edges.at(-1);
  m.slab(face, .35, face.L - .45, 101.05, 101.28, -2.5, 0, gray, 'flr');
  const n = m.fine ? 24 : 1, w = (face.L - .8) / n;
  for (let i = 0; i < n; i++) deck(m, face, .38 + w * i, .32 + w * (i + 1), 101.28, -2.5, 0, blue);
  plinth(m, rect(13.2, 31.45, -24.6, -16.65), y, y + 3.8, stone, gray);
  panels(m, 13.55, 30.95, -19.25, -17, y + 3.84, 15, 1, blue);
  panels(m, 13.55, 20.35, -24.25, -19.33, y + 3.84, 6, 2, blue);
  if (!m.fine) return;
  coolers(m, 23.6, 30.3, -24.1, -19.95, y + 3.81, .82, 2);
  for (const d of [2.4, 6.65, 10.9, 14.7]) {
    for (const u of [.56, 4.8, 7.71]) {
      const a = -2.1 - d;
      m.slab(left, u, u + .14, y, y + 1.75, a, -d, gray);
      m.sheet(left, [[u, y, a], [u + .14, y, a], [u + .14, y + 1.75, a], [u, y + 1.75, a]], gray, [0, 0, -1]);
    }
    deck(m, left, .35, 8.2, y + 1.75, -2.1 - d, -d, blue);
    for (let i = 1; i < 8; i++) deck(m, left, .35 + i * .98, .395 + i * .98, y + 1.78, -2.1 - d, -d, '#abb4b6');
  }
  for (const d of [5.55, 13.98]) {
    const p = m.on(left, 4.6, y, -d);
    coolers(m, p[0] - 1.1, p[0] + 1.1, p[2] - 1, p[2] + 1, y, 1.58);
  }
}

function officeGlass(m, f, east, stone) {
  const low = 13.2, high = 89.68, upper = 97.87;
  const row = { ...sill, rows: 24, storey: (high - low) / 24, wall: stone };
  grid(m, f, 0, 10.35, low, high, { ...row, cols: 3 });
  grid(m, f, 15.45, 23.28, low, high, { ...row, cols: 2, ends: [.36, 0], seed: 9 });
  glazed(m, f, 10.35, 15.45, low, 83.3, { ...skin, cols: 5, rows: 22, spandrel: .34, fin: .083 });
  grid(m, f, 10.35, 15.45, 83.3, high, { ...row, cols: 2, rows: 2, ends: [.12, .12] });
  grid(m, f, 0, 23.28, high, upper, { ...row, rows: 1, storey: upper - high,
    cols: 7, h: 4.72, w: 1.75, sill: 1.21, bar: 1.15 });
  slots(m, f, 0, 23.28, upper, 101.05, 4, stone);
  corner(m, f, east, 23.28, 4.98, low, upper, 26, stone);
  slots(m, f, 23.28, f.L, upper, 101.05, 1, stone);
  slots(m, east, 0, 4.98, upper, 101.05, 1, stone);
  grid(m, east, 4.98, east.L, low, high, { ...row, cols: 2, w: 1.95, ends: [3.11, .1], seed: 17 });
  grid(m, east, 4.98, east.L, high, upper, { ...row, cols: 2, rows: 1, w: 1.95, ends: [3.11, .1],
    h: 4.33, sill: 1.2, storey: upper - high });
  plain(m, east, 4.98, east.L, upper, 101.05, stone);
  for (const [a, b] of [[6.45, 7.35], [east.L - .9, east.L]]) {
    m.slab(east, a, b, 101.05, 105.75, -1.26, .02, stone, 'flr');
    plainBack(m, east, a, b, 101.05, 105.75, -1.26, stone);
  }
  m.slab(east, 6.45, east.L, 105.75, 106.68, -1.26, .02, stone, 'flrtu');
  plainBack(m, east, 6.45, east.L, 105.75, 106.68, -1.26, stone);
}

function plainBack(m, f, a, b, low, top, z, stone) {
  m.sheet(f, [[a, low, z], [b, low, z], [b, top, z], [a, top, z]], stone, [0, 0, -1]);
}

// 호텔의 동쪽 면. 모서리 유리 뒤쪽에는 좁은 세로창과 세 칸의 객실창이 있다.

// 통로 건너쪽 업무동. 바깥의 돌기둥과 안으로 물린 유리 사이가 비어 있다.
function officeLobby(m, stone, cap) {
  const [f, g, ...rest] = sides(office);
  returnSides(m, rest, -3.4, 13.2, stone, 4, 2.2);
  const panes = { ...skin, rows: 2, cols: 9, plane: -1.25, spandrel: .58 };
  plain(m, f, 0, f.L, -3.4, -.32, stone);
  plain(m, f, 0, 1.7, -.32, 13.2, stone);
  plain(m, f, 19.85, f.L, -.32, 13.2, stone);
  plain(m, f, 1.7, 19.85, 4.25, 6.05, stone);
  plain(m, f, 1.7, 19.85, 11.9, 13.2, stone);
  reveal(m, f, 1.7, 19.85, 6.05, 11.9, -1.25, 0, stone);
  glazed(m, f, 1.7, 19.85, 6.05, 11.9, panes);
  reveal(m, f, 1.7, 19.85, -.32, 4.25, -2.05, 0, stone);
  shopfront(m, f, 1.7, 19.85, -.32, 4.25, { plane: -2.05, bar: 3.24, bay: 1.65 });
  doors(m, f, 9.44, -.3, -2.02, 3.81, 3.31, { handles: true, frame: '#534a41' });
  plain(m, g, 0, g.L, -3.4, 13.2, stone);
  for (const u of [1.85, 6.85, 12.3, 17.6]) {
    block(m, f, u, u + .55, -.31, 4.25, -.58, .05, '#969897', steel, 'flrb');
  }
  m.floor(office, 13.2, cap);
}

export function akTower(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#e0e0df', .24, .31);
  const cap = m.finish('concrete', '#85857d');
  officeLobby(m, stone, cap);
  const [south, east, ...rear] = sides(offices);
  soffit(m, offices, 13.234, stone);
  officeGlass(m, south, east, stone);
  returnSides(m, rear, 13.2, 101.05, stone, 27, 1.62);
  officeRoof(m, stone);
  return m.build('AK타워 업무동');
}

// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#창덕궁)
// 연경당 안채와 사랑채. 정면을 본 사람의 오른쪽이 동쪽이다. 기단 높이는 지도 지면에서 따로 쟀다.
import { Mason, face } from '../mason.js';
import { ridge, skin } from './roof-palace.js';
import { beam, doors, flat, hall, nested, pane, PLAIN, post, stairs, stations, terrace } from './parts-palace.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1);
const east = x => face(x, 0, 1, 0), west = x => face(x, 0, -1, 0);
const wood = { ...PLAIN, gableBoard: '#dbcfb3', gableTrim: .238, paper: '#dfd7c7', board: '#855e44', panel: '#654434', lattice: '#724f38' };
const front = [2.4, 2.4, 2.45, 2.45, 2.5, 2.5];
const rear = [2.8, 2.26, 2.26, 2.26, 2.26, 2.26, 2.4, 2.4];
const inside = .93, outside = .16;
const stone = m => m.finish('stone', '#bdb5a6', .35, .4);

// 주련 판의 위치, 색과 걸쇠만 옮긴다. 사진에서 읽을 수 없는 시구는 쓰지 않는다.
function scrolls(m, f, row, y = 3.14) {
  if (!m.fine) return;
  for (const x of row) {
    beam(m, f, x - .081, x + .081, y - 1.12, y, .068, .122, '#e3dacc', 'flrtu');
    pane(m, f, x - .014, x + .014, y - .036, y - .016, .128, '#554839');
  }
}

function sill(m, f, a, b, y, h) {
  pane(m, f, a, b, y, h, .006, wood.panel);
  if (!m.fine) return;
  for (const t of [y, h - .049]) pane(m, f, a, b, t, t + .049, .037, wood.beam);
  const n = Math.max(2, Math.round((b - a) / .36));
  for (let j = 1; j < n; j++) {
    const u = a + j * (b - a) / n;
    pane(m, f, u - .021, u + .021, y + .049, h - .049, .033, wood.beam);
  }
}

// 안쪽은 네모난 머름 위로 문을 연다. 닫힌 창은 양옆의 회벽과 높이를 맞춘다.
function opening(m, f, a, b, y, h, leaves = 0, bottom = .24) {
  const top = h - .28, base = y + bottom, gap = (b - a) * (leaves ? .2 : .25);
  const plaster = (u, v, p, q) => pane(m, f, u, v, p, q, -.03, '#d9cdb6');
  sill(m, f, a, b, y, base);
  plaster(a, b, top, h);
  if (leaves) {
    plaster(a, a + gap, base, top);
    plaster(b - gap, b, base, top);
    doors(m, f, a + gap, b - gap, base, top, 0, wood, { leaves, sill: .055, latticePitch: .11 });
  } else {
    for (const x of [a, b - gap]) {
      pane(m, f, x, x + gap, base, top, 0, '#f6f3e7');
      if (!m.fine) continue;
      for (const u of [x, x + gap - .024]) pane(m, f, u, u + .024, base, top, .025, wood.door);
      pane(m, f, x + gap * .47, x + gap * .53, top - .18, top - .094, .031, '#493e31');
    }
  }
  if (!m.fine) return;
  beam(m, f, a, b, top, top + .064, -.043, .052, wood.beam, 'fu');
  for (const u of [a + gap, b - gap]) beam(m, f, u - .028, u + .028, base, top, -.07, .055, wood.beam, 'flr');
}

function deck(m, [x0, x1, z0, z1], y, base) {
  m.box(x0, x1, y - .135, y, z0, z1, m.finish('wood', '#7b5940', .29, .36), 'fblrtu');
  if (!m.fine || y - base < .17) return;
  const x = x1 - x0 > z1 - z0, length = x ? x1 - x0 : z1 - z0;
  const n = Math.ceil(length / 2.5);
  for (let j = 0; j <= n; j++) {
    const t = .13 + j / n * (length - .26);
    const u = x ? x0 + t : x0 + .13, v = x ? z1 - .13 : z0 + t;
    m.box(u - .088, u + .088, base, y - .135, v - .088, v + .088, stone(m), 'fblr');
  }
}

// 누마루 아래 세 장초석은 낮은 기단에서 시작한다. 창을 닫은 상태라 밖에 돌출된 난간은 없다.
function raisedRoom(m) {
  const floor = .91, bottom = -.19, x0 = 13.55, x1 = 16.05;
  const platform = m.finish('wood', '#71513b', .26, .32);
  m.box(x0, x1 + .08, floor - .18, floor, -1.12, 3.12, platform, 'fblrtu');
  for (const x of [x0, x1]) for (const z of [-1.05, 1, 3.05]) {
    const rect = r => [x - r, x + r, z - r, z + r];
    m.block(rect(.19), x === x1 ? bottom : outside, rect(.147), floor - .157, stone(m), 'fblrt');
  }
  function window(f, a, b) {
    sill(m, f, a, b, floor - .025, floor + .35);
    doors(m, f, a + .086, b - .086, floor + .35, 2.65, 0, wood, { leaves: 4, style: 'wanja', sill: 0 });
  }
  window(south(3.05), x0, x1);
  window(north(-1.05), -x1, -x0);
  window(east(x1), -3.05, -1);
  window(east(x1), -1, 1.05);
  if (m.fine) {
    // 누마루의 여닫이창 네 쪽마다 완자 사이를 메운 작은 사각을 반복한다.
    for (const [f, a, b] of [[east(x1), -3.05, -1], [east(x1), -1, 1.05], [south(3.05), x0, x1], [north(-1.05), -x1, -x0]]) {
      const span = (b - a - .172) / 4;
      for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) {
        const u = a + .086 + span * (j + .5), y = 1.531 + .437 * k;
        for (const d of [-1, 1]) {
          pane(m, f, u + d * .077 - .012, u + d * .077 + .012, y - .078, y + .078, .057, wood.lattice);
          pane(m, f, u - .089, u + .089, y + d * .077 - .011, y + d * .077 + .011, .062, wood.lattice);
        }
      }
    }
  }
  scrolls(m, east(x1), [-3.05, -1, 1.05], 2.622);
  // 대청 쪽에서 들어가는 면의 옆벽과 작은 창.
  pane(m, west(x0), -1.05, 3.05, outside, floor, .013, wood.panel);
  for (const z of [-1.05, 1]) opening(m, west(x0), z, z + 2.05, floor, 2.65, 2);
}

// 앞면은 왼쪽부터 회벽 위 창, 방, 물러앉은 문, 두 칸 대청, 누마루다.
function sarang(m) {
  const level = .72, high = 2.65, xs = stations(front).map(x => x + 8.7);
  const f = south(3.05), b = north(-1.05);
  sill(m, f, xs[0], xs[1], outside, .64);
  pane(m, f, xs[0], xs[1], .64, 1.73, 0, '#dacdb6');
  pane(m, f, xs[0], xs[1], 1.665, 1.753, .058, wood.post);
  doors(m, f, xs[0] + .1, xs[1] - .1, 1.73, high, 0, wood, { leaves: 4, sill: .09, latticePitch: .11 });
  doors(m, f, xs[1] + .1, xs[2] - .1, level, high, 0, wood, { leaves: 4, sill: .145, latticePitch: .12 });
  pane(m, f, xs[1], xs[2], outside, level, .006, wood.panel);
  opening(m, south(1), xs[2], xs[3], level, high, 2);
  opening(m, b, -xs[3], -xs[2], level, high, 2);
  for (const x of [xs[2], xs[3]]) post(m, [x, 1], level, high, .126, wood.post, { sides: 4 });
  for (const [f, a, b] of [[east(xs[2]), -3.05, -1], [east(xs[3]), -1, 1.05]]) {
    opening(m, f, a, b, level, high, 2);
  }
  pane(m, west(xs[0]), -1.05, 3.05, outside, high, -.012, '#d8cbb6');
  scrolls(m, f, xs, 2.622);
  scrolls(m, b, xs.slice(2).map(x => -x), 2.622);
  deck(m, [xs[2], xs[5], -1.09, 3.17], level, outside);
  deck(m, [xs[2], xs[5], -1.91, -1.09], level - .026, outside);
  if (m.fine) {
    // 대청을 통과해 보이는 마룻널과 가로 귀틀.
    for (let i = 0; i <= 8; i++) {
      const x = xs[3] + i * .6;
      m.box(x - .026, x + .026, level, level + .016, -1.085, 3.165, m.finish('wood', '#5b4232', .3, .4), 't');
    }
    for (const z of [-1.04, 1, 3.05]) {
      beam(m, south(z), xs[2], xs[5], high - .14, high + .045, -.105, .105, wood.beam, 'flrbu');
    }
  }
  // 남동쪽으로 낮아지는 지면을 따라 세 벌의 디딤돌 높이를 따로 잰다.
  for (const [x, y] of [[7.35, -.55], [9.75, -.66], [12.15, -.77]]) {
    stairs(m, south(3.9), x - .84, x + .84, outside, y, { count: 3, tread: .35, curb: 0 });
  }
  m.box(8.9, 9.28, -.92, -.14, 4.66, 5.04, stone(m));
  raisedRoom(m);
}

// 서쪽 끝방은 회벽 아래 전돌을 쌓고 두 짝 살창을 낸다.
function brickRoom(m, f, a, b) {
  const h = 1.94, band = 2.16;
  m.slab(f, a + .06, b - .06, inside, h, -.09, .094, m.finish('long-brick', '#94816c', .37, .54), 'flrt');
  sill(m, f, a, b, h, band);
  pane(m, f, a, b, band, 3.3, -.021, '#d7cbb6');
  doors(m, f, a + .48, b - .48, band, 3.07, 0, wood, { leaves: 2, sill: 0, latticePitch: .1 });
  if (m.fine) for (let j = 1; j < 10; j++) {
    const y = inside + (h - inside) * j / 10;
    pane(m, f, a + .064, b - .064, y - .009, y + .009, .099, '#cbb89d');
  }
}

function innerHouse(m) {
  const xs = stations(rear).map(x => x - 3.8), f = south(.3), back = north(-3.5), side = west(-13.25);
  const floor = 1.285, top = 3.26;
  deck(m, [-10.47, .85, -3.49, .46], floor, inside);
  deck(m, [-13.26, 5.73, -4.35, -3.5], floor - .032, inside);
  deck(m, [-14.05, -13.25, -4.35, 2.63], floor - .044, inside);
  deck(m, [-13.25, -10.45, -3.49, 2.51], floor, inside);
  // 안채 문을 열면 나란한 여닫이 문틀을 통해 안쪽 방이 보인다.
  if (m.fine) for (const x of [xs[1], xs[3], xs[6]]) opening(m, west(x), -3.48, -.99, floor, top);
  // 안채 대청은 마당 쪽에서 기둥 뒤로 물러난다.
  for (let k = 1; k < 5; k++) {
    opening(m, south(-1), xs[k], xs[k + 1], floor, top, k === 4 ? 2 : 0);
    post(m, [xs[k], -1], floor, top, .11, wood.post, { sides: 4 });
  }
  doors(m, f, xs[5] + .09, xs[6] - .09, floor, top, 0, wood, { leaves: 4, sill: .17 });
  for (let k = 0; k < 8; k++) opening(m, back, -xs[k + 1], -xs[k], floor, top, k === 7 || k === 4 || k === 2 ? 2 : 0);
  for (const [a, b] of [[-3.5, .3], [.3, 2.5]]) opening(m, side, a, b, floor, top);
  brickRoom(m, side, 2.5, 5.5);
  brickRoom(m, south(5.5), -13.25, -10.45);
  opening(m, east(-10.45), -2.5, -.3, floor, top);
  opening(m, east(-10.45), -5.5, -2.5, inside, top, 2, .77);
  const right = east(5.65);
  opening(m, right, 1.05, 3.5, floor, top);
  // 사랑방 뒤에서 두 칸이 더 뻗고, 그 옆에서 툇마루가 꺾인다.
  deck(m, [.85, 5.65, -3.49, -.91], floor, inside);
  deck(m, [5.66, 6.18, -4.35, -1.08], floor - .04, inside);
  pane(m, back, -5.65, -.85, inside, floor, -.018, wood.board);
  pane(m, north(-1.05), -6.15, -5.65, outside, 2.66, -.026, '#d8cbb6');
  doors(m, east(.86), 3.5, 4.34, floor - .036, 3.13, 0, wood, { style: 'plank', leaves: 1 });
  for (const z of [-4.36, -3.5]) post(m, [.86, z], floor - .036, 3.21, .086, wood.post, { sides: 4 });
  beam(m, east(.86), 3.46, 4.39, 3.12, 3.23, -.08, .087, wood.beam, 'fu');
  scrolls(m, side, [-3.5, .3, 2.5, 5.5]);
  scrolls(m, back, xs.map(u => -u));
  scrolls(m, f, xs.slice(1, 7));
  scrolls(m, south(5.5), [-13.25, -10.45]);
  m.box(-14.59, -14.071, inside, inside + .24, -2.12, -1.19, stone(m));
  m.box(-7.8, -6.8, inside, inside + .21, -4.68, -4.36, stone(m));
  for (const [x, low] of [[-7.06, .11], [-4.8, .026], [-2.54, -.049]]) {
    stairs(m, south(1.7), x - .82, x + .82, inside, low, { curb: 0, count: 4, tread: .3, foot: .22 });
  }
}

// 안채를 꺾어 지은 두 지점에서 팔작의 끝이 한 번 더 솟는다.
// 짧은 용마루에서 기존 물매 안으로 기와 양면을 물린다.
function endGable(m, f, reach, half, rise) {
  const peak = 6.238, foot = peak - rise, at = (x, y, d) => m.on(f, x, y, d);
  const end = reach + .27, finish = m.finish('roof-tile', '#5b6062', .35, .4);
  flat(m, [at(-half, foot, reach), at(half, foot, reach), at(0, peak, reach)], '#dbcfb3');
  const n = m.fine ? 4 : 1;
  for (const s of [-1, 1]) {
    const grid = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = s * half * (1 - t), y = foot + rise * t * (.78 + .22 * t);
      grid.push([[...at(x, y - .042, -.06), 0, t], [...at(x, y, end), end, t]]);
    }
    skin(m, grid, finish);
    for (let i = 0; i < n; i++) {
      const u = grid[i][1], v = grid[i + 1][1];
      flat(m, [u.slice(0, 3), v.slice(0, 3), [v[0], v[1] - .21, v[2]], [u[0], u[1] - .21, u[2]]], wood.door);
    }
    if (m.fine) {
      for (let j = 0; j < 3; j++) {
        const x = s * half * (.13 + j * .155);
        pane(m, f, x - .021, x + .021, foot, foot + rise * (.45 - j * .12), reach + .01, '#a29279');
      }
    }
  }
  pane(m, f, -half, half, foot - .12, foot + .032, reach + .023, wood.beam);
  ridge(m, [at(0, peak - .062, .04), at(0, peak, end + .028)], .26, .245, m.finish('roof-tile', '#53514e', .4, .35));
}

export function yeongyeongdang(lib, place) {
  const m = new Mason(lib, place);
  const body = { paint: wood, white: false, double: false, dragon: 0, pitch: .414 };
  const frame = { square: true, plate: 0, lintelH: .22, decor: false, fill: ['o', 'o', 'o', 'o'],
    bracket: { kind: 'ik', height: .22, out: .12, tiers: 0 } };
  const roof = { gable: .55, curl: .32, sweep: .19, eagle: 0, crest: .32, crestWide: .3 };
  // 넓은 장대석과 한 단 낮춘 누마루 아래 석판.
  terrace(m, [.81, 13.54, -2.09, 3.8], -1.29, outside, { cap: .16 });
  terrace(m, [13.61, 16.77, -1.75, 3.61], -1.34, -.19, { cap: .14 });
  terrace(m, [-15, .83, -4.79, 1.6], -.8, inside, { cap: .16 });
  terrace(m, [.83, 6.2, -4.72, -1.12], -.81, inside, { cap: .16 });
  terrace(m, [-15.2, -9.4, 1.6, 6.41], -1, inside, { cap: .16 });
  const out = nested(m, 8.7, 0, 1), back = nested(m, -3.8, 0, -1.6), wing = nested(m, -11.85, 0, 2.9, -Math.PI / 2);
  hall(out, { ...body, y: outside, levels: [{ ...frame, bays: [front, [2.05, 2.05]], h: 2.68, r: .13,
    eave: 1.25, bracket: { ...frame.bracket, kind: 'round' } }],
    roof: { ...roof, rise: 2.57, curl: .69, crest: .278 } });
  const bay = { ...frame, h: 2.55, r: .12, eave: 1.1 };
  hall(back, { ...body, y: inside, levels: [{ ...bay, bays: [rear, [2.5, 1.3]] }],
    roof: { ...roof, rise: 2.4, corners: { '-1': { axis: 8.05, run: 2.62, side: 1, hip: true } } } });
  hall(wing, { ...body, y: inside, levels: [{ ...bay, bays: [[2.2, 3], [2.8]] }],
    roof: { ...roof, rise: 2.4, corners: { '-1': { axis: 4.5, run: 3.12, side: -1 } } } });
  endGable(m, face(-11.85, -1.6, -1, 0), 1.55, 1.21, 1.32);
  endGable(m, face(3.25, -1.6, 0, -1), 2.32, 1.57, 1.52);
  sarang(m);
  innerHouse(m);
  return m.build('yeongyeongdang');
}

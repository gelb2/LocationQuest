// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#경복궁)
// 경복궁의 전각과 행각. 전각은 원점이 평면의 가운데이고, 행각은 근정전 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { balustrade, beam, cloister, flat, hall, nested, PAINT, pane, plaque, post, stairs, storey, terrace } from './parts-palace.js';
import { guardian, inclinedRail, roundBaseStone } from './stone-palace.js';
import { incenseBurner, ironBasin } from './courtyard-palace.js';
import { wingRoof } from './roof-palace.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1);

function courtRail(m, [west, east, back, front], y, [westStep, eastStep], upper = false) {
  // 항공사진에서 상월대 옆 난간이 끊긴 두 곳. 하월대까지 같은 축으로 통로를 낸다.
  const centres = [-1.45, 12.9];
  const border = [[south(front), west, east, 3.4], [north(back), -east, -west, 1.78],
    [face(west, 0, -1, 0), back, front, 1.65], [face(east, 0, 1, 0), -front, -back, 1.65]];
  for (const [f, a, b, gap] of border) {
    const at = u => { const [x, , z] = m.on(f, u, 0, 0); return [x, z]; };
    const steps = f.nx < 0 ? westStep : eastStep;
    const openings = f.nx ? centres.map(z => z * f.tz).sort((p, q) => p - q) : [0];
    if (f.nx) centres.forEach((z, i) => {
      stairs(m, face(f.ox + .1 * f.nx, z, f.nx, 0), -1.2, 1.2, y, steps[i], { curb: .3, foot: .08 });
    });
    let start = a + .22;
    const rail = end => balustrade(m, [at(start), at(end)], y, { pitch: 3.3, openEnds: true, tapered: true, lotus: f.nz > 0, post: .14 });
    for (const u of openings) {
      rail(u - gap);
      const side = u * f.tz > 0;
      const pair = f.nz > 0 ? ['an', 'bird'] : f.nz < 0 ? ['rat', 'turtle']
        : f.nx > 0 ? side ? ['camel', 'serpent'] : ['rabbit', 'dragon']
          : side ? ['monkey', 'wolf'] : ['rooster', 'tiger'];
      for (const s of [-1, 1]) guardian(m, ...at(u + s * gap), y, f.nx, f.nz, pair[upper ? 1 : 0]);
      start = u + gap;
    }
    rail(b - .22);
  }
  if (m.fine) for (const x of [west, east]) for (const z of [back, front]) {
    guardian(m, x, z, y, Math.sign(x) * Math.SQRT1_2, Math.sign(z) * Math.SQRT1_2, false);
  }
}

/** 근정전: 두 단 월대 위 중층 팔작지붕, 정면 5칸 측면 5칸, 다포. */
export function geunjeongjeon(lib, place) {
  const m = new Mason(lib, place), low = [-26.6, 26.6, -23.8, 32.4], high = [-22, 22, -19, 26.1], a = 1.35, b = 2.75, c = 3.55, s = 3;
  terrace(m, low, -1.4, a); terrace(m, high, a, b); terrace(m, [-17.4, 17.4, -12.9, 12.9], b, c, { cap: .28 });
  courtRail(m, low, a, [[.45, .19], [.31, .05]]);
  courtRail(m, high, b, [[a, a], [a, a]], true);
  for (const d of [-1, 1]) {
    incenseBurner(m, d * 10.36, b, 24.92);
    ironBasin(m, d * 23.27, a, 10.68);
  }
  for (const [z, y1, y0, animal] of [[32.5, a, -.4, 'haetae'], [26.2, b, a, 'horse']]) {
    const end = stairs(m, south(z), -s, s, y1, y0, { count: 7, tread: y0 < 0 ? .435 : .34, path: 1.6, carved: true });
    for (const x of [-3.4, 3.4]) {
      guardian(m, x, z + end - .16, y0, 0, 1, animal);
      inclinedRail(m, x, y0, z + end - .16, y1, z - .1);
    }
  }
  stairs(m, south(13), -2.6, 2.6, c, b);
  for (const d of [-1, 1]) stairs(m, face(d * 17.5, 0, d, 0), -1.25, 1.25, c, b, { curb: .28 });
  stairs(m, north(-13), -1.4, 1.4, c, b);
  for (const [z, y1, y0] of [[-23.9, a, .79], [-19.1, b, a]]) stairs(m, north(z), -1.4, 1.4, y1, y0);
  // 측면은 궁궐지의 17·11·11·11·17자 비율을 현존 길이 21m에 맞춘다. 위층에서 툇간만 줄인다.
  const middle = 21 * 11 / 67, end = 21 * 17 / 67;
  hall(m, {
    y: c, beasts: 7, pitch: .625, lowStop: true,
    paint: { panel: '#586260', door: '#476967', lattice: '#426665' },
    levels: [
      { bays: [[5.23, 6.36, 6.82, 6.36, 5.23], [end, middle, middle, middle, end]], h: 5.6, r: .36, solid: true, fill: ['f', 'd', 'd', 'd'], transom: 1.1, latticePitch: .295, decor: [true, 'short', 'short', 'short'], leaves: [[3, 4, 4], [3, 2, 2]], eave: 3.3, drop: .91, bracket: { height: 1.45, out: 1.35, tiers: 3, spine: true, between: [[3, 4, 4], [2, 2, 2]] }, roof: { run: 6.6, rise: 2.68, curl: .97, sweep: .6 } },
      { bays: [[3.6, 6.36, 6.82, 6.36, 3.6], [end - 1.65, middle, middle, middle, end - 1.65]], h: 2.5, r: .3, pitch: .69, solid: true, decor: 'short', fill: ['l', 'l', 'l', 'l'], leaves: [[2, 4, 4], [2, 2, 2]], eave: 3.3, bracket: { height: 1.45, out: 1.35, tiers: 3, spine: true, between: [[2, 4, 4], [1, 2, 2]] } },
    ],
    roof: { X: 18.62, rise: 8.54, ridgeLength: 23.6, gableDepth: 14.7, curl: 1.83, sweep: .6, eagle: 1.34, crest: .91 },
  });
  plaque(m, south(8.5), 0, 15.8, 1.83, 4.05, 1.34, '勤政殿', { thick: .098, rim: '#b94c42', ink: '#e4b75d', board: '#251e2b' });
  return m.build('geunjeongjeon');
}

/** 근정문: 중층 우진각지붕, 정면 3칸 측면 2칸, 다포. 칸마다 두짝 판문. */
export function geunjeongmun(lib, place) {
  const m = new Mason(lib, place), y = .60;
  terrace(m, [-9.1, 9.1, -5.3, 5.3], -1, y);
  stairs(m, south(5.4), -7, 7, y, -.09, { count: 3, tread: .41, path: 1.65, carved: true, guards: 'inner', curb: .52 });
  stairs(m, north(-5.4), -7, 7, y, .068, { count: 3, tread: .4, path: 1.6 });
  // 『궁궐지』의 아래층 정면 16자·18자·16자, 측면 12자·12자. 판문은 양옆과 가운데 기둥에 맞춘다.
  const side = 4.896, centre = 2.754, depth = 3.672, h = 4.59, head = 1.98;
  hall(m, {
    y, beasts: 7, pitch: .5,
    levels: [
      { bays: [[side, 2 * centre, side], [depth, depth]], h, r: .28, roundBase: true, exposed: true, coffer: 'full', fill: ['o', 'o', 'b', 'b'], eave: 2.2, drop: .24, bracket: { height: head, out: 1.22, tiers: 2, bands: true, between: [[3, 3], [3, 3]] }, roof: { X: 10.88, Z: 6.77, run: 4.4, rise: 2.02, curl: .51, sweep: .45 } },
      { bays: [[3.546, 2 * centre, 3.546], [2.8, 2.8]], h: 1.75, r: .24, fill: ['q', 'q', 'q', 'q'], eave: 2.3, bracket: { height: 1.1, out: 1, tiers: 2, bands: true, between: 3 } },
    ],
    roof: { X: 10.57, Z: 6.25, rise: 3.06, ridgeLength: 8.6, curl: .48, sweep: .45, eagle: .83, crest: .51 },
  });
  threeGates(m, y, { half: side + centre, centre, r: .29, top: h + head + .18, height: 4.08, lower: .65, open: 1.43, roundBase: true });
  // 공개된 모습에서 세 문은 열려 있다. 어칸의 인방과 두 줄 풍혈은 협문보다 높다.
  for (const [l, u, middle] of [[-side - centre, -centre], [-centre, centre, true], [centre, side + centre]]) {
    const lintel = middle ? 4.44 : 3.79;
    transom(m, l + .245, u - .245, y + lintel, { count: middle ? 9 : 8, rows: 2, height: h + 1.32 - lintel, lining: true });
  }
  const f = south(2.95), span = centre - .42;
  for (const t of [0, .7]) beam(m, f, -span, span, y + t, y + t + .11, -.068, .068, PAINT.post, t ? 'futlr' : 'ftlr');
  if (m.fine) for (let i = 0; i <= 22; i++) {
    const x = (span - .035) * (i / 11 - 1);
    beam(m, f, x - .029, x + .029, y + .11, y + .7, -.032, .032, PAINT.post, 'flr');
  }
  beam(m, south(0), -side - centre, side + centre, y + h + 1.32, y + h + head + .14, -.12, .12, PAINT.post, 'f');
  plaque(m, south(3), 0, y + 10.42, 1.35, 2.62, .93, '勤政門', { board: '#462620', ink: '#e4b75d', rim: '#a64c3c' });
  return m.build('geunjeongmun');
}
/** 가운데 기둥 줄에 어문과 양쪽 협문을 단다. 바깥 기둥은 측면에 이미 서 있다. */
export function threeGates(m, y, { half, centre, r, top, height, overhead = 0, roundBase = false, lower = 0, open = 0, studded = false }) {
  const f = south(0);
  // 먼 모형에서 측면의 기둥은 정면에서 두께가 없다. 판문 양끝부터 기둥 너비만큼 앞면을 남긴다.
  if (!m.fine) for (const x of [-half, half]) pane(m, f, x - r, x + r, y, y + height + .36, .065, PAINT.post);
  for (const x of [-centre, centre]) {
    if (m.fine) {
      post(m, [x, 0], y, y + top, r, PAINT.post, { top: r - .025 });
      if (roundBase) roundBaseStone(m, x, y, 0, r * 1.7, r * 1.35, m.finish('stone', '#bdb7aa', .3, .4));
    } else pane(m, f, x - r, x + r, y, y + top, .065, PAINT.post);
  }
  for (const [l, h] of [[-half, -centre], [-centre, centre], [centre, half]]) {
    const clear = height - (l < 0 && h > 0 ? 0 : lower);
    plankGate(m, l + r, h - r, y, y + clear, 0, open, studded);
    if (overhead && m.fine) beam(m, f, l, h, y + overhead, y + overhead + .18, -.15, .15, PAINT.beam, 'flru');
  }
}

// 문인방 위 궁판의 안상 풍혈은 앞뒤로 통한다. 그 위에 두 가로대를 놓고 사이에 홍살을 꽂는다.
export function transom(m, a, b, y, { count = 3, rows = 1, pitch = .34, height = .99, lining = false, painted = false } = {}) {
  const f = south(0), span = (b - a) / count, top = y + pitch * rows;
  if (!m.fine) {
    pane(m, f, a, b, y, top + .09, 0, PAINT.board);
    return;
  }
  const board = m.finish('wood', painted ? '#427967' : '#963d31', .2, .3), holes = [];
  for (let row = 0; row < rows; row++) for (let j = 0; j < count; j++) {
    const left = a + j * span;
    holes.push([[-1, 0], [-.9, .65], [-.4, .65], [0, 1], [.4, .65], [.9, .65], [1, 0], [.9, -.65], [.4, -.65], [0, -1], [-.4, -.65], [-.9, -.65]]
      .map(([u, v]) => [left + span * (.5 + .34 * u), y + pitch * (row + .52 + v * .34)]));
  }
  m.plate(f, [[a, y], [b, y], [b, top], [a, top]], holes, .04, board, { depth: .08, back: true });
  if (lining) for (const hole of holes) {
    // 근정문 풍혈 가장자리의 밝은 선. 구멍의 실루엣과 같은 곡선을 따른다.
    const u = (hole[0][0] + hole[6][0]) / 2, v = hole[0][1];
    const edge = (j, s) => m.on(f, u + (hole[j][0] - u) * s, v + (hole[j][1] - v) * s, .048);
    for (let k = 0; k < hole.length; k++) {
      const next = (k + 1) % hole.length;
      flat(m, [edge(k, 1), edge(next, 1), edge(next, 1.18), edge(k, 1.18)], painted ? '#dc9d55' : '#cdb889');
    }
  }
  if (painted) for (let j = 0; j < count; j++) {
    const l = a + j * span, r = l + span;
    for (const x of [l + .078, r - .078]) pane(m, f, x - .042, x + .042, y, top, .054, PAINT.blue);
    for (const v of [y, top - .03]) pane(m, f, l + .068, r - .068, v, v + .03, .06, PAINT.blue);
    for (const x of [l, r - .062]) pane(m, f, x, x + .062, y, top, .069, PAINT.post);
  }
  for (const y0 of [top, y + height - .09]) beam(m, f, a, b, y0, y0 + .09, -.09, .09, PAINT.beam, 'fut');
  const n = Math.round((b - a) / .22);
  for (let j = 0; j < n; j++) {
    const x = a + (j + .5) * (b - a) / n;
    beam(m, f, x - .034, x + .034, top + .09, y + height - .09, -.034, .034, PAINT.red, 'flr');
  }
}

/** 판문. 문짝을 문설주에 물리고 띠쇠, 널 사이 줄과 둥근 고리를 두 짝에 각각 단다. */
export function plankGate(m, a, b, y0, y1, z = 0, open = 0, studded = false) {
  const f = south(z), half = (b - a) / 2, h = y1 - y0, middle = (a + b) / 2;
  const post = PAINT.post, grain = '#592619', iron = '#45413a', hardware = { rough: .61, metal: .62 };
  beam(m, f, a - .05, b + .05, y1, y1 + .36, -.15, .16, open ? post : '#3f7462', 'fut');
  if (!m.fine) {
    if (!open) pane(m, f, a - .16, b + .16, y0, y1, 0, post);
    else for (const sign of [1, -1]) {
      const x = middle - sign * half;
      pane(m, f, x - .12, x + .12, y0, y1, 0, post);
      // 먼 쪽에서도 열린 문짝의 너비와 돌아간 각도를 남긴다.
      const leaf = face(x + sign * .07, z, sign * Math.sin(open), Math.cos(open));
      pane(m, leaf, 0, sign * (half - .084), y0 + .065, y1 - .03, 0, post);
    }
    return;
  }
  for (const x of [a, b]) beam(m, f, x - .115, x + .115, y0, y1, -.13, .13, post, 'flr');
  // 닫힌 판문의 맞댄 선 뒤에는 짙은 나무색을 넣는다. 열린 문의 통로는 비워 둔다.
  if (!open) pane(m, f, middle - .046, middle + .046, y0 + .065, y1, -.015, grain);
  for (const sign of [1, -1]) {
    const c = Math.cos(open), s = Math.sin(open), x = middle - sign * (half - .07);
    const leaf = face(x, z, sign * s, c), end = half - .084, height = y1 - (open ? .03 : 0), bottom = y0 + .065;
    const panel = (l, r, y, k, w, tone, finish) => pane(m, leaf, sign * l, sign * r, y, k, w, tone, finish);
    panel(0, end, bottom, height, 0, post);
    const boards = Math.max(4, Math.round(half / .34));
    for (let t = 1; t < boards; t++) {
      const u = end * t / boards;
      panel(u - .011, u + .011, bottom, height, .009, grain);
    }
    for (const at of studded ? [.12, .38, .64, .89] : [.16, .48, .82]) {
      const y = y0 + h * at;
      if (studded) {
        // 인정문은 널 위에 검은 쇠못을 네 줄로 박았다. 문짝 끝에 띠쇠를 짧게 보인다.
        panel(0, end * .17, y - .048, y + .048, .024, iron, hardware);
        const count = Math.round(end / .144);
        for (let j = 0; j < count; j++) {
          const u = end * (j + .59) / count;
          flat(m, [[-.04, 0], [-.022, .036], [.02, .036], [.04, 0], [.02, -.036], [-.022, -.036]].map(([a, b]) => m.on(leaf, sign * (u + a), y + b, .039)), '#292c2e', hardware);
          panel(u - .017, u + .013, y + .008, y + .022, .049, '#8a8982', hardware);
        }
        continue;
      }
      panel(0, end, y - .05, y + .05, .024, iron, hardware);
      panel(0, end * .2, y - .075, y + .075, .034, '#363535', hardware);
      for (let j = 0; j < boards; j++) {
        const u = end * (j + .48) / boards;
        panel(u - .025, u + .025, y - .025, y + .025, .04, '#8c7861', hardware);
      }
    }
    const cx = end - .14, cy = y0 + .43 * h;
    const arc = (j, r) => m.on(leaf, sign * (cx + r * Math.cos(j * Math.PI / 4)), cy + r * Math.sin(j * Math.PI / 4), .068);
    panel(cx - .055, cx + .055, cy + .045, cy + .18, .05, iron, hardware);
    for (let j = 0; j < 8; j++) flat(m, [arc(j, .07), arc(j, .1), arc(j + 1, .1), arc(j + 1, .07)], '#44423c', hardware);
  }
}

// 남행각의 근정문 쪽에서 문 한 칸을 열고 문설주와 양짝 널문, 현판을 단다.
function southGate(m, f, u, span, y, h) {
  const [x, , z] = m.on(f, u, y, 0);
  if (f.nz < .99 || z < 90 || Math.abs(x) > 13.8) return false;
  if (Math.abs(x) < 10.4) {
    // 쪽문과 근정문 사이를 화방벽으로 막는다. 안뜰 쪽은 일화문 옆에 목계단이 보인다.
    const a = u - span / 2, b = u + span / 2;
    m.slab(f, a, b, y, y + h - .3, -.055, .1, m.finish('stone', '#beb3a0', .34, .4), 'f');
    pane(m, f, a, b, y, y + h - .3, -.09, PAINT.post);
    return true;
  }
  const gate = nested(m, x, y, z, Math.atan2(f.nx, f.nz));
  plankGate(gate, -span / 2, span / 2, 0, h - .64, -.21, 1.41);
  plaque(gate, south(0), 0, h - .42, .43, 1.22, .42, x > 0 ? '日華門' : '月華門', { board: '#e3d6be', ink: '#231d1b', rim: '#7a4733' });
  stairs(gate, south(.55), -span / 2, span / 2, 0, x < 0 ? -.72 : -.64, { lip: 0, curb: .19 });
  return true;
}

// 정전 뜰에 현판을 내걸고 바깥으로 누를 내민다. 동·서 양쪽 모두 바깥을 지역 좌표 +x로 두었다.
function galleryLoft(m, x, z, ground, name) {
  const end = nested(m, x, ground, z, x > 0 ? 0 : Math.PI), room = nested(end, 6.8, 0, 0);
  const paint = PAINT, top = 1.52;
  const wood = room.finish('wood', '#785b3f', .25, .32);
  room.box(-3.1, 3.1, top - .25, top, -3.93, 3.93, wood, 'fblrtu');
  for (const u of [-3, 0, 3]) for (const v of [-3.75, 0, 3.75]) {
    if (u === 0 && v === 0) continue;
    post(room, [u, v], -.15, top, .22, paint.post, { sides: 4 });
    if (m.fine) room.block([u - .31, u + .31, v - .31, v + .31], -.65, [u - .24, u + .24, v - .24, v + .24], .35, room.finish('stone', '#b6b1a6', .3, .5), 'fblrt');
  }
  storey(room, { y: top, h: 2.41, paint, square: true, r: .18, plate: 0, base: false,
    bays: [[3, 3], [2.5, 2.5, 2.5]], fill: ['w', 'w', 'wdw', 'o'], leaves: 2 });
  wingRoof(end, 11.95, 5.28, 3.95, 2.85, paint);
  plaque(end, face(-4.02, 0, -1, 0), 0, 3.46, .29, 1.8, .62, name);
}

/** 근정전 서행각과 사정전·강녕전 서쪽 행각(융무루 포함). 좌표는 근정전 가운데가 원점이다. */
export function geunjeongWest(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[-8.02, 88.9, -2.5], [-54.8, 88.9, -2.45], [-54.6, -40.9, -.1], [-4.27, -40.8, -.18]], { half: 5.28, base: .65, innerBays: [14, 42, 16], middle: true, square: false, spur: true, bayAt: southGate, step: .8, h: 3.4, rise: 2.7, left: ['o', 'o', 'o'], right: ['c', 'j', 'psp'], levelCorners: true });
  galleryLoft(m, -54.7, 39.9, -1.79, '隆武樓');
  cloister(m, [[-49.6, -45.5, 0], [-49.6, -79.2, .6], [-4.81, -79.1, .5]], { half: 3.6, h: 2.9, rise: 2.1, bay: 3, left: ['sd', 'sdd'], right: ['b', 'dsd'], closed: [false, true], levelCorners: true });
  cloister(m, [[-49.6, -82.5, .65], [-49.4, -121.7, 1.35]], { half: 3.1, h: 2.7, rise: 1.9, bay: 3, left: 'sd', right: 'b', closed: [false, true] });
  cloister(m, [[-55.1, -116, 1.25], [-55, -172.4, 2.1]], { half: 3.2, h: 2.7, rise: 1.9, bay: 3, left: 'sd', right: 'b' });
  return m.build('geunjeong-west');
}
// 일화문과 근정문 사이. 안뜰에서 보이는 목계단을 널벽과 손스침 사이에 끼운다.
function eastSteps(m) {
  const x = 7.78, width = 1.44, y = -1.68, z = 85.16, run = 3.47, climb = 3.05, steps = 14;
  const side = face(x + width + .019, z, 1, 0), wood = '#925041';
  const slope = (f, offset, thickness, tone) => {
    const a = y + offset, b = a + climb;
    flat(m, [m.on(f, 0, a, 0), m.on(f, -run, b, 0), m.on(f, -run, b + thickness, 0), m.on(f, 0, a + thickness, 0)], tone);
  };
  const wall = face(x + width + .3, z, 1, 0);
  pane(m, wall, -run, 0, y, y + climb, 0, PAINT.board);
  if (!m.fine) {
    flat(m, [[x, y, z], [x + width, y, z], [x + width, y + climb, z + run], [x, y + climb, z + run]], wood);
    return;
  }
  for (let k = 0; k < steps; k++) {
    const back = z + k * run / steps, high = y + (k + 1) * climb / steps;
    beam(m, south(back), x, x + width, high - .066, high, 0, run / steps + .024, wood, 'utlr');
  }
  for (const f of [side, face(x - .019, z, 1, 0)]) {
    slope(f, 0, .24, PAINT.post);
    slope(f, .72, .115, PAINT.post);
    for (let j = 0; j < 6; j++) {
      const bottom = y + j * climb / 6;
      post(m, [f.ox, z + j * run / 6], bottom, bottom + .82, .068, PAINT.post, { sides: 4 });
    }
  }
}

/** 근정전 동행각과 사정전·강녕전 동쪽 행각(융문루 포함). */
export function geunjeongEast(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[7.32, 88.9, -2.2], [52.5, 89, -2.25], [53.4, -40.8, -.05], [5.07, -40.8, 0]], { half: 5.28, base: .57, innerBays: [14, 42, 16], middle: true, square: false, spur: true, bayAt: southGate, step: .8, h: 3.4, rise: 2.7, left: ['c', 'j', 'psp'], right: ['o', 'o', 'o'], levelCorners: true });
  eastSteps(m);
  galleryLoft(m, 53, 39.7, -1.75, '隆文樓');
  cloister(m, [[50.4, -45.4, .1], [50.9, -79.1, .65], [7.21, -79, .75]], { half: 3.6, h: 2.9, rise: 2.1, bay: 3, left: ['b', 'dsd'], right: ['sd', 'sdd'], closed: [false, true], levelCorners: true });
  cloister(m, [[51, -82.4, .7], [51.5, -125, 1.4]], { half: 3.5, h: 2.7, rise: 2, bay: 3, left: 'b', right: 'sd', closed: [false, true] });
  return m.build('geunjeong-east');
}
// 사정문의 네모 초석. 네 면에 반원 쇠시리를 돌리고 윗면을 원기둥보다 넓은 원형 조좌로 다듬었다.
function gateFoot(m, x, y, z, stone) {
  const square = r => [x - r, x + r, z - r, z + r];
  const layers = [[-.014, .341], [.062, .341], [.072, .371], [.099, .383], [.127, .371], [.138, .341], [.189, .328]];
  for (let i = 1; i < layers.length; i++) {
    const [lo, a] = layers[i - 1], [hi, b] = layers[i];
    m.block(square(a), y + lo, square(b), y + hi, stone, i === layers.length - 1 ? 'fblrt' : 'fblr');
  }
  const foot = (i, h, r) => [x + r * Math.cos(i * Math.PI / 6), y + h, z + r * Math.sin(i * Math.PI / 6)];
  const rim = [];
  for (let i = 0; i < 12; i++) {
    const a = foot(i, .252, .247), b = foot(i + 1, .252, .247);
    rim.push(a);
    m.poly([foot(i, .186, .27), foot(i + 1, .186, .27), b, a], stone, [a[0] - x, .08, a[2] - z]);
  }
  m.poly(rim, stone, [0, 1, 0]);
}

/** 사정문. 실록사전에 실린 현존 문루의 어칸과 협칸 너비를 기둥 중심 사이의 거리로 쓴다. */
export function sajeongmun(lib, place) {
  const m = new Mason(lib, place), y = .75;
  const half = 4.61, centre = 1.845, depth = 2.38;
  terrace(m, [-5.6, 5.6, -4.6, 4.6], -.8, y);
  for (const f of [south(4.7), north(-4.7)]) stairs(m, f, -4.2, 4.2, y, f.nz > 0 ? -.04 : .17, { curb: .3, foot: .12 });
  hall(m, {
    y, pitch: .5, double: false, dragon: 0,
    levels: [{
      bays: [[half - centre, 2 * centre, half - centre], [depth, depth]], h: 3.9, r: .22, base: false,
      fill: ['o', 'o', 's', 's'], eave: 2.32, drop: .28,
      bracket: { kind: 'ik', height: .6, out: .45, tiers: 1 },
    }],
    roof: { rise: 3.4, gable: 0, over: 1.04, rake: { span: 10.7, depth: 8.75 }, curl: .15, sweep: .1, eagle: 0, crest: .6, down: .4 },
  });
  if (m.fine) {
    const stone = m.finish('stone', '#bdb7aa', .3, .4);
    for (const x of [-half, -centre, centre, half]) for (const z of [-depth, 0, depth]) gateFoot(m, x, y, z, stone);
  }
  threeGates(m, y, { half, centre, r: .22, top: 3.9, height: 3 });
  plaque(m, south(depth), 0, y + 3.75, .5, 1.9, .7, '思政門');
  return m.build('sajeongmun');
}

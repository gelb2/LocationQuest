// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#창덕궁)
// 창덕궁의 전각과 행각. 전각은 원점이 평면의 가운데이고, 행각은 인정전 윤곽의 가운데를 원점으로 하는 한 틀의 좌표로 짓는다. y 0은 건물 바닥값이다.
import { Mason, face } from '../mason.js';
import { beam, cloister, doors, flat, forecourt, hall, nested, PAINT, pane, plaque, post, stairs, terrace } from './parts-palace.js';
import { haetae } from './stone-palace.js';
import { bronzeBasin } from './courtyard-palace.js';
import { plankGate, threeGates, transom } from './gyeongbokgung.js';

const south = z => face(0, z, 0, 1), north = z => face(0, z, 0, -1), east = x => face(x, 0, 1, 0), west = x => face(x, 0, -1, 0);

/** 좌우로 솟는 용마루에 맞춘 오얏꽃 동판. 인정전에 다섯 송이, 인정문에 세 송이. */
function blossoms(m, top, xs, scale, half) {
  const copper = { rough: .49, metal: .48 };
  for (const f of [south(.233), north(-.233)]) for (const x of xs) {
    const y = top + .4 * scale + .25 * (x / half) ** 2;
    const at = (a, r, w) => m.on(f, x + r * scale * Math.sin(a), y + r * scale * Math.cos(a), w);
    for (let i = 0; i < 5; i++) {
      const a = i * 2 * Math.PI / 5;
      flat(m, [at(a, .025, .01), at(a - .61, .26, .01), at(a - .29, .397, .01), at(a + .29, .397, .01), at(a + .61, .26, .01)], '#72573b', copper);
      flat(m, [at(a, .09, .018), at(a - .37, .28, .018), at(a, .335, .018), at(a + .37, .28, .018)], '#bb945c', copper);
    }
  }
}

/** 인정전: 낮은 두 단 월대 위 중층 팔작지붕, 정면 5칸 측면 4칸, 다포. 용마루에 오얏꽃 무늬 다섯, 황색 창호. */
export function injeongjeon(lib, place) {
  const m = new Mason(lib, place), y = 1.88, door = { door: '#b0905a', lattice: '#c5aa7c', panel: '#405c4d', paper: '#d2c7a5' };
  // 인정전 뒤쪽 기단 모서리의 지면은 바닥값보다 1.17m 높다. 앞 계단은 반대로 1.2m 낮은 뜰까지 내린다.
  const lower = .08, upper = 1.33;
  terrace(m, [-19.4, 19.4, 8.6, 27.9], -2, lower);
  terrace(m, [-16.6, 16.6, -13, 22.7], -1.8, upper);
  terrace(m, [-14.6, 14.6, -10.8, 10.8], upper, y);
  for (const x of [-18.28, 18.28]) bronzeBasin(m, x, lower, 27);
  stairs(m, south(28), -3.1, 3.1, lower, -1.2, { path: 1.5, foot: .25, carved: true });
  stairs(m, south(22.8), -3.1, 3.1, upper, lower, { path: 1.5, carved: true });
  stairs(m, south(10.9), -2.4, 2.4, y, upper);
  for (const f of [east(16.7), west(-16.7)]) stairs(m, { ...f, oz: 17 }, -1.2, 1.2, upper, lower, { curb: .3 });
  const top = hall(m, {
    y, beasts: 9, pitch: .56, paint: door,
    levels: [
      { bays: [[4.73, 4.73, 6.28, 4.73, 4.73], [4.2, 4.6, 4.6, 4.2]], h: 4.9, r: .33, roundBase: true, solid: true, fill: ['rrgrr', 'rrgrr', 'r', 'r'], leaves: [[3, 3, 4], [3, 3]], transom: 1, eave: 2.9, drop: .26, bracket: { height: 1.3, out: 1.2, tiers: 3, between: [[2, 2, 3], [2, 2]] }, roof: { X: 17.62, run: 5.6, rise: 2.94, curl: 1.49, sweep: .55 } },
      { bays: [[3.15, 4.73, 6.28, 4.73, 3.15], [2.8, 4.6, 4.6, 2.8]], h: 2.2, r: .28, solid: true, fill: ['l', 'l', 'l', 'l'], leaves: [[2, 3, 4], [2, 3]], eave: 2.9, bracket: { height: 1.3, out: 1.2, tiers: 3, between: [[1, 2, 3], [1, 2]] } },
    ],
    roof: { X: 16.59, rise: 7.38, ridgeLength: 20.8, gableDepth: 14.2, curl: 1.76, sweep: .55, eagle: 1.12, crest: .84, variant: 'curl' },
  });
  if (m.fine) blossoms(m, top, [-6.8, -3.4, 0, 3.4, 6.8], 1, 9.15);
  plaque(m, south(7.6), 0, y + 11.85, 1.54, 2.94, 1.02, '仁政殿', { thick: .112, rim: '#8e4332', ink: '#e4b75d', board: '#322323' });
  return m.build('injeongjeon');
}

// 인정문의 청회색 전돌 바닥을 가로지르는 문지방. 오른쪽 협문에만 널을 걸쳐 놓았다.
function gateFloor(m, y) {
  const brick = m.finish('long-brick', '#898885', .38, .48);
  m.box(-6.47, 6.47, y, y + .015, -4.4, 4.4, brick, 't');
  if (!m.fine) return;
  const wood = m.finish('wood', '#a68868', .28, .42), dark = m.finish('wood', '#614635', .28, .42);
  for (const s of [-1, 1]) {
    const f = s > 0 ? south(.18) : north(-.18);
    m.sheet(f, [[3.74 * s, y + .295, 0], [5.29 * s, y + .295, 0], [5.29 * s, y + .016, 2.91], [3.74 * s, y + .016, 2.91]], wood, [0, 1, .1]);
    for (const x of [3.74, 5.29]) m.sheet(f, [[x * s, y + .015, 0], [x * s, y + .295, 0], [x * s, y + .016, 2.91]], dark, [Math.sign(x - 4) * s, 0, 0]);
  }
  m.box(3.74, 5.29, y + .015, y + .295, -.18, .18, wood, 'tlr');
}

/** 인정문: 단층 팔작지붕, 정면 3칸 측면 2칸, 다포. */
export function injeongmun(lib, place) {
  const m = new Mason(lib, place), y = .8;
  terrace(m, [-8.78, 8.78, -4.9, 4.9], -1, y, { courses: 2 });
  // 어도는 세 단, 양옆은 다섯 단이다. 소맷돌 끝에 돌짐승 한 쌍을 둔다.
  for (const [a, b] of [[-8.88, -2.72], [2.72, 8.88]]) stairs(m, south(5), a, b, y, .275, { count: 5, tread: .34, curb: 0, foot: 1.275 });
  stairs(m, south(5), -2.31, 2.31, y, .38, { count: 3, tread: .36, curb: .41, foot: 1.38 });
  for (const x of [-2.515, 2.515]) haetae(m, south(5), x, y + .16, .54, 1.33, true);
  const stone = m.finish('stone', '#b5b09f', .35, .47);
  m.sheet(south(6.08), [[-2.72, .38, 0], [2.72, .38, 0], [2.72, .275, .62], [-2.72, .275, .62]], stone, [0, 1, .17]);
  forecourt(m, south(6.7), .275, 8.88, 3.2, -.29, .259);
  stairs(m, north(-5), -8.6, 8.6, y, .605, { count: 1, tread: .39, curb: 0, foot: 1.605 });
  forecourt(m, north(-5.39), .605, 8.6, 4.9, .313, -.166);
  gateFloor(m, y);
  // 『궁궐지』 창덕궁. 어칸 15자 5치, 협칸 13자 5치, 측면 13자씩, 기둥 15자 3치.
  const centre = 2.3715, side = 4.131, depth = 3.978, h = 4.6818;
  const top = hall(m, {
    y, beasts: 5, pitch: .432, paint: { arm2: '#357759', tongue: '#34775f', beam: '#436956', dot: '#dbb780' },
    levels: [{ bays: [[side, 2 * centre, side], [depth, depth]], exposed: true, h, r: .27, roundBase: true, fill: ['o', 'o', 'a', 'a'], eave: 2.2, drop: .24,
      bracket: { height: 1.1, out: .95, tiers: 2, bands: 'flower', spine: true, between: [[2, 3], [1, 1]] } }],
    roof: { X: 10, Z: 6.54, rise: 3.8, ridgeLength: 13.1, gableDepth: 7.0, curl: .97, sweep: .42, eagle: .93, crest: .75 },
  });
  if (m.fine) blossoms(m, top, [-3.25, 0, 3.25], .78, 6.45);
  const half = side + centre, height = 3.88;
  // 안쪽에서는 네 단의 널 사이마다 가로대가 드러난다.
  if (m.fine) for (const f of [west(half), east(-half)]) for (const u of [-depth, 0]) {
    for (let i = 0; i < 4; i++) {
      const base = y + .16 + i, l = u + .28, r = u + depth - .28;
      pane(m, f, l, r, base + .055, base + .89, .063, '#dbac8d');
      pane(m, f, l + .033, r - .033, base + .083, base + .862, .074, '#995142');
      if (i < 3) beam(m, f, l - .09, r + .09, base + .89, base + 1.05, .025, .131, PAINT.post, 'fut');
    }
  }
  threeGates(m, y, { half, centre, r: .3, top: h + 1.2, height, lower: .35, roundBase: true, open: 1.54, studded: true });
  for (const [a, b, count] of [[-half, -centre, 2], [-centre, centre, 3], [centre, half, 2]]) {
    const level = height + .36 - (count === 3 ? 0 : .35);
    beam(m, south(0), a + .19, b - .19, y, y + .245, -.16, .16, '#87392f', 'fbt');
    const sideGap = count === 3 ? .234 : .684;
    transom(m, a + sideGap, b - sideGap, y + level, { count, pitch: .407, height: h + 1.18 - level, lining: true, painted: true });
    if (m.fine && count === 2) for (const [l, r] of [[a + .23, a + sideGap], [b - sideGap, b - .23]]) {
      beam(m, south(0), l, r, y + level + .407, y + level + .497, -.09, .09, PAINT.post, 'fut');
      for (let j = 0; j < 3; j++) {
        const x = l + (j + .5) * (r - l) / 3;
        beam(m, south(0), x - .031, x + .031, y + level, y + h + 1.18, -.034, .034, PAINT.red, 'flr');
      }
    }
  }
  plaque(m, south(depth), 0, y + h + .16, 1.15, 2.2, .79, '仁政門', { ink: '#f7e5c2', rim: '#6b5844', board: '#2a241d', thick: .105 });
  return m.build('injeongmun');
}

// 마당에서 보이는 서북쪽 네 칸. 북쪽부터 벽, 두 짝 문, 높은 창 두 개다.
function incenseRoom(m, f, u, span, y, h, z) {
  const l = u - span / 2, r = u + span / 2, top = y + h - .3;
  pane(m, f, l, r, y, top, 0, '#af6b56');
  if (z < 0) return;
  const bottom = z < 3 ? y + .16 : y + 1.32, w = span * (z < 3 ? .205 : .28);
  doors(m, f, u - w, u + w, bottom, top - .13, .06, { ...PAINT, paper: '#4b655b', lattice: '#32483c' }, { leaves: 2, sill: z < 3 ? .34 : .04 });
  if (m.fine) {
    for (const c of [u - w, u + w]) beam(m, f, c - .07, c + .07, bottom, top, 0, .17, PAINT.post, 'flr');
    pane(m, f, u - w - .07, u + w + .07, bottom - .12, bottom, .16, PAINT.post);
  }
}

// 선정전 쪽 담의 네모난 구멍 안으로 나무와 하늘이 보이는 부분만 열어 둔다.
function eastCourtWall(m, f, u, width, y, h) {
  const [, , z] = m.on(f, u, y, 0);
  if (z < -11) return false;
  const a = u - width / 2, b = u + width / 2;
  if (f.nx < 0) {
    const low = y + 1.09, high = y + h - .62;
    m.slab(f, a, b, y, low, -.15, .12, m.finish('stone', '#968e84', .36, .45), 'flt');
    beam(m, f, a, b, low, low + .14, -.1, .13, PAINT.post, 'ft');
    beam(m, f, a, b, high, y + h - .3, -.09, .12, PAINT.board, 'fu');
    for (const x of [a, b]) beam(m, f, x - .1, x + .1, low + .14, high, -.08, .08, PAINT.post, 'flr');
  }
  return true;
}

// 서행각의 숭범문과 동행각의 광범문은 인정전 앞에서 서로 마주 본다.
// 행각의 지붕은 끊지 않고 바깥 기둥 사이에 주칠 판장 두 짝과 풍혈, 홍살을 낸다.
function passage(m, f, u, span, y, h) {
  const [x, , z] = m.on(f, u, y, 0);
  if (x < 0 && f.nx > 0 && z < 11.16) {
    incenseRoom(m, f, u, span, y, h, z);
    return true;
  }
  if (Math.abs(z - 17.1) > 1.1 || x * f.nx < 0) return false;
  const door = nested(m, x, y, z, Math.atan2(f.nx, f.nz)), w = span / 2;
  plankGate(door, -w, w, 0, 2.13, 0, 1.49);
  transom(door, -w, w, 2.49, { count: 8, height: .52, pitch: .2 });
  stairs(door, south(.55), -w, w, 0, x < 0 ? -1.355 : -.54, { lip: 0, curb: .2 });
  const back = 2 * (x < 0 ? 4.05 : 3.75) + .55;
  stairs(door, north(-back), -w, w, 0, x < 0 ? -.88 : -.52, { lip: 0, curb: .2 });
  return true;
}

/** 인정전 서행각과 인정문 서쪽 남행각. */
export function injeongWest(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[-5.83, 69, -.1], [-36, 69, -.6]], { half: 3.65, courses: [[.38]], bay: 2.89, h: 3.1, rise: 2.1, left: 'o', right: 'i', innerBays: [10], spur: true, closed: [false, false] });
  cloister(m, [[-40, 72.6, -1.2], [-40.4, -4.2, .2]], { half: 5.2, courses: [[-.47, -.17, .14, .53, 1.2]], h: 3.3, rise: 2.8, innerBays: [19], middle: true, spur: true, bayAt: passage, left: 'o', right: 'i' });
  return m.build('injeong-west');
}
/** 인정전 동행각과 선정전 둘레 행각, 선정전 앞 복도각. */
export function injeongEast(lib, place) {
  const m = new Mason(lib, place);
  cloister(m, [[7.63, 69, -.9], [33.5, 68.8, -.6]], { half: 3.7, bay: 2.5, h: 3.1, rise: 2.1, left: 'i', right: 'o', innerBays: [10], spur: true, closed: [false, false] });
  cloister(m, [[37.1, 72.4, -.55], [36.8, 8.3, -.5]], { half: 4.9, h: 3.3, rise: 2.7, innerBays: [18], middle: true, spur: true, bayAt: passage, left: 'i', right: 'o' });
  cloister(m, [[38.1, 8.3, -.5], [38.1, -30.4, 1.1]], { half: 3.5, courses: [[.27, .73, 1.22, 1.9]], h: 2.9, rise: 2.1, bay: 3, left: 'b', right: 'sd', bayAt: eastCourtWall, closed: [false, true] });
  cloister(m, [[34.8, -12.3, .1], [16.4, -12.3, .6]], { half: 2.05, courses: [[1.35]], eave: .8, h: 2.6, rise: 1.3, left: 'b', right: 's', closed: [false, false] });
  cloister(m, [[41, -27.4, .7], [87, -27.4, 0]], { half: 2.95, courses: [[1.4, 1.07, .73]], eave: .9, h: 2.7, rise: 1.8, bay: 3, left: 'sd', right: 'b', closed: [false, true] });
  cloister(m, [[82, -30, .05], [82, -43.8, .2]], { half: 3, courses: [[.86]], eave: .9, h: 2.7, rise: 1.8, bay: 3, left: 's', right: 'sd', closed: [false, true] });
  cloister(m, [[41.4, 6.6, -.5], [67.9, 6.5, -.5]], { half: 2.75, eave: .9, h: 2.8, rise: 1.7, bay: 3, left: 'dsb', right: 'sd', closed: [false, true] });
  cloister(m, [[56.2, 4, -.45], [56.2, -10.8, -.35]], { half: 3.2, eave: .9, h: 3.2, rise: 1.9, bay: 3, left: 'o', right: 'o', closed: [false, true], paint: {} });
  return m.build('injeong-east');
}

export { yeongyeongdang } from './yeongyeongdang-palace.js';
export { yeonghwadang } from './yeonghwadang-palace.js';

// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#호텔별-근거)
// 논현로 본관과 뒤 골목 별관 사이로 중정이 두 곳 들어간다.
import { Mason, front } from '../mason.js';
import { block, glazed, plain, shopfront, sides, steel, wall } from './parts-hotel.js';
import { coolers, doors, plinth, pool, rect, roof, surface } from './parts-hotel4.js';

const wing = [[0, -.85], [42.25, 0], [42.9, -22.75], [.4, -23.85]];
const rear = [[15.15, -23.45], [28.95, -23.1], [28.95, -25.9], [18, -26.05],
  [18.3, -37.4], [39.2, -36.15], [39.45, -48.45], [15.2, -48.95]];
export const footprint = [[...wing.slice(0, 3), ...rear.slice(1), rear[0], wing[3]]];

function skyline(m, stone) {
  const y = 58.05;
  roof(m, wing, y, 59.27, stone, m.finish('concrete', '#d4d0bf'));
  plinth(m, rect(14.25, 28.85, -21.2, -10.25), y, 61.85, stone, m.finish('concrete', '#cdbfa9'));
  for (const x of [3.8, 29.75]) {
    coolers(m, x, x + 9.55, -19.4, -12.65, y, 1.55, 4);
    coolers(m, x, x + 9.55, -10.85, -5.2, y, 1.55, 4);
  }
  if (m.fine) {
    coolers(m, 17.2, 20.9, -19.6, -15.95, 61.85, 1.25, 2);
    coolers(m, 23, 26.35, -16.55, -12.8, 61.85, 1.35, 2);
  }
}

// 논현로 사진에서 잰 흰 차양의 시작과 끝. 기준은 왼쪽 돌벽이다.
const screens = [
  [[3.31, 11.31], [14.24, 18.1], [20.94, 24.9], [31.1, 35.5], [38.18, 41.5]],
  [[3.31, 11.18], [17.37, 24.9], [28.16, 32.12], [35.18, 39.18]],
  [[.56, 4.03], [9.41, 14.35], [15.58, 21.09], [24.63, 28.4], [31.1, 39.18]],
  [[.56, 4.03], [9.41, 25.1], [31.1, 39.18]],
  [[.56, 4.03], [7.64, 21.09], [24.38, 28.43], [31.37, 35.1], [38.36, 41.5]],
  [[3.25, 11.11], [17.37, 24.9], [28.16, 41.5]],
  [[.56, 4.3], [10.41, 14.47], [17.37, 24.9], [28.16, 41.5]],
  [[3.31, 11.17], [14.54, 18.15], [21.04, 24.9], [31.1, 35.09], [38.23, 41.5]],
];
// 세로로 긴 날개와 화분은 같은 층에서도 위치가 다르다.
const fins = [
  [[3.31, 4.96]], [[37.67, 39.18]], [[9.41, 10.98], [31.1, 32.72]],
  [[1.91, 3.93], [14.29, 15.51], [31.1, 32.21]], [[34.05, 35.1]], [],
  [[17.37, 18.77]], [[3.31, 4.96], [21.04, 22.46]],
];
const bushes = [
  [7.99, 19.48, 33.94], [5.77, 15.1, 34.15, 39.7], [6.19, 19.32, 28.39],
  [6.47, 19.36, 33.68], [1.84, 9.9, 19.45, 33.25], [5.63, 19.49, 28.77],
  [13.45, 19.25, 31.75, 37.5], [5.35, 15.72, 19.38, 29.11, 37.07], [15.93, 26.92, 32.03],
];
const frame = '#373a3f', glazing = ['#52677f', '#657990', '#738aa4', '#58667e', '#435569'];
const glow = { glow: -.74, rough: .26, metal: .35 };
const roomY = 12.83, step = 4.924, lintel = 57.32;
const aluminium = '#fbfcff';
const light = { ...steel, glow: -.82 };

// 가는 알루미늄 날을 세우고, 두 개의 가로 받침을 발코니 유리 앞에 단다.
function blades(m, f, a, b, low, top, w, lit = false) {
  if (!m.fine) {
    if (!lit) block(m, f, a, b, low, top, w - .29, w - .06, '#f1f5fa', steel, 'flr');
    return;
  }
  const n = Math.ceil((b - a) / .19);
  for (const h of [low + .33, top - .36]) {
    block(m, f, a, b, h - .053, h + .053, w - .21, w - .081, aluminium, steel, 'ft');
  }
  for (let i = 0; i < n; i++) {
    const u = a + (b - a) * (i + .5) / n;
    block(m, f, u - .037, u + .037, low, top, w - .158, w, aluminium, lit ? light : steel, 'fr');
  }
}

// 건너편 하늘과 안쪽 창이 보이는 유리 난간. 얇은 윗선과 유리 이음새를 남긴다.
function rail(m, f, a, b, y, w) {
  if (!m.fine || b - a < .12) return;
  const top = y + 1.27;
  block(m, f, a, b, top - .053, top, w - .06, w, '#48545b', steel, 'ft');
  const count = Math.ceil((b - a) / 1.43);
  for (let i = 0; i <= count; i++) {
    const x = a + (b - a) * i / count;
    block(m, f, x - .016, x + .016, y, top - .053, w - .036, w - .018, '#bdd2d8', steel, 'f');
  }
}

function shrub(m, f, x, y, seed, box = false) {
  const h = box ? .663 : 1.42 + .18 * (seed % 4), w = box ? .211 : -.58;
  block(m, f, x - .33, x + .33, y, y + (box ? .31 : .57), w - .34, w + .34, '#a3a199', steel, 'flrt');
  const stem = v => m.place(m.on(f, x, y + v, w));
  m.parts.bar(stem(box ? .31 : .57), stem(h), .032, '#5f5443', { sides: 4 });
  for (let j = 0; j < 3; j++) {
    const u = x + (j - 1) * .263, v = y + h - .132 * (j - 1) ** 2;
    const pt = (s, t, z) => [u + s, v + t, w + z];
    const top = pt(0, box ? .356 : .47, -.045), bottom = pt(0, -.38, .034);
    const edge = [pt(-.33, -.12, 0), pt(.09, .046, .358), pt(.32, -.02, 0), pt(.06, .15, -.31)];
    for (let k = 0; k < 4; k++) {
      const a = edge[k], b = edge[(k + 1) % 4];
      m.leaf(f, [a, b, top], ['#879858', '#63794d', '#73854a'][j], { rough: .92 });
      m.leaf(f, [b, a, bottom], '#425733', { rough: .96 });
    }
  }
}


function fence(m, f, a, b, y, h, w, color = '#e3dfd2', spacing = .186) {
  if (b - a < .12) return;
  if (!m.fine) {
    block(m, f, a, b, y, y + h, w - .12, w - .055, '#a19e94', steel, 'f');
    return;
  }
  block(m, f, a, b, y + h - .076, y + h, w - .12, w, color, steel, 'ft');
  const n = Math.ceil((b - a) / spacing);
  for (let j = 0; j < n; j++) {
    const x = a + (b - a) * (j + .5) / n;
    block(m, f, x - .034, x + .034, y, y + h - .076, w - .092, w - .02, color, steel, 'f');
  }
}

// 복층 유리를 돌기둥 뒤로 물리고, 층마다 다른 길이의 흰 날을 난간에 단다.
function cabins(m, f, a, b, count, stone, rear = false) {
  const pitch = (b - a) / count, depth = rear ? -1.4 : -1.93;
  const shutter = m.finish('stone-large', '#bec0bd', .38, .31);
  for (let j = 0; j < 9; j++) {
    const y = roomY + step * j, head = j === 8 ? lintel : y + step;
    glazed(m, f, a, b, y, head - .74, { rows: 1, cols: count * 5, spandrel: 0, frame, plane: depth, line: .082,
      tones: glazing, finish: glow, room: 5, seed: 16 + j * 31 + a });
    if (m.fine) {
      block(m, f, a, b, head - 1.915, head - 1.825, depth, depth + .064, frame, steel, 'f');
      m.slab(f, a, b, head - 1.07, head - .74, depth, depth + .12, shutter, 'fu');
    }
    m.slab(f, a, b, y - .74, y, depth - .01, .033, stone, m.fine ? 'ftu' : 'ft');
    if (m.fine && !rear) {
      // 발코니 위의 얇은 천장 판과 안쪽 창의 세로 여닫이문.
      block(m, f, a, b, head - .843, head - .74, depth - .023, -.123, '#aeaaa6', steel, 'fu');
      for (let i = 0; i < count; i++) {
        const u = a + pitch * (i + .6);
        block(m, f, u, u + .081, y, head - .89, depth + .014, depth + .072, frame, steel, 'fr');
      }
    }
    rail(m, f, a, b, y, -.082);
    if (rear) {
      if (j % 2) fence(m, f, a + pitch * .42, b - pitch * .39, y, 1.21, .035, aluminium);
      else {
        fence(m, f, a, a + pitch * .38, y, 1.21, .035, aluminium);
        fence(m, f, b - pitch * .36, b, y, 1.21, .035, aluminium);
      }
    } else {
      if (j) {
        for (const [u, v] of fins[j - 1]) blades(m, f, u, v, y + 1.27, head - .91, .231);
        for (const [l, r] of screens[j - 1]) {
          blades(m, f, l, r, y - .91, y + 1.27, .204);
        }
      }
      if (m.fine) for (const x of bushes[j]) shrub(m, f, x, y, j + Math.floor(x));
    }
  }
  for (let i = 0; i <= count; i++) {
    const x = a + pitch * i, w = i && i < count ? .252 : .623;
    const outside = i === 0 && a === 0 ? 'fr' : i === count && b === f.L ? 'fl' : 'flr';
    m.slab(f, Math.max(a, x - w), Math.min(b, x + w), roomY, lintel - .74, depth, -.036, stone, outside);
  }
  m.slab(f, a, b, lintel - .74, 59.27, depth, 0, stone, 'fu');
  if (!rear) {
    blades(m, f, .6, 13.45, lintel - .25, 59.42, .204);
    blades(m, f, 19.6, 39, lintel - .25, 59.42, .204);
  }
}

function garage(m, f, stone) {
  const top = 4.37, wall = 2.02, w = 2.72, a = -2.36, b = 7.55;
  m.slab(f, a, b, wall, top, -1.92, w, stone, 'flrtu');
  m.slab(f, a, a + .964, -1.79, wall, -1.92, w, stone, 'flr');
  m.slab(f, b - .85, b, -1.79, wall, -1.91, w, stone, 'flr');
  block(m, f, a + .964, b - .85, -1.78, wall, -1.94, -1.84, '#282728', steel, 'f');
  if (!m.fine) return;
  blades(m, f, a + .04, b - .04, wall + .116, top, w + .17);
  block(m, f, a + 1, b - .91, wall - .24, wall, w - .53, w - .31, '#3c3c3e', steel, 'f');
  for (const u of [1.16, 3.6]) block(m, f, u, u + .11, wall - .165, wall - .07, w - .31, w - .277, '#d8d5ce', light, 'f');
}

function frontRooms(m, f, stone) {
  cabins(m, f, 0, f.L, 6, stone);
  const white = '#ecf4fa';
  for (const [low, high, depth] of [[10.19, roomY - .74, -2.63], [5.231, 7.066, -3.65]]) {
    block(m, f, 0, f.L, low, high, depth, .041, white, light, 'fu');
    blades(m, f, .05, f.L - .05, low, high, .233, true);
  }
  glazed(m, f, 0, f.L, 7.066, 10.19, { cols: 24, rows: 1, spandrel: .36, plane: -1.66, tones: glazing, frame, finish: glow });
  for (let i = 0; i <= 6; i++) {
    const u = f.L * i / 6;
    m.slab(f, Math.max(0, u - .47), Math.min(f.L, u + .47), 7.066, 10.19, -1.69, -.23, stone, i === 0 ? 'fr' : i === 6 ? 'fl' : 'flr');
  }
  shopfront(m, f, 0, f.L, -1.77, 5.231, { bay: 1.45, frame, plane: -3.64, tones: ['#627c7c', '#677b7c', '#5b787b'] });
  for (const u of [8.34, 14.87, 21.23, 33.34]) {
    const p = y => m.place(m.on(f, u, y, -1.97));
    m.parts.bar(p(-1.25), p(5.348), .438, '#dedcdc', { rough: .71, sides: m.fine ? 12 : 5 });
  }
  garage(m, f, stone);
  if (!m.fine) return;
  doors(m, f, 12.14, .27, -3.635, 3.6, 3.75);
  // 낮은 쪽 보도와 현관을 잇는 여섯 단. 위쪽 화단은 오른쪽 식당 유리창 앞이다.
  for (let i = 0; i < 6; i++) {
    const w = .84 - .324 * i, y = .27 - .151 * (5 - i);
    m.slab(f, 10.89, 16.17, i ? y - .151 : -1.14, y, w - .324, w, stone, 'flrt');
  }
  m.slab(f, 10.89, 16.17, -1.11, .27, -3.625, -1.104, stone, 'lrt');
  const at = (u, y, w) => m.place(m.on(f, u, y, w));
  for (const u of [11.08, 15.94]) {
    const top = at(u, 1.07, -1.015), low = at(u, .294, .71);
    for (const [p, y, w] of [[low, -.487, .71], [top, .27, -1.015]]) {
      m.parts.bar(at(u, y, w), p, .039, '#979895', { ...steel, sides: 5 });
    }
    m.parts.bar(top, low, .042, '#747a7e', { ...steel, sides: 5 });
  }
  m.slab(f, 26.55, 41.37, 4.036, 4.17, -3.68, .624, stone, 'flrtu');
  for (let i = 0; i < 9; i++) shrub(m, f, 27.13 + 1.641 * i, 4.17, i, true);
  for (const [l, r] of [[19.92, 29.89], [30.02, 40.49]]) {
    m.slab(f, l, r, -1.09, 1.58, -1.42, -.56, stone, 'flrt');
    for (let j = 0; j < 10; j++) {
      const y = j * .138 + .17;
      block(m, f, l, r, y, y + .035, -.56, -.53, '#999c95', steel, 'f');
    }
  }
}


function ends(m, left, right, stone) {
  plain(m, left, 0, left.L, -1.77, 59.27, stone);
  const joint = '#77787c';
  if (m.fine) for (let j = 1; j <= 10; j++) {
    const y = roomY - .74 + (j - 1) * step;
    block(m, left, left.L - 1.95, left.L, y - .047, y + .047, 0, .014, joint, steel, 'f');
  }
  const cuts = [
    [4.7, 10.64, 13.99, 21.21], [7.87, 11.62, 19.63], [4.69, 10.64, 13.71, 21.1],
    [6.51, 11.62, 18.42], [3.97, 10.64, 14.32, 20.35], [5.14, 11.62, 18.17],
    [2.41, 6.54, 10.64, 16.41], [1.19, 8, 11.62, 17.06, 20.89], [3.58, 10.64, 15.67, 20.23],
  ];
  plain(m, right, 0, right.L, -1.77, 12.23, stone);
  for (let j = 0; j < 9; j++) {
    const low = 12.23 + j * 5.01, high = low + 5.01;
    const a = j % 2 ? 11.64 : 10.68, b = a + .92;
    const down = low + .22, head = low + 2.81;
    m.slab(right, 0, a, low, high, -.25, 0, stone, 'fr');
    m.slab(right, b, right.L, low, high, -.25, 0, stone, 'fl');
    m.slab(right, a, b, low, down, -.25, 0, stone, 'ft');
    m.slab(right, a, b, head, high, -.25, 0, stone, 'fu');
    glazed(m, right, a, b, down, head, { cols: 1, rows: 1, spandrel: 0, line: .086,
      plane: -.25, frame, tones: [j % 2 ? '#455670' : '#39485b'], finish: glow });
    if (!m.fine) continue;
    block(m, right, 0, right.L, low - .07, low + .07, 0, .035, joint, steel, 'f');
    for (const u of cuts[j]) {
      block(m, right, u - .025, u + .025, low, high, 0, .02, joint, steel, 'f');
    }
  }
  plain(m, right, 0, right.L, lintel, 59.27, stone);
  block(m, right, 0, right.L, lintel - .07, lintel + .07, 0, .035, joint, steel, 'f');
}

function courtyard(m, f, stone, brick) {
  const w = 14.83, l = 28.41;
  cabins(m, f, 0, w, 2, stone, true);
  cabins(m, f, l, f.L, 2, stone, true);
  plain(m, f, 0, f.L, -1.77, roomY - .41, brick);
  for (const [a, b] of [[16.57, 19.78], [22.46, l]]) {
    plain(m, f, a, b, roomY - .41, 59.27, stone);
    for (let j = 0; j < 10; j++) {
      const y = roomY - .74 + j * step;
      block(m, f, a, b, y - .067, y + .067, 0, .042, '#5c5c57', steel, 'f');
    }
  }
  const stairs = ['#586b7b', '#597282', '#657687', '#4b5767'];
  for (const [a, b] of [[w, 16.57], [19.78, 22.46]]) {
    const stair = a === w, tones = stair ? stairs : ['#304c63', '#385366', '#566076'];
    glazed(m, f, a, b, roomY - .41, lintel, { cols: stair ? 1 : 2, rows: 9, frame, spandrel: stair ? 1.01 : .72,
      tones, finish: stair ? glow : steel });
    plain(m, f, a, b, lintel, 59.27, stone);
  }
}

function arcade(m, f, brick, arc, height, end) {
  const top = 14.31, outer = .192, depth = outer * 2;
  const outline = [[0, height], [f.L, height], [f.L, top], [0, top]];
  const n = m.fine ? 22 : 6, radius = arc - 1.424;
  const curve = Array.from({ length: n + 1 }, (_, k) => {
    const t = Math.PI * k / n;
    return [arc + Math.cos(t) * radius, 9.74 + Math.sin(t) * 3.559];
  });
  if (end) {
    m.plate(f, outline, [[[arc - radius, 9.61], [arc + radius, 9.61], ...curve]],
      outer, brick, { depth, rim: depth, back: true });
    fence(m, f, arc - radius, arc + radius, 9.61, .92, -.136, '#3c4038', .158);
  } else {
    const edge = [[0, height], [arc - radius, height], ...curve.reverse(), [arc + radius, height],
      [f.L, height], [f.L, top], [0, top]];
    m.plate(f, edge, [], outer, brick, { rim: depth, back: true });
  }
}

function annex(m, brick, floor) {
  const wing = [rear[4], rear[5], rear[6], rear[7]], [f, side, back] = sides(wing);
  const base = 8.4;
  plain(m, side, 0, side.L, -1.04, base, brick);
  m.slab(f, 0, f.L, base - .319, base, -1.285, -.008, brick, 'fu');
  plain(m, back, 0, back.L, -1.04, base, brick);
  const lobby = rear.slice(0, 5).concat([[15.17, -37.58]]);
  plinth(m, lobby, -1.1, 6.1, brick);
  const end = wall(rear[7], lobby.at(-1));
  plain(m, end, 0, end.L, -1.04, base, brick);
  plain(m, wall(lobby.at(-1), rear[4]), 0, 3.134, 6.1, base, brick);
  surface(m, [lobby.at(-1), ...wing], base, floor, [rect(19.64, 36.765, -46.955, -40.52)]);
  const u0 = f.L / 6;
  const shade = m.finish('brick', '#573034', .48, .3);
  const iron = m.finish('metal-cassette', '#50484a');
  const brass = '#ded6ba';
  const porch = m.finish('brick', '#a56959', .5, .45);
  for (let i = 0; i <= 6; i++) {
    const u = i * u0, x = f.ox + f.tx * u, z = f.oz + f.tz * u;
    const g = wall([x, z], [x, -48.887 + .437 * i / 6]);
    arcade(m, g, brick, g.L / 2, base, i === 0 || i === 6);
    m.slab(f, u - .192, u + .192, -1.04, base, -1.268, .017, brick, 'flr');
    if (i % 2) {
      m.slab(f, u - .167, u + .167, .66, 1.134, .017, 4.524, porch, 'lrtu');
    }
    if (i === 0 || i === 6) {
      const color = m.finish('brick', '#ce9383');
      m.slab(g, .4, 11.52, 8.395, 9.56, -.191, .26, color, 'flrt');
    }
    if (m.fine && i % 2 === 0 && i > 0) {
      const cx = u - 1.63;
      const point = (x, y, z) => m.place(m.on(f, x, y, z));
      const foot = point(cx, -.89, 2.28), tip = point(cx, 1.27, 2.28);
      m.parts.bar(foot, tip, .032, '#635e55', { sides: 5 });
      const leaf = k => point(cx + 1.12 * Math.cos(k * Math.PI / 4), .883, 2.28 + 1.12 * Math.sin(k * Math.PI / 4));
      for (let k = 0; k < 8; k++) {
        m.parts.flat([...leaf(k + 1), ...leaf(k), ...tip], k % 2 ? '#fdfbf7' : '#d7d5d4', { rough: .93 });
      }
    }
    if (m.fine && i && i < 6) {
      const y0 = 10.542, radius = g.L / 2 - 1.424;
      const lamp = { rough: .4, glow: -1.23 };
      block(m, g, 1.41, 1.481, base + .66, y0, -.166, .166, brass, lamp, 'r');
      for (let k = 0; k < 11; k++) {
        const pos = (s, w) => {
          const a = .23 + s * .078;
          return [g.L / 2 - (radius - .013) * Math.cos(a), 9.735 + 3.54 * Math.sin(a), w];
        };
        m.leaf(g, [pos(k, -.13), pos(k, .13), pos(k + 1, .13), pos(k + 1, -.13)], brass, lamp);
      }
    }
    if (!i) continue;
    const a = u - u0 + .192, b = u - .192;
    glazed(m, f, a, b, -1.04, 5.02, { cols: 3, frame: '#2d2424', spandrel: .8,
      rows: 1, plane: -1.16, tones: ['#43363a', '#362f33', '#2e2626'] });
    m.slab(f, a, b, 5.02, base, -1.18, -.337, shade, 'fu');
    if (m.fine) {
      shrub(m, f, a + .82, 1.134, i);
      if (i > 3) shrub(m, f, b - .71, 1.134, i + 1);
      if (i === 6 || i === 5) shrub(m, f, a + 1.22, base, i + 1);
    }
    m.slab(f, a, b, .713, 1.134, -1.19, .032, iron, 'ftu');
    fence(m, f, a, b, 1.134, 1.12, .027, '#342e2c', .125);
  }
  m.slab(f, 0, f.L, base, 9.61, -.385, -.023, shade, 'ft');
  m.slab(f, -.068, f.L - .03, -1.23, 1.134, 4.524, 4.855, brick, 'flrt');
  if (m.fine) {
    for (let j = 1; j < 9; j++) {
      const y = base + .135 * j;
      block(m, f, .03, f.L - .02, y - .012, y + .012, -.025, -.004, '#825554', steel, 'f');
    }
    const ladder = (a, b) => m.parts.bar(m.place(a), m.place(b), .031, '#a39f98', { ...steel, sides: 7 });
    for (const x of [34.42, 35.11]) {
      ladder([x, base - .15, -41.32], [x, base + .67, -41.32]);
      ladder([x, base + .67, -41.32], [x, base + .75, -40.79]);
      ladder([x, base + .75, -40.79], [x, base + .67, -40.39]);
      ladder([x, base + .67, -40.39], [x, base, -40.39]);
    }
  }
  m.sheet(f, [[0, base, -.385], [f.L, base, -.385], [f.L, 9.61, -.385], [0, 9.61, -.385]], brick, [0, 0, -1]);
  pool(m, 19.64, 36.765, -46.955, -40.52, base - .42, '#348d88', '#8b817a', .235);
  if (!m.fine) return;
  const chair = '#e2ded5';
  for (let i = 0; i < 6; i++) {
    const a = 19.667 + i * 3.465;
    for (const u of [a, a + .947]) {
      const x0 = u - .35, x1 = u + .35;
      m.slab(front, x0, x1, base, base + .26, -40.15, -38.82, floor, 'flr');
      block(m, front, x0, x1, base + .26, base + .368, -40.15, -38.82, chair, steel, 'flrt');
      m.leaf(front, [[x0, base + .368, -38.82], [x1, base + .368, -38.82],
        [x1, base + .846, -38.426], [x0, base + .846, -38.426]], chair, steel);
    }
  }
}

export function anantiGangnam(lib, place) {
  const m = new Mason(lib, place), stone = m.finish('stone-large', '#dce0e6', .2, .24);
  const brick = m.finish('brick', '#dfaead', .48, .3);
  const [f, right, back, left] = sides(wing);
  frontRooms(m, f, stone);
  ends(m, left, right, stone);
  courtyard(m, back, stone, brick);
  annex(m, brick, m.finish('concrete', '#9b958b'));
  skyline(m, stone);
  return m.build('아난티 앳 강남');
}

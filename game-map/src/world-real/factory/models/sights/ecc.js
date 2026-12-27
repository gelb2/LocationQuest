// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#이화여자대학교-이화캠퍼스복합단지)
// 정문에서 대강당을 향해 오르는 통로. 북쪽 계단 너머까지 움푹 파인 중앙을 비워 둔다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { drum, glassDoors, panel, ribbon, solid } from './parts-large.js';

const up = [0, 1, 0], steel = { metal: .29, rough: .47 }, glass = { metal: .17, rough: .22, glow: -.12 };
const hues = ['#4f6165', '#85929f', '#7c9293', '#4d6767', '#384f50'];
const blend = (a, b, t) => a + t * (b - a);
const edge = (d, side) => -5.66 + .0338 * d + side * (9.55 + .0021 * d);
const along = (d, side, y, dx = 0) => [edge(d, side) + side * dx, y, -d];
const stairs = [161, 172.8, 179.95, 187.1, 194.25, 201.4, 208.55, 215.7, 222.85, 230];
const landing = i => i ? .36 + (16 + (i - 1) * 10 + (i === 9 ? 4 : 0)) * .17 : .36;
const slope = [[0, -4.8], [20, -3.64], [52, -2.65], [86, -1.77], [133, .21], ...stairs.map((d, i) => [d, landing(i)])];
const garden = [[0, -4.48], [20, -.04], [52, 4.69], [86, 12.84], [112, 16.48], [133, 17.54], [161, 17.59], [211, 17.69], [230, 17.73]];
const west = [[0, -17.62], [4, -23.7], [27.6, -39.2], [85.4, -27.9], [95.7, -37], [238, -31.7]];
const east = [[0, 5.16], [25, 39.2], [240, 39.2]];
const ramp = (line, d) => {
  for (let i = 1; i < line.length; i++) {
    const [a, h] = line[i - 1], [b, k] = line[i];
    if (d <= b) return blend(h, k, (d - a) / (b - a));
  }
  return line.at(-1)[1];
};
const thresholds = [42, 92, 181, 197, 212, 156, 140];
const foot = d => ramp(slope, d);
const head = d => ramp(garden, d);

function promenade(m, stone, rise) {
  const path = (d, h) => [along(d, -1, h), along(d, 1, h)];
  const strip = (a, b) => {
    const [p, q] = path(a, foot(a)), [r, s] = path(b, foot(b));
    m.poly([p, q, s, r], stone, up);
    if (!m.fine) return;
    for (const side of [-1, 1]) {
      const line = (x, d) => along(d, side, foot(d) + .028, x);
      for (const x of [-1.34, -4.2, -7.01]) {
        ribbon(m, line(x, a), line(x, b), x === -1.34 ? .24 : .044, up, '#777974', steel);
      }
    }
    ribbon(m, [p[0], p[1] + .032, p[2]], [q[0], q[1] + .032, q[2]], .12, up, '#7c827e', steel);
  };
  for (let i = 1; i <= 5; i++) {
    const a = slope[i - 1][0], b = slope[i][0], n = m.fine ? Math.round((b - a) / 2.8) : 1;
    for (let k = 0; k < n; k++) strip(blend(a, b, k / n), blend(a, b, (k + 1) / n));
  }
  // 아래쪽의 긴 계단 한 구간과 짧은 계단 여덟 구간. 두 화분을 한 짝으로 놓은 넓은 단이 번갈아 나온다.
  // 각 계단에서 사진의 두 화분 사이를 통로 중심에서 잰 거리(m).
  const seats = [
    [-5.75, -1.06, 3.61], [-5.63, 5.86], [-5.73, -1.06, 3.52], [-5.58, 3.44], [-1.14, 5.72],
    [-5.64, 3.35], [-5.62, -1.16, 5.59], [-1.21, 3.34], [-5.51, 5.55],
  ];
  const leaf = m.finish('stone-rough', '#687b41', .57, .48);
  const white = m.finish('stone', '#e3e2da', .08, .15);
  const joint = m.finish('concrete', '#8b8d89', .21, .17);
  for (let k = 0; k < 9; k++) {
    const a = stairs[k], b = stairs[k + 1], n = k === 8 ? 14 : k ? 10 : 16;
    const y = landing(k), high = landing(k + 1);
    const run = (b - a) * .69;
    for (let i = 0; i < n; i++) {
      const x = a + i * run / n, z = i + 1 === n ? b : a + (i + 1) * run / n;
      const h = blend(y, high, i / n), top = blend(y, high, (i + 1) / n);
      const [p, q] = path(x, h), [r, s] = path(x, top), [u, v] = path(z, top);
      m.poly([p, q, s, r], rise, [0, 0, 1]);
      m.poly([r, s, v, u], stone, up);
    }
    for (const offset of seats[k]) {
      const shorter = k === 0 && offset !== seats[0][1];
      const top = shorter ? 2.06 : k === 8 ? 16.34 : high;
      const length = run * (shorter ? .652 : k === 8 ? .591 : 1);
      const d = a + run * (shorter ? .53 : k === 8 ? .436 : .775);
      const cx = -5.66 + d * .0338 + offset;
      const count = k === 0 && !shorter ? 5 : 3, w = 1.126;
      const last = Math.min(a + length * (count - 1) / count, d - .586);
      for (let j = 0; j < count; j++) {
        const h = blend(y, top, (j + 1) / count) + .036;
        const z = blend(a, last, j / (count - 1));
        const end = j + 1 === count ? a + length : blend(a, last, (j + 1) / (count - 1));
        m.box(cx - w, cx + w, y - .14, h, -end, -z, rise, m.fine ? 'flrt' : 'ft');
        if (m.fine) {
          m.box(cx - w, cx + w, h - .05, h + .005, -z - .04, -z + .035, stone, 'ft');
          const u = j % 2 ? cx - .35 : cx + .32;
          m.box(u, u + .024, h - .57, h, -z - .03, -z + .029, joint, 'f');
        }
      }
      if (!m.fine) continue;
      const base = top + .036;
      for (const u of [cx - .592, cx + .592]) {
        drum(m, u, -d, .269, .538, base, base + .36, white, 8);
        drum(m, u, -d, .53, .423, base + .36, base + .61, leaf, 8);
        const p = k => [u + .423 * Math.sin(k * Math.PI / 4), base + .61, -d + .423 * Math.cos(k * Math.PI / 4)];
        for (let v = 0; v < 8; v++) m.poly([p(v), p(v + 1), [u, base + .74, -d]], leaf, up);
      }
    }
  }
  const edgeAt = side => along(230, side, foot(230));
  const top = side => [edge(230, side), 8.26, -238.95 - .034 * edge(230, side)];
  m.poly([edgeAt(-1), edgeAt(1), top(1), top(-1)], stone, up);
  const x = [-31.7, edge(230, -1), edge(230, 1), 39.2];
  for (let i = 0; i < 3; i++) {
    const a = x[i], b = x[i + 1], ya = i === 0 ? 8.04 : 8.26, yb = i === 2 ? 7.67 : 8.26;
    const za = -238.95 - .034 * a, zb = -238.95 - .034 * b;
    m.poly([[a, ya, za], [b, yb, zb], [b, -5.52, zb], [a, -5.52, za]], rise, [0, 0, -1]);
  }
}

function glazing(m, side) {
  const normal = [-side, 0, -.0338 * side];
  const n = m.fine ? 176 : 41;
  const at = (d, h, dx = 0) => along(d, side, blend(foot(d) - .16, head(d), h), dx);
  for (let i = 0; i < n; i++) {
    const a = 230 * i / n, b = 230 * (i + 1) / n;
    const levels = m.fine ? Math.max(1, Math.round((head(a) - foot(a)) / 2.04)) : 1;
    const segments = m.fine ? [0, .135, .343, .535, .724, 1] : [0, 1];
    const lit = (31 * Math.floor(i / 3) + side) % 13 < 4;
    for (let k = 1; k < segments.length; k++) {
      const h = segments[k - 1], v = segments[k];
      solid(m, [at(a, h), at(b, h), at(b, v), at(a, v)], hues[m.fine ? k - 1 : 2], lit && k <= 2 ? { ...glass, glow: -.32 } : glass, normal);
      if (m.fine && k < segments.length - 1 && levels > 1) {
        ribbon(m, at(a, v, -.048), at(b, v, -.048), k === 1 ? .095 : .358, normal, '#bdc4bd', steel);
      }
    }
    // 유리면과 직각을 이루는 스테인리스 차양과 밝은 앞날.
    const r = -.09 - Math.min(1.02, Math.max(0, head(a) - foot(a)) * .12);
    const door = thresholds.some(d => Math.abs(a - d) < (d >= 140 && d <= 156 ? 3.94 : 2.64));
    const bottom = door ? Math.min(.96, 3.21 / (head(a) - foot(a))) : 0;
    solid(m, [at(a, bottom), at(a, 1), at(a, 1, r), at(a, bottom, r)], ['#abb7ba', '#a7afaf', '#869199', '#b5bebe'][i % 4], steel, [0, 0, 1]);
    if (!m.fine) continue;
    solid(m, [at(a, bottom, r), at(a + .104, bottom, r), at(a + .104, 1, r), at(a, 1, r)], '#d9d7cc', steel, normal);
    if (levels > 3) {
      const h = .22 + ((i * 29 + 13) % 17) * .033;
      const v = Math.min(.981, h + .169);
      ribbon(m, at(a, h, r - .042), at(b, h, r - .042), .098, normal, '#b9b9af', steel);
      if (i % 6 === 2) {
        ribbon(m, at(a, v, r - .042), at(b, v, r - .042), .137, normal, '#dbd9c8', steel);
        for (const t of [a + .055, b - .048]) ribbon(m, at(t, h, r - .076), at(t, v, r - .076), .13, normal, '#dbd9c8', steel);
      }
    }
    const y = head(a), z = head(b);
    solid(m, [along(a, side, y, r), along(a, side, y, .7), along(b, side, z, .7), along(b, side, z, r)], '#bfc5c7', steel, up);
    // 덮개 끝은 세로 차양보다 6cm 더 내민다.
    ribbon(m, along(a, side, y, r - .06), along(b, side, z, r - .06), .24, normal, '#e2e4de', steel);
  }
}

// 홀수 서쪽, 짝수 동쪽. 번호판은 언덕 위와 아래에서 모두 보인다.
function doors(m, side, steelBand) {
  for (let j = 0; j < thresholds.length; j++) {
    const d = thresholds[j], y = foot(d) - .18, height = y + (j < 5 ? 2.96 : 2.63);
    const u = edge(d, side);
    const f = face(u, -d, -side * .99943, -side * .03378);
    glassDoors(m, f, -2.325, 2.325, y, j < 5 ? 2.7 : 2.5, .188, 2, { steel: '#747979', tone: '#242e30', glow: -.071 });
    const cap = j < 5 ? 2.594 : 3.91;
    m.slab(f, -cap, cap, height, height + .107, 0, 2.36, steelBand, 'flrtu');
    if (!m.fine) continue;
    for (const x of [-2.31, 2.31]) m.slab(f, x - .098, x + .098, y, height, .03, .687, steelBand);
    if (j >= 5) continue;
    const num = String(2 * j + (side < 0 ? 1 : 2));
    const p = m.on(f, 0, 0, 1.87), w = num.length === 2 ? .54 : .44;
    m.box(p[0] - w, p[0] + w, height + .105, height + .924, p[2] - .14, p[2] + .14, steelBand);
    for (const s of [-1, 1]) {
      const board = face(p[0], p[2], 0, s);
      panel(m, board, -w, w, height + .105, height + .92, .162, '#7d8991', steel);
      letters(m, board, num, num.length > 1 ? -.414 : -.217, height + .2, .2, .618, '#f3efe6', { thick: .109, gap: .035, finish: { metal: .14, rough: .4, glow: .2 } });
    }
  }
}

// 항공사진에서 읽은 서쪽과 동쪽 산책로의 굽이.
const routes = [
  [[0, -16.39], [14, -25], [40, -21.1], [66, -21.9], [94, -23.4], [111, -19.7], [142, -20.8], [152, -24.2], [167, -20.4], [202, -22.7], [224, -19.3], [230, -17.2]],
  [[0, 5.09], [11, 19.02], [40, 29.34], [55, 22.92], [82, 18.35], [103, 17.88], [132, 23.36], [151, 19.1], [179, 26.79], [199, 18.76], [230, 18.6]],
];

function gardens(m, side, grass, path, trim) {
  const line = side < 0 ? west : east, walk = routes[side < 0 ? 0 : 1];
  const ground = [[0, -4.85], [26, -3.02], [84, side < 0 ? .8 : -.09], [169, 4.42], [230, 7.23]];
  const span = d => Math.abs(ramp(line, d) - edge(d, side));
  const strip = d => Math.min(.59, 1.27 / span(d));
  const area = d => Math.min(Math.max(.19, Math.abs(ramp(walk, d) - edge(d, side)) / span(d)), .83);
  const profile = (d, t, dy = 0) => [blend(edge(d, side), ramp(line, d), t), blend(head(d), ramp(ground, d), t) + dy, -d];
  const stations = [...new Set([...garden, ...line, ...ground, ...(m.fine ? walk : [])].map(x => x[0]).filter(d => d <= 230))].sort((a, b) => a - b);
  const divide = (d, t) => {
    const middle = area(d);
    if (t === 0) return 0;
    if (t === 1) return Math.min(.08, 1.2 / span(d));
    if (t === 2) return middle - Math.min(strip(d), middle * .4);
    if (t === 3) return middle + Math.min(strip(d), .14);
    return 1;
  };
  const bed = (d, t, radius, length, hue, h) => {
    const [x, , z] = profile(d, t);
    const ring = (r, y) => Array.from({ length: 7 }, (_, k) => {
      const a = k * Math.PI * 2 / 7, u = x + Math.sin(a) * radius * r, v = z + Math.cos(a) * length * r;
      return profile(-v, Math.abs(u - edge(-v, side)) / span(-v), y);
    });
    const low = ring(1, -.08), high = ring(.84, h), crown = profile(d, t, h * 1.18);
    for (let i = 0; i < low.length; i++) {
      const k = (i + 1) % low.length;
      m.poly([low[i], low[k], high[k], high[i]], hue, [low[i][0] - x, .34, low[i][2] - z], { shade: .78 });
      m.poly([high[i], high[k], crown], hue, up, { shade: .87 + .12 * Math.cos(.9 * i) });
    }
  };
  const shrub = ['#486b38', '#58773d', '#678744', '#375c35', '#966a72'].map(c => m.finish('stone-rough', c, .69, .65));
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1], b = stations[i];
    const r = profile(b, 1), s = profile(a, 1);
    const top = (d, k) => profile(d, divide(d, k));
    if (m.fine) {
      for (let k = 0; k < 4; k++) m.poly([top(a, k), top(b, k), top(b, k + 1), top(a, k + 1)], k === 2 || !k ? path : grass, up);
    } else m.poly([top(a, 0), top(b, 0), r, s], grass, up);
    m.poly([r, s, [s[0], -5.52, s[2]], [r[0], -5.52, r[2]]], trim, [side, 0, 0]);
    m.poly([along(a, side, foot(a) + .04, .17), along(b, side, foot(b) + .04, .17), along(b, side, -5.52, .17), along(a, side, -5.52, .17)], trim, [-side, 0, 0]);
  }
  const end = [side < 0 ? -31.7 : 39.2, side < 0 ? 8.04 : 7.67];
  const p = profile(230, 0), q = profile(230, 1), r = [...end, -238.95 - .034 * end[0]], s = [p[0], 8.26, -238.95 - .034 * p[0]];
  m.poly([p, q, r, s], path, up);
  m.poly([q, r, [r[0], -5.52, r[2]], [q[0], -5.52, q[2]]], trim, [side, 0, 0]);
  for (const d of [0, 230]) {
    const a = profile(d, 0), b = profile(d, 1);
    if (d === 0) m.poly([a, b, [b[0], -5.52, 0], [a[0], -5.52, 0]], trim, [0, 0, 1]);
    const h = d ? -5.52 : foot(d) - .16;
    m.poly([a, [a[0] - side * .19, a[1], -d], [a[0] - side * .19, h, -d], [a[0], h, -d]], trim, [0, 0, d ? -1 : 1]);
  }
  if (!m.fine) return;
  // 통로 바로 위의 생울타리와 그 바깥쪽에 흩어진 둥근 관목을 따로 그린다.
  const pink = side === 1 ? [25, 42, 79, 121, 151, 174] : [44, 62, 78, 123, 166, 179];
  for (let i = 0; i < 34; i++) {
    const d = 10 + i * 6.38, t = 2.68 / span(d);
    if (t < divide(d, 2) - .035) bed(d, t, 1.36, 3.58, shrub[(i + 1) % 4], .73);
    if (side === 1 && d > 195) continue;
    const other = divide(d, 3), u = other + (.21 + .49 * Math.abs(Math.sin(i * 11.39))) * (1 - other);
    if ((u - other) * span(d) > 1.15 && (1 - u) * span(d) > 1.4) bed(d, u, 1.78, 2.47, shrub[(i + 3) % 4], 1 + .52 * (i % 3));
    const lo = divide(d, 1), hi = divide(d, 2), mid = (lo + hi) / 2;
    if ((hi - lo) * span(d) > 7) bed(d, mid + .046 * Math.sin(i * 3.1), 1.37, 2.76, shrub[pink.some(v => Math.abs(v - d) < 3.11) ? 4 : i % 4], .9);
  }
}

export function ecc(lib, place = {}) {
  // 지붕 높이와 지면 표본은 건물의 기준면에서 잰 값이다. 원점은 남쪽 입구 아래의 기초로 잡는다.
  const [x, y, z] = place.at ?? [0, 0, 0];
  const m = new Mason(lib, { ...place, at: [x, y + 5.52, z] });
  const grass = m.finish('stone-rough', '#788956', .57, .56);
  const paving = m.finish('stone-large', '#d8d6cb', .34, .26), riser = m.finish('concrete', '#bcbdb7', .33, .27);
  promenade(m, paving, riser);
  for (const side of [-1, 1]) {
    glazing(m, side);
    doors(m, side, m.finish('panel', '#c1c5c2', .43, .28));
    gardens(m, side, grass, paving, riser);
  }
  return m.build('Ewha Campus Complex');
}

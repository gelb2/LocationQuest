// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#세빛섬)
// -12_5 조각의 (400, -80)이 원점이다. 세빛섬 운영사의 부체 면적, 수치지도 세 동의 윤곽과 중심을 쓴다.
import { Color } from 'three';
import { Mason } from '../mason.js';
import { band, curvedRing, drum, foldedRoof, hoop, ribbon, roundedSkin, scaled, solid, strut } from './parts-large.js';

const gavit = [[-78, 67.2], [-76.2, 71.4], [-70.5, 75.9], [-64.9, 76.7], [-53.8, 71.1], [-53.9, 66.2], [-44.7, 63.1], [-45.1, 57.1], [-36.3, 56.6], [-36.4, 52.1], [-26.9, 48.5], [-21.1, 43.2], [-17.3, 31.5], [-15.3, 18.3], [-17.3, 17], [-15.5, 10.5], [-16.5, 7.4], [-20.6, 4.6], [-28.8, 1.1], [-35.5, 0.3], [-50.3, 4.9], [-60.8, 16.6], [-69.7, 34.5], [-77.1, 56.6]];
const chavit = [[21.3, -41.7], [22.6, -36], [25.2, -30.3], [30.6, -26.5], [37.8, -24.9], [48.9, -26.5], [59.1, -34.4], [63.4, -39.9], [67, -48.2], [67.2, -54.8], [64.1, -61.6], [56, -66], [47.4, -67.6], [38.6, -66], [31.6, -61.8], [26.4, -55.5], [22.6, -48.3]];
const solvit = [[-72.5, -53.6], [-70.8, -48.5], [-65.7, -44.8], [-59.6, -43.2], [-54, -43.7], [-48, -46.1], [-41.5, -52], [-39.2, -56.5], [-40.1, -60.8], [-43.4, -64.5], [-47.8, -66], [-55, -67], [-62.1, -66.3], [-68.8, -62.7], [-71.7, -58.4]];
const silver = '#d2dce0', steel = { rough: .33, metal: .57 }, glass = { rough: .17, metal: .28 };
const pearl = { rough: .35, metal: .24 }, clear = { rough: .18, metal: .16 };
// 조각의 8비트 선형 색에서 자홍색의 세 단계를 보존한다. 유리 앞을 가리는
// 색판 없이 꺼진 줄눈은 검게 남고, 솔빛은 좀 더 붉은 등이 켜진다.
const violet = new Color(1 / 255, 0, 1 / 255), pink = new Color(2 / 255, 0, 1 / 255);
const red = new Color(3 / 255, 0, 1 / 255), warm = new Color(3 / 255, 1 / 255, 2 / 255);
const centerG = [-47.2, 37.7], centerC = [44.1, -46.4], centerS = [-56.15, -55.5];
// 유리판을 걷어 내기 전과 같은 채널별 발광량이 되도록 줄눈의 면적으로 나눴다.
// 각 조각의 색은 8비트, 밝기는 반정밀도다. 밝기는 근경과 원경을 따로 잰다.
function lamps(power, colors = [violet, pink, warm]) {
  return power.map((glow, i) => [colors[i], { rough: .21, metal: 0, glow }]);
}
const gavitLights = [lamps([476, 600, 504]), lamps([1220, 1446, 2365])];
const chavitLights = [lamps([1078, 1621, 1222]), lamps([2654, 3482, 1666])];
const solvitLights = [lamps([1073, 2386, 2187], [pink, red, warm]), lamps([966, 4540, 2333])];
const edgeLight = { rough: .26, metal: .14, glow: 1.17 };
const mix = (a, b, t) => a.map((x, i) => x + t * (b[i] - x));

// 수면에 맞닿는 부체의 윤곽은 건물과 다르다. 항공사진의 뾰족한 두 끝과 선착장을 따라 잰다.
const pontoons = [
  [[-85, 72], [-81, 39], [-73, 14], [-52, 1], [-19, -10], [-9, 3], [-14, 35], [-29, 59], [-44, 69], [-74, 91]],
  [[8, -19], [14, -51], [27, -67], [63, -78], [74, -71], [72, -39], [58, -23], [37, -17], [11, -9]],
  [[-83, -48], [-77, -60], [-61, -69], [-40, -71], [-26, -59], [-39, -40], [-62, -34], [-80, -41]],
];
// 원자료에는 다리 다섯 곳이 길이 아닌 선착장으로 들어 있다(OSM 850389024~028).
// 부체의 난간은 두 끝 모두 열되, 상판은 첫 섬에 한 번만 넣는다. 거리는 중심선을 따라 잰 m다.
function link(from, to, x, z, u, v, width, rests, mast) {
  const length = Math.hypot(u - x, v - z), dx = (u - x) / length, dz = (v - z) / length;
  const half = width / 2;
  return { from, to, length, half, rests, mast, dx, dz,
    across: ([a, , b]) => (b - z) * dx - (a - x) * dz,
    along: ([a, , b]) => (a - x) * dx + (b - z) * dz,
    at: (s, w, y) => [x + s * dx - w * dz, y, z + s * dz + w * dx] };
}
const links = [
  link(solvit, chavit, -32.51, -57.54, 14.32, -52.4, 3.55, [15.86, 36.8], 15.86),
  link(solvit, gavit, -52.63, -38.64, -41.16, 1.12, 3.39, [10.1, 30.33], 30.33),
  link(gavit, chavit, -13.97, 16.82, 19.91, -13.99, 6.91, [13.5, 38.4], 13.5),
  link(gavit, null, -21.23, 46.94, 13.2, 114.52, 6.28, [26.7, 48.4], 26.7),
  link(chavit, null, 66.29, -33.45, 139.43, -14.75, 6.53, [26.67, 48.46], 26.67),
];

// 난간 한 칸의 양 끝이 모두 다리 밖이어도 그 사이에 입구가 날 수 있다.
function opening(path, a, b) {
  for (const l of links) {
    if (l.from !== path && l.to !== path) continue;
    const mid = l.along(mix(a, b, .5));
    if (Math.abs(mid - (path === l.from ? 0 : l.length)) > 15) continue;
    const x = l.across(a), y = l.across(b), w = l.half + .18;
    if (Math.min(x, y) >= w || Math.max(x, y) <= -w) continue;
    if (Math.abs(x - y) < .001) return [0, 1];
    const p = (w - x) / (y - x), q = (-w - x) / (y - x);
    return [Math.max(0, Math.min(p, q)), Math.min(1, Math.max(p, q))];
  }
  return [1, 1];
}

function footbridge(m, { from, length, half, rests, mast, to, dx, dz, at }) {
  const planks = m.finish('stone-large', '#ae8973', .19, .14);
  const base = m.finish('concrete', '#706060', .41, .29);
  const edge = m.finish('metal-cassette', '#dbdedd', .18, .12);
  const post = m.finish('metal-cassette', '#85949a', .23, .12);
  const up = [0, 1, 0], end = length + (to ? 1.6 : .48);
  // 둔치로 가는 두 다리는 두 번째 둥근 쉼터를 지나면서 물가 산책로 높이로 내려간다.
  const slope = rests[1] + 6;
  const p = (s, w, y = 0) => at(s, w, 1.456 + y - (!to && s > slope ? (s - slope) * 1.26 / (end - slope) : 0));
  const cuts = to ? [-2, end] : [-2, slope, end];
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i];
    m.poly([p(a, -half), p(b, -half), p(b, half), p(a, half)], planks, up);
  }
  for (const k of [-1, 1]) {
    const w = half * k, out = [-dz * k, .01, dx * k];
    const berth = from === gavit && !to && k > 0;
    const route = [[-2, w]];
    for (const s of rests) {
      if (to) {
        const r = half > 3 ? 3.95 : 2.32;
        route.push([s - r, w], [s - r, w + k * .97], [s + r, w + k * .97], [s + r, w]);
      } else {
        if (berth && s === rests[0]) {
          // 남쪽 첫 쉼터에서 강 쪽 선착장으로 통하는 곳만 난간을 연다.
          route.push([s - 5.34, w], [s - 3.73, 4.94], [s + .92, 6.12], [s + 3.61, 5.03], [s + 5.34, w]);
          continue;
        }
        const r = 6.19, limit = Math.acos(half / r), n = m.fine ? 9 : 4;
        for (let j = 0; j <= n; j++) {
          const a = limit * (j * 2 / n - 1);
          route.push([s + r * Math.sin(a), k * r * Math.cos(a)]);
        }
      }
    }
    if (!to) route.push([slope, w]);
    route.push([end, w]);
    for (let i = 1; i < route.length; i++) {
      const [a, b] = route[i - 1], [c, d] = route[i];
      const low = p(a, b), high = p(c, d);
      if (c > a && (Math.abs(b - w) > .01 || Math.abs(d - w) > .01)) {
        const wing = [p(a, w), p(c, w)];
        if (Math.abs(d - w) > .01) wing.push(high);
        if (Math.abs(b - w) > .01) wing.push(low);
        m.poly(wing, planks, up);
      }
      if (berth && i === 3) {
        const dock = [[a, b, 0, c, d], [20.55, 9.67, -.59, 26.35, 8.92], [21.91, 21.29, -.94, 27.88, 20.74]];
        for (let j = 1; j < dock.length; j++) {
          const [x, z, h, u, v] = dock[j - 1], [r, s, y, f, g] = dock[j];
          m.poly([p(x, z, h), p(u, v, h), p(f, g, y), p(r, s, y)], planks, up);
          m.poly([p(x, z, h), p(x, z, -2.49), p(r, s, -2.49), p(r, s, y)], base, [-dx, 0, -dz]);
          m.poly([p(u, v, h), p(u, v, -2.49), p(f, g, -2.49), p(f, g, y)], base, [dx, 0, dz]);
          if (j === 2) m.poly([p(r, s, y), p(f, g, y), p(f, g, -2.49), p(r, s, -2.49)], base, out);
        }
        continue;
      }
      const depth = b === w && d === w ? -1.41 : -2.49;
      const side = c === a ? [-dx * k * (d - b), .1, -dz * k * (d - b)] : out;
      m.poly([low, high, p(c, d, depth), p(a, b, depth)], base, side);
      if (!m.fine) continue;
      for (const y of [.56, 1.09]) {
        m.poly([p(a, b, y), p(c, d, y), p(c, d, y + .091), p(a, b, y + .091)], edge, side);
      }
      const n = Math.ceil(Math.hypot(c - a, d - b) / 1.78);
      for (let j = 0; j < n; j++) {
        const s = a + (c - a) * j / n, t = b + (d - b) * j / n;
        m.poly([p(s - .059, t), p(s + .059, t), p(s + .059, t, 1.12), p(s - .059, t, 1.12)], post, out);
      }
    }
    if (!m.fine) continue;
    // 사장교의 두 기둥은 난간 안에 서고, 케이블은 양쪽 상판으로 퍼진다.
    const h = to ? 5.86 : 6.67, t = w - .16 * k;
    for (const [x, z, hint] of [[.21, 0, out], [0, .2, [dx, 0, dz]]]) {
      m.poly([p(mast - x, t - z), p(mast + x, t + z), p(mast + x * .63, t + z * .63, h), p(mast - x * .63, t - z * .63, h)], edge, hint);
    }
    for (const direction of [-1, 1]) for (let j = 0; j < 4; j++) {
      const s = mast + direction * (4.41 + 2.04 * j), y = h - 1.68 + j * .47;
      m.poly([p(mast, t, y), p(s, t, .23), p(s, t, .315), p(mast, t, y + .085)], edge, out);
    }
  }
}

function deck(m, path, area, count, center) {
  const wall = curvedRing(path, count);
  const ring = curvedRing(pontoons[path === gavit ? 0 : path === chavit ? 1 : 2], count);
  const floor = Math.abs(ring.reduce((a, [x, z], i) => {
    const [u, v] = ring[(i + 1) % count];
    return a + x * v - z * u;
  }, 0)) / 2;
  const k = Math.sqrt(area / floor), at = (s, y) => scaled(ring, center, s, y);
  const top = at(k, 1.36), hull = m.finish('concrete', '#8c8583', .32, .27);
  band(m, at(k - .03, -.6), top, center, hull);
  m.floor(top.map(([x, , z]) => [x, z]), 1.36, m.finish('stone-large', '#87766b', .23, .23));
  if (path === chavit) {
    // 사선 보강재 아래 양쪽 끝에 보이는 푸른 잔디와 물가 산책로.
    for (const edge of [[[8.3, -17.5], [8.7, -29], [13.2, -44.5], [18, -48.7], [20.5, -38], [24.5, -28.7], [32.7, -22.7], [23.1, -17.7], [12, -14.5]],
      [[64.3, -72.78], [70.6, -70.2], [73.1, -66.1], [73.5, -54.4], [69.2, -56.3], [65, -64.1], [57.2, -69.4]]]) {
      const lawn = curvedRing(edge, m.fine ? 20 : 8);
      m.floor(lawn, 1.41, m.finish('concrete', '#71844a', .49, .13));
      if (m.fine) {
        const fine = h => scaled(lawn, center, 1, h);
        band(m, fine(1.37), fine(1.43), center, hull);
      }
    }
  }
  if (m.fine) {
    const high = at(k - .037, 2.5), low = at(k - .037, 1.36);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const [l, r] = opening(path, high[i], high[j]);
      for (const [a, b] of [[0, l], [r, 1]]) if (b - a > .002) {
        ribbon(m, mix(high[i], high[j], a), mix(high[i], high[j], b), .113, [0, 1, 0], '#d6c5b4', { ...steel, glow: .51 });
      }
      const out = [low[i][0] - center[0], 0, low[i][2] - center[1]];
      for (const t of [0, .33, .67]) if (t < l || t > r) ribbon(m, mix(low[i], low[j], t), mix(high[i], high[j], t), .092, out, '#b5b1ab', steel);
    }
  }
  for (const l of links) if (l.from === path) footbridge(m, l);
  return (s, y) => scaled(wall, center, s, y);
}

// 외피의 두 단면 사이를 따라 줄눈을 낸다. 유리의 봉합선과 금속판의 이음을
// 함께 쓴다. 높이가 달라도 실제 줄눈 너비는 유지하고 둘레 법선 방향으로 뺀다.
function reveal(m, a, b, c, t, width, start = 0, end = a.length, tint, finish, rise = 0) {
  const group = c === centerC ? chavitLights : c === centerS ? solvitLights : gavitLights;
  const row = group[m.fine ? 0 : 1];
  const mark = (i, side) => {
    const j = i % a.length, u = a[j], v = b[j];
    const d = Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]);
    const [x, y, z] = mix(u, v, t + rise * (i - start) / (end - start) + side * width * .5 / d);
    const r = (rise ? .228 : .065) / Math.hypot(x - c[0], z - c[1]);
    return [x + (x - c[0]) * r, y, z + (z - c[1]) * r];
  };
  let low = mark(start, -1), high = mark(start, 1);
  for (let i = start; i < end; i++) {
    const p = mark(i + 1, -1), q = mark(i + 1, 1);
    const index = (i * 7 + Math.round(t * 31)) % 10;
    const [color, look] = row[index < 6 ? 0 : index < 9 ? 1 : 2];
    solid(m, [low, p, q, high], tint ?? color, finish ?? look, [low[0] - c[0], 0, low[2] - c[1]]);
    low = p;
    high = q;
  }
}

// 옥상 가장자리를 따라 휘어진 난간과 벽. 가운데가 열린 구간은 막지 않는다.
function arc(m, low, high, a, b, color, look) {
  for (let i = a; i < b; i++) {
    const j = i % low.length, k = (j + 1) % low.length;
    solid(m, [low[j], low[k], high[k], high[j]], color, look, [low[j][2] - low[k][2], .2, low[k][0] - low[j][0]]);
  }
}

function mainHall(m) {
  const c = centerG, n = m.fine ? 44 : 16, at = deck(m, gavit, 4881, n, c);
  const level = (s, y, offset = 0) => at(s, y).map(([x, h, z], i) => {
    // 북쪽의 휘어진 안쪽 유리벽과 외곽 계단은 층마다 물러나는 깊이가 다르다.
    const a = Math.sin(Math.PI * Math.min(1, Math.max(0, (i / n - .548) / .158)));
    const b = Math.sin(Math.PI * Math.min(1, Math.max(0, (i / n - .006) / .208)));
    const inset = offset + (y < 14 ? 5 : 3) * b;
    const t = i / n, weight = Math.max(0, Math.min(1, (y - 7.4) / 12));
    const back = weight * Math.max(0, 1 - Math.min(Math.abs(t - .044), 1.044 - t) ** 2 / .023);
    return [x + inset * .59 + back * 9, h, z - inset * .71 + a * (y < 8 ? 6.1 : 3.25) - back * 13];
  });
  const bandColor = m.finish('metal-cassette', '#dae2e4', .18, .21);
  const terrace = m.finish('concrete', '#68695f', .25, .26);
  // 가빛은 한쪽으로 비껴 선 유리벽과 위로 넓어지는 큰 날개가 겹친다.
  const floor = (s0, s1, y0, y1, offset, j) => {
    const top = level(s1, y1 - (m.fine ? .219 : 1.055), offset), ledge = level(s1 + .028, y1, offset);
    // 유리 한 장을 층 끝까지 이어서 세로 부재가 멀리서 벽을 가르지 않는다.
    const foot = level(s0, y0, offset), head = level(s1, y1, offset);
    roundedSkin(m, [foot, head], ['#225362', '#256573', '#397782'][j], clear);
    const seams = m.fine ? 9 : 1;
    for (let i = 0; i < seams; i++) reveal(m, foot, head, c, (i + .32) / seams, m.fine ? .141 : .44);
    // 사진에서 층마다 한 차례 비스듬히 올라가는 얇은 띠. 시작점은 둔치 쪽이다.
    reveal(m, foot, head, c, .012, m.fine ? .158 : .43, 0, n, '#a9c4c8', pearl, .974);
    band(m, top, ledge, c, bandColor);
    m.floor(ledge.map(([x, , z]) => [x, z]), y1, terrace);
    if (j < 2) {
      const lo = at(s1 + .12, y1 - .43), hi = at(s1 + .12, y1);
      const end = Math.round(n * .425), start = Math.round(n * .231);
      arc(m, lo, hi, start, end, '#b8c7c6', steel);
      arc(m, hi, at(s1 + .12, y1 + 1.03), start, end, '#37606a', glass);
      m.floor([...hi.slice(start, end + 1), ...top.slice(start, end + 1).reverse()].map(([x, , z]) => [x, z]), y1 + .015, terrace);
    }
    if (m.fine) {
      const lo = ledge.map(([x, y, z]) => [x, y - .09, z]);
      hoop(m, lo, ledge, c, '#acd1d2', edgeLight);
      // 솔빛 쪽에서 본 반원형 테라스와 양 끝의 유리 난간.
      if (j < 2) {
        const start = 19, end = 26, k = s1 + (j ? .039 : .114);
        const lip = h => at(k, h);
        const inside = head.slice(start, end + 1);
        m.floor([...lip(y1).slice(start, end + 1), ...inside.reverse()].map(([x, , z]) => [x, z]), y1 + .042, terrace);
        arc(m, lip(y1 - .34), lip(y1 + .04), start, end, '#8baeb0', steel);
        arc(m, lip(y1 + .04), lip(y1 + 1.06), start, end, '#397687', glass);
        arc(m, lip(y1 + 1.06), lip(y1 + 1.19), start, end, '#b7ced3', pearl);
      }
      for (let i = 0; i < n; i++) {
        const a = foot[i], b = head[i];
        const shift = p => [p[0] + (p[0] - c[0]) * .006, p[1], p[2] + (p[2] - c[1]) * .006];
        ribbon(m, shift(a), shift(b), .067, [a[0] - c[0], 0, a[2] - c[1]], '#295765', steel);
      }
    }
  };
  floor(.72, .807, 1.37, 7.4, 0, 0);
  floor(.807, .91, 7.4, 14.3, .17, 1);
  floor(.91, .994, 14.3, 20.68, .17, 2);
  // 옥상 유리벽은 아래 세 층의 각진 모서리를 따르지 않는다.
  const roof = (r, h) => Array.from({ length: n }, (_, i) => {
    const angle = i * Math.PI * 2 / n, x = r * Math.sin(angle), z = r * .84 * Math.cos(angle);
    return [-46.7 + x * .65 + z * .76, h, 30.1 - x * .76 + z * .65];
  });
  const ringBase = roof(14.1, 20.68), ringTop = roof(14, 25.46);
  roundedSkin(m, [ringBase, ringTop], '#478090', glass);
  if (m.fine) reveal(m, ringBase, ringTop, [-46.7, 30.1], .82, .112);
  hoop(m, roof(14.1, 25.46), roof(14.24, 26.4), c, '#709196', glass);
  hoop(m, roof(14.24, 26.4), roof(14.24, 27), c, silver, steel);
  m.floor(roof(14.24, 27).map(([x, , z]) => [x, z]), 27, m.finish('concrete', '#737761', .33, .26));
  ribbon(m, [-55, 27.04, 34], [-38, 27.04, 26.8], 1.71, [0, 1, 0], '#d6c693', { rough: .74 });
  if (m.fine) {
    const rim = y => level(1.02, y, .17);
    hoop(m, rim(20.68), rim(21.84), c, '#48656d', glass);
    hoop(m, rim(21.84), rim(22.05), c, silver, steel);
    arc(m, roof(14.36, 20.78), roof(14.36, 26.97), 28, 38, '#99a9a7', steel);
    arc(m, roof(14.43, 27.04), roof(10.95, 27.04), 28, 38, '#b0b5ad', steel);
    for (const [x, z, s] of [[-39.84, 11.3, 1], [-34.8, 12, 1.42], [-67, 43, 1.5]]) {
      m.box(x - s, x + s, 20.71, 22.76, z - 1.66, z + 1.66, bandColor);
    }
    for (const [x, z] of [[-25, 22], [-26.5, 31.8], [-29, 38.8]]) {
      const ring = Array.from({ length: 10 }, (_, i) => [x + 1.9 * Math.cos(i * Math.PI / 5), z + 1.9 * Math.sin(i * Math.PI / 5)]);
      drum(m, x, z, 1.9, 1.9, 20.68, 21.13, bandColor, 10);
      m.floor(ring, 21.13, m.finish('concrete', '#526842', .24, .18));
    }
    // 남서쪽으로 두 번 꺾여 내려가는 테라스의 바깥 벽.
    for (const [s, h] of [[.961, 7.41], [1, 14.31]]) {
      arc(m, at(s, h - 3), at(s, h), 40, 49, '#355761', glass);
      arc(m, at(s, h), at(s - .21, h + .04), 39, 50, '#656257', steel);
      arc(m, at(s, h), at(s, h + 1.08), 39, 50, '#a8bdc1', glass);
      arc(m, at(s, h + 1.08), at(s, h + 1.28), 39, 50, silver, steel);
    }
    // 옥상에서 물러선 원형 벽과 그 뒤로 올라가는 계단.
    arc(m, roof(14.94, 20.71), roof(14.94, 22.49), 4, 19, '#b8cdd0', pearl);
    arc(m, roof(14.94, 22.49), roof(14.56, 22.49), 4, 19, silver, steel);
    for (let i = 0; i < 12; i++) {
      const angle = 1.38 + i * .079, x = Math.sin(angle), z = Math.cos(angle), h = 20.77 + .49 * i;
      const p = r => [-46.7 + x * r, h, 30.1 + z * r];
      ribbon(m, p(14.4), p(10.3), 1.17, [0, 1, 0], '#b6b7ad', steel);
    }
    for (let i = 0; i < 7; i++) {
      const x = -63.5 + .72 * i, z = 42.41 + 1.31 * i;
      ribbon(m, [x, 20.95, z], [x + 4.36, 20.95, z - 2.4], 1.22, [0, 1, 0], '#345360', glass);
    }
    // 진입로의 두꺼운 유리 측벽은 정면 테라스 양 끝에서만 올라간다.
    const a = level(.763, 1.36), b = level(1.04, 21.9);
    for (const i of [15, 21, 29]) {
      const r = i / n, j = (i + 1) % n;
      solid(m, [a[i], a[j], b[j], b[i]], r < .5 ? '#476d79' : '#456c71', glass, [a[i][0] - c[0], .1, a[i][2] - c[1]]);
      strut(m, a[i], b[i], .215, '#617f85', steel);
    }
    const cap = y => roof(14.42, y);
    hoop(m, cap(27.03), cap(27.29), c, '#b7c5be', pearl);
    const grass = m.finish('concrete', '#718959', .46, .13);
    m.floor([[-56.6, 33.3], [-42.3, 21.44], [-38.81, 25.74], [-52.2, 36.13]], 27.029, grass);
  }
}

// 채빛의 물가 잔디밭에는 둥근 야외 탁자와 낮은 의자, 끝부분에는 긴 지붕이 보인다.
function lawn(m) {
  const leg = m.finish('metal-cassette', '#798589', .13, .17);
  const seats = m.finish('metal-cassette', '#dcded9', .19, .11);
  const shade = m.finish('metal-cassette', '#795449', .28, .24);
  const top = m.finish('stone-large', '#f2f1dc', .15, .15);
  for (const [x, z] of [[60.37, -70.29], [63.76, -70.8], [67.19, -69.14], [70, -66.58],
    [69.38, -62.99], [71.17, -59.92], [66.84, -65.85], [63.32, -68.24]]) {
    drum(m, x, z, .116, .094, 1.41, 2.16, leg, 5);
    const circle = Array.from({ length: 9 }, (_, j) => [x + .667 * Math.cos(j * .698), z + .667 * Math.sin(j * .698)]);
    m.floor(circle, 2.18, top);
    for (const s of [-1, 1]) {
      const side = x + s * .927;
      m.box(side - .25, side + .25, 1.48, 1.84, z - .24, z + .24, seats);
      m.box(side + s * .21 - .05, side + s * .21 + .05, 1.84, 2.188, z - .24, z + .24, seats);
    }
  }
  m.box(68.84, 71.9, 1.37, 3.55, -55.06, -47.61, leg);
  m.box(68.51, 72.25, 3.55, 3.77, -55.37, -47.34, shade);
  for (let j = 0; j < 6; j++) {
    const z = -54.73 + j * 1.168;
    solid(m, [[71.93, 2.15, z], [71.93, 2.15, z + 1.026], [71.93, 3.42, z + 1.026], [71.93, 3.42, z]], '#6f9ba8', glass, [1, 0, 0]);
  }
}

function latticeHall(m) {
  const c = centerC, n = m.fine ? 48 : 16, at = deck(m, chavit, 3477, n, c);
  if (m.fine) lawn(m);
  // 채빛의 둥근 금속 외피. 정면의 짧은 쪽만 비워 두고 안쪽에 유리를 잇는다.
  const a = Math.round(n * .54), b = Math.round(n * .69);
  const low = at(.81, 1.37), sill = at(.881, 3.49);
  roundedSkin(m, [low, sill], '#598391', glass);
  const profile = [[.88, 3.49], [.973, 5.53], [1.048, 8.72], [1.053, 12.33], [.997, 15.27], [.863, 17.81]];
  const rings = profile.map(([s, y]) => at(s, y));
  const inset = profile.map(([s, y]) => at(s * .906, y));
  const sector = (row, start, end) => Array.from({ length: end - start + 1 }, (_, i) => row[(i + start) % n]);
  foldedRoof(m, rings.map(row => sector(row, b, a + n)), '#d0d7d7', { rough: .305, metal: .36 });
  foldedRoof(m, inset.map(row => sector(row, a, b)), '#477382', glass);
  for (let k = 1; k < rings.length; k++) {
    const u = rings[k - 1], v = rings[k], lo = inset[k - 1], hi = inset[k];
    for (const i of [a, b]) solid(m, [u[i], v[i], hi[i], lo[i]], silver, pearl, [u[i][0] - c[0], 0, u[i][2] - c[1]]);
    // 가운데에서 가장 넓은 단면에 여덟 줄을 두면 판 간격은 약 45cm다.
    const steps = m.fine ? [0, 5, 7, 8, 7, 6][k] : 1;
    for (let j = 0; j < steps; j++) {
      reveal(m, u, v, c, (j + .4) / steps, m.fine ? .071 : .194, b, a + n);
    }
    if (m.fine) {
      reveal(m, u, v, c, .983, .078, b, a + n, '#f1f2ee', pearl);
      if (k === 2 || k === 4) reveal(m, lo, hi, c, .81, .42, a, b, '#b3bdbd', pearl);
      reveal(m, lo, hi, c, .42, .29, a, b);
    }
  }
  // 가운데가 열린 은회색 고리. 반원형 금속판이 정면 유리 위까지 돌아온다.
  const roof = [rings.at(-1), at(.762, 18.73), at(.625, 19.18), at(.493, 19.13), at(.348, 18.63)];
  roundedSkin(m, roof, '#d8dede', { rough: .31, metal: .41 });
  hoop(m, at(.348, 18.63), at(.348, 17.69), c, '#838f92', steel);
  m.floor(at(.348, 17.69).map(([x, , z]) => [x, z]), 17.69, m.finish('metal-roof', '#7296a3', .27, .2));
  if (m.fine) {
    for (const [s, y] of [[.762, 18.73], [.625, 19.18], [.493, 19.13], [.348, 18.63]]) {
      hoop(m, at(s + .003, y + .027), at(s - .003, y + .068), c, '#a9b2b6', pearl);
    }
    arc(m, inset.at(-1), rings.at(-1), a, b, '#b1babc', steel);
    // 잔디밭 안쪽 두 층의 현관과 넓은 층 마루. 건물 입구 쪽은 같은 폭의 간격을 남긴다.
    const port = [at(.819, 1.385), at(.821, 5.41), at(.894, 9.27), at(.91, 12.48)];
    for (let k = 1; k < port.length; k++) {
      const u = port[k - 1], v = port[k];
      arc(m, u, v, a + 1, b - 1, k === 3 ? '#466678' : '#283f4a', glass);
      arc(m, v, v.map(([x, y, z]) => [x, y + .36, z]), a + 1, b - 1, '#a9a6a1', pearl);
      for (let i = a + 1; i < b; i++) strut(m, u[i], v[i], .085, '#818686', steel);
    }
    // 맞은편 지붕 끝은 바깥으로 갈수록 벌어진다. 위에서 보이는 부챗살과 흰 테두리.
    const near = at(.358, 19.82), middle = at(.82, 20.33), end = at(1.031, 18.44);
    for (let i = -1; i <= 7; i++) {
      const j = (i + n) % n, r = (j + 1) % n;
      const x = mix(near[1], near[6], (i + 1) / 8);
      strut(m, x, middle[j], .122, silver, pearl);
      strut(m, middle[j], end[j], .126, silver, pearl);
      if (i < 7) strut(m, end[j], end[r], .236, '#f2f3ec', pearl);
      if (i === -1 || i === 7) {
        const post = [end[j], at(1.087, 15.3)[j], at(1.093, 9.49)[j], at(.97, 1.37)[j]];
        for (let t = 1; t < post.length; t++) strut(m, post[t - 1], post[t], .242, '#e0e7eb', pearl);
      }
    }
    // 한강 쪽 얇은 난간은 사진에서 금속 외피를 따라 왼쪽으로 휘어 나온다.
    arc(m, at(1.126, 1.38), at(1.126, 12.59), Math.round(n * .288), a - 3, '#557986', glass);
    arc(m, at(1.126, 12.59), at(1.126, 13.15), Math.round(n * .288), a - 3, silver, pearl);
  }
  // 북동쪽 잔디밭을 향하는 한 구간의 교차 격자. 두 아치 사이에서만 지붕까지 올라간다.
  const frame = [[.922, 1.39], [1.031, 5.16], [1.089, 9.37], [1.087, 13.55],
    [1.016, 17.72], [.88, 19.98], [.637, 20.92], [.35, 19.86]].map(([s, y]) => at(s, y));
  for (let k = 1; k < frame.length; k++) {
    const p = frame[k - 1], q = frame[k];
    for (const i of [a, b]) {
      const out = [p[i][0] - c[0], k >= 5 ? 19 : 0, p[i][2] - c[1]];
      if (m.fine) strut(m, p[i], q[i], .365, '#f7f8f8', pearl);
      else ribbon(m, p[i], q[i], 1.11, out, silver, pearl);
    }
    for (let i = a; i < b; i++) {
      const hint = k > 5 ? [0, 1, 0] : [p[i][0] - c[0], 0, p[i][2] - c[1]];
      const lift = t => k > 5 ? [t[0], t[1] + .087, t[2]] : t;
      ribbon(m, lift(p[i]), lift(q[i + 1]), m.fine ? .28 : 1.075, hint, '#eff4f4', pearl);
      ribbon(m, p[i + 1], q[i], m.fine ? .25 : 1.065, hint, '#d9e3e5', pearl);
      if (m.fine) {
        ribbon(m, p[i], p[i + 1], .117, hint, '#839499', steel);
        if (i !== a) ribbon(m, p[i], q[i], .097, hint, '#abbfc3', steel);
      }
    }
  }
}

function smallHall(m) {
  const c = centerS, n = m.fine ? 40 : 16, at = deck(m, solvit, 1271, n, c);
  const a = Math.round(n * .119), b = Math.round(n * .625);
  const wood = { rough: .56, metal: .04 };
  const frame = [[.868, 1.38], [.89, 3.47], [1.013, 6.24], [.988, 9.02], [.917, 11.41]].map(([s, h]) => at(s, h));
  // 솔빛 동쪽의 나무판은 위와 아래가 좁다. 북서쪽 절반은 한 장으로 휜 유리다.
  arc(m, frame[0], frame[1], a, b, '#69838a', glass);
  const half = rows => rows.map(r => r.slice(a, b + 1));
  foldedRoof(m, half(frame.slice(1)), '#c79f75', wood);
  if (m.fine) {
    for (let k = 2; k < frame.length; k++) {
      const lo = frame[k - 1], hi = frame[k];
      for (let j = 0; j < 7; j++) {
        const t = (j + .46) / 7;
        reveal(m, lo, hi, c, t, .047, a, b);
      }
      for (let i = a; i <= b; i++) {
        const p = lo[i], q = hi[i], d = [p[0] - c[0], 0, p[2] - c[1]];
        const lift = v => [v[0] + d[0] * .012, v[1], v[2] + d[2] * .012];
        ribbon(m, lift(p), lift(q), .081, d, '#af875f', wood);
      }
    }
  }
  const base = at(1.017, 1.39), top = at(1.017, 11.46);
  const front = ring => ring.slice(b).concat(ring.slice(0, a + 1));
  foldedRoof(m, [front(base), front(top)], '#85b9c3', clear);
  for (const j of [a, b]) {
    for (let i = 1; i < frame.length; i++) {
      const point = k => [base[j][0], frame[k][j][1], base[j][2]];
      solid(m, [point(i - 1), point(i), frame[i][j], frame[i - 1][j]], '#648896', glass, [base[j][0] - c[0], 0, base[j][2] - c[1]]);
    }
  }
  arc(m, at(1.023, 11.46), at(1.026, 11.68), b, a + n, silver, pearl);
  const count = m.fine ? 10 : 2;
  for (let i = 0; i < count; i++) reveal(m, base, top, c, (i + .34) / count, m.fine ? .117 : .469, b, a + n);
  if (m.fine) {
    reveal(m, base, top, c, .519, .154, b, a + n, '#9cbabe', steel);
    for (const i of [a, b]) strut(m, base[i], top[i], .13, silver, pearl);
  }
  // 가운데가 열린 지붕. 안쪽 원통 벽 아래로 한 층 낮은 바닥이 보인다.
  const rim = at(.725, 12.84), inner = at(.451, 12.87), terrace = at(.451, 8.34);
  roundedSkin(m, [frame.at(-1), rim, inner], '#b39e8c', pearl);
  hoop(m, inner, terrace, c, '#485966', steel);
  m.floor(terrace.map(([x, , z]) => [x, z]), 8.34, m.finish('concrete', '#867f7a', .23, .23));
  hoop(m, at(.452, 12.83), at(.453, 13.02), c, silver, pearl);
  arc(m, at(1.009, 11.43), at(.75, 11.48), b, a + n, '#796c67', steel);
  reveal(m, frame.at(-1), rim, c, .32, .148, a, b);
  arc(m, at(.99, 1.39), at(1.02, 1.66), 0, n, '#6f777d', steel);
  if (!m.fine) return;
  // 실외 계단과 지붕 위의 작은 승강장.
  const concrete = m.finish('concrete', '#c2c0b6', .19, .24);
  m.box(-53.92, -51.03, 8.35, 13.54, -54.86, -51.93, concrete);
  for (let i = 0; i <= 11; i++) {
    const angle = 1.41 - .133 * i, x = Math.sin(angle), z = Math.cos(angle), h = 8.56 + i * .379;
    const p = r => [c[0] + r * x, h, c[1] + r * z];
    ribbon(m, p(2.3), p(5.32), .65, [0, 1, 0], '#aeb8b8', pearl);
  }
  hoop(m, rim, at(.725, 13.01), c, '#ebddc7', pearl);
  for (let i = a; i <= b; i += 2) {
    const p = frame.at(-1)[i], q = inner[i];
    ribbon(m, [p[0], p[1] + .14, p[2]], rim[i], .119, [0, 1, 0], silver, pearl);
    ribbon(m, rim[i], [q[0], q[1] + .14, q[2]], .118, [0, 1, 0], silver, pearl);
  }
}

export function someSevit(lib, place = {}) {
  const m = new Mason(lib, place);
  // 사진 대조 때는 함께 본다. 지도에서는 각 번호에 해당하는 건물만 그린다.
  const island = place.args?.island;
  if (!island || island === 'gavit') mainHall(m);
  if (!island || island === 'chavit') latticeHall(m);
  if (!island || island === 'solvit') smallHall(m);
  return m.build('Some Sevit');
}

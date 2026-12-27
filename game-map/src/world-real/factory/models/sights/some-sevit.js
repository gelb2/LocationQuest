// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#세빛섬)
// -12_5 조각의 (400, -80)이 원점이다. 세빛섬 운영사의 부체 면적, 수치지도 세 동의 윤곽과 중심을 쓴다.
import { Mason } from '../mason.js';
import { band, curvedRing, drum, hoop, ribbon, roundedSkin, scaled, solid, strut } from './parts-large.js';

const gavit = [[-78, 67.2], [-76.2, 71.4], [-70.5, 75.9], [-64.9, 76.7], [-53.8, 71.1], [-53.9, 66.2], [-44.7, 63.1], [-45.1, 57.1], [-36.3, 56.6], [-36.4, 52.1], [-26.9, 48.5], [-21.1, 43.2], [-17.3, 31.5], [-15.3, 18.3], [-17.3, 17], [-15.5, 10.5], [-16.5, 7.4], [-20.6, 4.6], [-28.8, 1.1], [-35.5, 0.3], [-50.3, 4.9], [-60.8, 16.6], [-69.7, 34.5], [-77.1, 56.6]];
const chavit = [[21.3, -41.7], [22.6, -36], [25.2, -30.3], [30.6, -26.5], [37.8, -24.9], [48.9, -26.5], [59.1, -34.4], [63.4, -39.9], [67, -48.2], [67.2, -54.8], [64.1, -61.6], [56, -66], [47.4, -67.6], [38.6, -66], [31.6, -61.8], [26.4, -55.5], [22.6, -48.3]];
const solvit = [[-72.5, -53.6], [-70.8, -48.5], [-65.7, -44.8], [-59.6, -43.2], [-54, -43.7], [-48, -46.1], [-41.5, -52], [-39.2, -56.5], [-40.1, -60.8], [-43.4, -64.5], [-47.8, -66], [-55, -67], [-62.1, -66.3], [-68.8, -62.7], [-71.7, -58.4]];
const silver = '#dbe4e8', steel = { rough: .32, metal: .68 }, glass = { rough: .15, metal: .51 };
const lamps = { rough: .32, metal: .28, glow: 1.4 }, rose = { rough: .24, metal: .19, glow: 13.5 };
const mix = (a, b, t) => a.map((x, i) => x + t * (b[i] - x));

// 수면에 맞닿는 부체의 윤곽은 건물과 다르다. 항공사진의 뾰족한 두 끝과 선착장을 따라 잰다.
const pontoons = [
  [[-85, 72], [-81, 39], [-73, 14], [-52, 1], [-19, -10], [-9, 3], [-14, 35], [-29, 59], [-44, 69], [-74, 91]],
  [[8, -19], [14, -51], [27, -67], [63, -78], [74, -71], [72, -39], [58, -23], [37, -17], [11, -9]],
  [[-83, -48], [-77, -60], [-61, -69], [-40, -71], [-26, -59], [-39, -40], [-62, -34], [-80, -41]],
];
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
    hoop(m, at(k + .001, 1.13), at(k + .001, 1.34), center, '#fbd999', lamps);
    const high = at(k - .037, 2.5), low = at(k - .037, 1.36);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      ribbon(m, high[i], high[j], .113, [0, 1, 0], '#d6c5b4', { ...steel, glow: .51 });
      const out = [low[i][0] - center[0], 0, low[i][2] - center[1]];
      for (const t of [0, .33, .67]) ribbon(m, mix(low[i], low[j], t), mix(high[i], high[j], t), .092, out, '#b5b1ab', steel);
      if (i % 3 === 0) {
        ribbon(m, low[i], high[i], .2, out, '#a4987f', steel);
        const [x, y, z] = high[i];
        ribbon(m, [x, y, z], [x, y + .65, z], .59, out, '#fff0b5', { ...lamps, glow: 5.61 });
        const [p, , q] = mix(low[i], [center[0], 1.36, center[1]], .11);
        ribbon(m, [x, 1.414, z], [p, 1.414, q], 1.33, [0, 1, 0], '#bea475', { rough: .63, glow: .68 });
      }
    }
  }
  return (s, y) => scaled(wall, center, s, y);
}

// 세로로 긴 유리 칸. 낮에는 주변 빛을 반사하고 밤에는 방마다 다른 밝기의 경관 조명이 켜진다.
function panes(m, a, b, c, section, bars, pink = false) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length, x = a[i][0] - c[0], z = a[i][2] - c[1], out = [x, .08, z];
    const edge = (v, t) => mix(v[i], v[j], t);
    for (let k = 0; k < bars; k++) {
      const u = k / bars, v = (k + 1) / bars, pick = (i * 7 + k + section * 3) % 11;
      // 점등한 칸도 낮에는 짙은 유리다. 반사광은 유리 표면, 조명은 야간의 발광량에 둔다.
      const lit = section < 6 && (pink ? pick !== 8 : pick % 3 === 0 || pick < 6);
      const base = pick === 9 ? '#43818a' : '#39657a';
      const color = lit ? (pick % 2 ? '#300929' : '#2b0624') : base;
      const hall = !pink && (section === 0 || section === 2) && (i % 6 === 2 || pick === 7);
      const glow = lit ? 11 + (pick % 5) * 7.45 : pick === 4 ? -.33 : .063;
      solid(m, [edge(a, u), edge(a, v), edge(b, v), edge(b, u)], hall ? '#436378' : color, { rough: .16, metal: lit ? .29 : .3, glow: hall ? -.44 : glow }, out);
      if (m.fine) {
        const lift = (p, k) => [p[0] + (p[0] - c[0]) * k, p[1], p[2] + (p[2] - c[1]) * k];
        ribbon(m, lift(edge(a, u), .0034), lift(edge(b, u), .0034), .117, out, '#97acb3', steel);
        ribbon(m, lift(edge(a, v), .0072), lift(edge(b, v), .0072), .084, out, '#6a1758', { ...rose, glow: 7.2 });
      }
    }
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
  const c = [-47.2, 37.7], n = m.fine ? 44 : 16, at = deck(m, gavit, 4881, n, c);
  const level = (s, y, offset = 0) => at(s, y).map(([x, h, z], i) => {
    // 북쪽의 휘어진 안쪽 유리벽과 외곽 계단은 층마다 물러나는 깊이가 다르다.
    const a = Math.sin(Math.PI * Math.min(1, Math.max(0, (i / n - .548) / .158)));
    const b = Math.sin(Math.PI * Math.min(1, Math.max(0, (i / n - .006) / .208)));
    const inset = offset + (y < 14 ? 5 : 3) * b;
    const t = i / n, weight = Math.max(0, Math.min(1, (y - 7.4) / 12));
    const back = weight * Math.max(0, 1 - Math.min(Math.abs(t - .044), 1.044 - t) ** 2 / .023);
    return [x + inset * .59 + back * 9, h, z - inset * .71 + a * (y < 8 ? 6.1 : 3.25) - back * 13];
  });
  const bandColor = m.finish('metal-cassette', '#afb9b6', .18, .21);
  const terrace = m.finish('concrete', '#68695f', .25, .26);
  // 가빛은 한쪽으로 비껴 선 유리벽과 위로 넓어지는 큰 날개가 겹친다.
  const floor = (s0, s1, y0, y1, offset, j) => {
    const top = level(s1, y1 - (m.fine ? .44 : 1.19), offset), ledge = level(s1 + .028, y1, offset);
    // 층 사이의 얇은 금속 띠 뒤까지 유리를 올린다.
    panes(m, level(s0, y0, offset), level(s1, y1, offset), c, j, m.fine ? 3 : 2);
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
      hoop(m, level(s1 + .03, y1 - .29, offset), ledge, c, '#dec4ad', lamps);
      const feet = level(s0 + .015, y0, offset);
      for (let i = 0; i < n; i += 5) strut(m, feet[i], ledge[i], .31, silver, steel);
    } else {
      // 손가락으로 지도 축소 시에도 층마다 밝은 끝선과 비스듬한 기둥이 남는다.
      const feet = level(s0 + .028, y0, offset);
      for (let i = 0; i < n; i += 2) {
        const [x, , z] = feet[i];
        ribbon(m, feet[i], ledge[i], 1.19, [x - c[0], .14, z - c[1]], '#abc2cc', { ...steel, glow: .21 });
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
  panes(m, roof(14.1, 20.68), roof(14, 25.46), [-46.7, 30.1], 5, 1);
  hoop(m, roof(14.1, 25.46), roof(14.24, 26.4), c, '#69858d', glass);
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
    arc(m, roof(14.94, 20.71), roof(14.94, 22.49), 4, 19, '#93a4a7', steel);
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
    // 선착장 쪽 비스듬한 외곽 기둥.
    const a = at(.84, 1.36), b = level(1.04, 21.9);
    for (let i = 0; i < n; i += 6) strut(m, a[i], b[i], .56, silver, steel);
  }
}

function latticeHall(m) {
  const c = [44.1, -46.4], n = m.fine ? 48 : 16, at = deck(m, chavit, 3477, n, c);
  // 채빛의 배가 부른 유리 벽과 둥글게 접혀 올라가는 은색 지붕.
  const sections = [[.836, 1.37], [.897, 4.55], [.983, 7.8], [1, 11.26], [.959, 14.93], [.856, 17.48]];
  const ends = i => {
    const u = (1 + i / n) % 1;
    return Math.abs(u - .068) <= .084 || Math.abs(u - .638) <= .087;
  };
  const skin = (s, y) => at(s, y).map((p, i) => {
    const k = ends(i) ? .886 : .976;
    return [c[0] + (p[0] - c[0]) * k, y, c[1] + (p[2] - c[1]) * k];
  });
  const levels = sections.map(([s, y]) => skin(s, y));
  for (let i = 1; i < levels.length; i++) {
    const [s, y] = sections[i];
    panes(m, levels[i - 1], levels[i], c, i, 2, true);
    if (m.fine) {
      hoop(m, skin(s + .007, y - .2), skin(s + .007, y + .04), c, '#3f545b', steel);
      if (i === 1) hoop(m, skin(s + .02, y - 1.2), skin(s + .02, y - .21), c, '#899381', { ...glass, glow: -.82 });
    }
  }
  const roof = [levels.at(-1), at(.74, 18.69), at(.59, 19.06), at(.42, 18.77), at(.33, 18.38)];
  roundedSkin(m, roof, '#a6b3bb', steel);
  if (m.fine) {
    hoop(m, at(.811, 18.39), at(.73, 18.9), c, '#652256', { ...rose, glow: 4.81 });
    hoop(m, at(.84, 18.02), at(.81, 18.53), c, '#59344f', { ...rose, glow: 3.54 });
  }
  hoop(m, at(.33, 18.38), at(.33, 17.39), c, '#414954', steel);
  m.floor(at(.33, 17.39).map(([x, , z]) => [x, z]), 17.39, m.finish('metal-roof', '#5f7d89', .27, .2));
  // 투명한 격자 양옆으로 밝은 띠가 흘러간다. 두꺼운 아치와 가는 대각선 살을 나눈다.
  const ribs = [[.918, 1.38], [1.046, 5.5], [1.098, 10], [1.1, 14.2], [1.048, 17.6], [.93, 20.03], [.69, 20.82], [.38, 20.82]].map(([s, y]) => at(s, y));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, out = [ribs[3][i][0] - c[0], 1, ribs[3][i][2] - c[1]];
    if (!ends(i) || !ends(j)) continue;
    const frame = !ends(i - 1) || !ends(i + 2);
    if (i / n > .57 && i / n < .69) {
      const lower = skin(.99, 7.31), upper = skin(1.02, 10.32);
      solid(m, [lower[i], lower[j], upper[j], upper[i]], '#6f8c98', { ...glass, glow: -.76 }, out);
    }
    if (m.fine) {
      // 3개 층의 유리 뒤를 사선으로 오르는 통로.
      for (let b = 1; b <= 3; b++) {
        const y = (k, offset) => 2.03 + 5.34 * (b - 1) + (k / n - (k / n > .46 ? .55 : 0)) * 29.5 + offset;
        const point = (k, off) => [ribs[1][k][0], Math.min(19.81, y(k, off)), ribs[1][k][2]];
        solid(m, [point(i, 0), point(j, 0), point(j, .67), point(i, .67)], '#863764', { ...steel, glow: 1.38 }, out);
      }
    }
    for (let row = 1; row < ribs.length; row++) {
      const a = ribs[row - 1], b = ribs[row], hint = row > 5 ? [0, 1, 0] : out;
      ribbon(m, a[i], b[j], m.fine ? .18 : 1.21, hint, '#9faeba', { ...steel, glow: .114 });
      if (row >= 6 && m.fine) ribbon(m, a[i], a[j], .23, [0, 1, 0], '#6d1657', { ...rose, glow: 4.61 });
      ribbon(m, a[j], b[i], m.fine ? .162 : 1.13, hint, '#99aab5', steel);
      if (frame || i % 3 === 0) {
        const q = !ends(i + 2) ? j : i;
        if (m.fine && frame) strut(m, a[q], b[q], .372, silver, { ...steel, glow: .183 });
        else ribbon(m, a[q], b[q], m.fine ? .23 : 1.16, hint, silver, steel);
      }
      if (m.fine) ribbon(m, a[i], a[j], .083, hint, '#798b96', steel);
    }
  }
  // 면적이 큰 두 유리벽은 끝의 철골과 높이도 곡률도 다르다.
  const screen = [[1.025, 4.2], [1.061, 7.42], [1.069, 10.52], [1.051, 13.71], [1.021, 15.79]].map(([s, y]) => at(s, y));
  for (const [lo, hi] of [[.166, .548], [.733, .978]]) {
    const a = Math.ceil(lo * n), b = Math.floor(hi * n);
    for (let k = 1; k < screen.length; k++) {
      for (let i = a; i < b; i++) {
        const p = screen[k - 1], q = screen[k], j = i + 1, out = [p[i][0] - c[0], .09, p[i][2] - c[1]];
        const warm = lo > .7 && i / n > .755 && i / n < .921 && k <= 3;
        const toned = (i + k) % 5 === 0;
        const color = toned ? '#4a1c43' : '#310627';
        solid(m, [p[i], p[j], q[j], q[i]], warm ? '#63818f' : color, { rough: .167, metal: .29, glow: warm ? (k === 2 ? -1.21 : -.66) : toned ? 5.87 : 19.8 + (i + k) % 4 * 6.42 }, out);
        if (!m.fine) {
          const lift = u => [u[0] + .27 * out[0] / 20, u[1], u[2] + .27 * out[2] / 20];
          ribbon(m, lift(p[i]), lift(q[i]), 1.44, out, '#2b032c', { ...rose, glow: k === 2 ? 32 : 20 });
          ribbon(m, lift(p[i]), lift(p[j]), 1.13, out, '#7e939e', { ...steel, glow: .12 });
          continue;
        }
        for (const t of [0, .25, .5, .75]) {
          const lift = u => [u[0] + .19 * out[0] / 20, u[1], u[2] + .19 * out[2] / 20];
          const v = lift(mix(p[i], p[j], t)), w = lift(mix(q[i], q[j], t));
          ribbon(m, v, w, .16, out, '#94b5c2', steel);
          ribbon(m, lift(v), lift(w), .099, out, '#49013e', { ...rose, glow: k === 2 ? 10.3 : 6.3 });
        }
        ribbon(m, p[i], p[j], .16, out, '#283945', steel);
        ribbon(m, p[i], q[j], .086, out, '#738993', steel);
      }
    }
    if (m.fine) {
      for (const i of [a, b]) for (let j = 1; j < screen.length; j++) strut(m, screen[j - 1][i], screen[j][i], .26, silver, steel);
      arc(m, at(1.018, 15.8), at(1.022, 16.15), a, b, '#92a7af', steel);
      for (let i = a; i < b; i++) strut(m, screen[4][i], screen[4][i + 1], .173, '#cbdbdb', steel);
      for (let i = a; i < b; i++) {
        for (let j = 0; j < roof.length - 1; j++) {
          const lift = p => [p[0], p[1] + .064, p[2]];
          ribbon(m, lift(roof[j][i]), lift(roof[j + 1][i]), .083, [0, 1, 0], '#708087', steel);
        }
      }
      for (const [s, y] of [[.736, 18.73], [.582, 19.1], [.429, 18.83]]) arc(m, at(s, y), at(s + .012, y), a, b, '#627a88', steel);
    }
  }
}

function smallHall(m) {
  const c = [-56.15, -55.5], n = m.fine ? 32 : 10, at = deck(m, solvit, 1271, n, c);
  // 솔빛의 중앙을 열어 두고, 한쪽은 구릿빛 차양으로 감싼다.
  panes(m, at(.86, 1.37), at(.994, 6.4), c, 1, m.fine ? 3 : 2, true);
  panes(m, at(.994, 6.4), at(.908, 10.9), c, 2, m.fine ? 3 : 2, true);
  const skin = [[.882, 2.2], [1.02, 6.25], [.93, 10.78], [.73, 12.8], [.458, 13]].map(([s, y]) => at(s, y));
  roundedSkin(m, skin.slice(2), '#988268', { rough: .48, metal: .48 });
  hoop(m, at(.458, 13), at(.458, 5.4), c, '#493f3e', steel);
  arc(m, at(.46, 12.69), at(.46, 13.09), 0, n, silver, steel);
  const start = Math.round(n * .707), end = Math.round(n * 1.027);
  arc(m, at(1.017, 1.37), at(1.017, 11.3), start, end, '#581634', { ...glass, glow: 7.44 });
  arc(m, at(1.018, 11.19), at(1.019, 11.53), start, end, '#dfdeda', steel);
  arc(m, at(.987, 1.4), at(1.062, 1.74), 0, n, '#4c5362', steel);
  if (m.fine) {
    hoop(m, at(.899, 2.01), at(.955, 4.22), c, '#a77c71', { ...glass, glow: -.58 });
    hoop(m, at(.954, 10.67), at(.94, 11.19), c, '#8c0e4d', { ...rose, glow: 4.2 });
  }
  if (!m.fine) {
    // 먼 거리의 솔빛. 갓을 두른 구릿빛 살과 바깥쪽 유리 띠를 분리한다.
    arc(m, at(1.03, 5.62), at(1.04, 6.79), 0, n, '#a7886c', { ...steel, glow: .14 });
    for (let i = 0; i < start; i++) {
      const [x, , z] = skin[1][i];
      for (let k = 1; k < skin.length; k++) {
        const a = skin[k - 1], b = skin[k];
        ribbon(m, a[i], b[i], 1.56, k === 4 ? [0, 1, 0] : [x - c[0], .4, z - c[1]], '#b18e70', steel);
      }
    }
    return;
  }
  for (let i = start; i < end; i++) {
    const j = i % n;
    strut(m, at(1.021, 1.37)[j], at(1.021, 11.35)[j], .115, silver, steel);
  }
  const crown = at(.536, 12.9);
  arc(m, at(.831, 12.8), at(.831, 13.09), 2, start, silver, steel);
  arc(m, at(.996, 11.53), at(.882, 11.27), start, end, silver, steel);
  arc(m, at(1.041, 5.3), at(1.052, 5.6), 2, start, '#af815c', steel);
  for (let i = 0; i < n; i += 2) {
    const p = skin[2][i], q = skin[0][i];
    if (i < start) {
      strut(m, [p[0], 10.47, p[2]], [p[0], 10.96, p[2]], .46, '#9e095b', rose);
      strut(m, [q[0], 2.2, q[2]], [q[0], 2.61, q[2]], .41, '#aa1856', rose);
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (i % 2 === 0) strut(m, skin[2][i], crown[i], .165, '#c8895c', steel);
    if (i < start) {
      ribbon(m, skin[0][i], skin[0][j], .26, [0, 1, 0], '#9e1358', { ...rose, glow: 3.19 });
      ribbon(m, skin[2][i], skin[2][j], .25, [0, 1, 0], '#930d56', { ...rose, glow: 3.6 });
    }
  }
  for (let i = 2; i < start; i++) {
    const a = skin[2][i], out = [a[0] - c[0], 0, a[2] - c[1]];
    for (let j = 1; j < skin.length; j++) {
      const p = skin[j - 1], q = skin[j], hint = j === 4 ? [0, 1, 0] : out;
      for (let k = 0; k < 4; k++) {
        ribbon(m, mix(p[i], p[i + 1], k / 4), mix(q[i], q[i + 1], k / 4), .501, hint, k % 2 ? '#76133e' : '#b8956c', k % 2 ? { ...rose, glow: 8.46 } : { ...steel, glow: .17 });
      }
    }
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

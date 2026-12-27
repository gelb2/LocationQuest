// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#세빛섬)
// -12_5 조각의 (400, -80)이 원점이다. 세빛섬 운영사의 부체 면적, 수치지도 세 동의 윤곽과 중심을 쓴다.
import { Color } from 'three';
import { Mason } from '../mason.js';
import { band, curvedRing, drum, hoop, ribbon, roundedSkin, scaled, solid, strut } from './parts-large.js';

const gavit = [[-78, 67.2], [-76.2, 71.4], [-70.5, 75.9], [-64.9, 76.7], [-53.8, 71.1], [-53.9, 66.2], [-44.7, 63.1], [-45.1, 57.1], [-36.3, 56.6], [-36.4, 52.1], [-26.9, 48.5], [-21.1, 43.2], [-17.3, 31.5], [-15.3, 18.3], [-17.3, 17], [-15.5, 10.5], [-16.5, 7.4], [-20.6, 4.6], [-28.8, 1.1], [-35.5, 0.3], [-50.3, 4.9], [-60.8, 16.6], [-69.7, 34.5], [-77.1, 56.6]];
const chavit = [[21.3, -41.7], [22.6, -36], [25.2, -30.3], [30.6, -26.5], [37.8, -24.9], [48.9, -26.5], [59.1, -34.4], [63.4, -39.9], [67, -48.2], [67.2, -54.8], [64.1, -61.6], [56, -66], [47.4, -67.6], [38.6, -66], [31.6, -61.8], [26.4, -55.5], [22.6, -48.3]];
const solvit = [[-72.5, -53.6], [-70.8, -48.5], [-65.7, -44.8], [-59.6, -43.2], [-54, -43.7], [-48, -46.1], [-41.5, -52], [-39.2, -56.5], [-40.1, -60.8], [-43.4, -64.5], [-47.8, -66], [-55, -67], [-62.1, -66.3], [-68.8, -62.7], [-71.7, -58.4]];
const silver = '#dbe4e8', steel = { rough: .32, metal: .68 }, glass = { rough: .15, metal: .51 };
const pearl = { rough: .36, metal: .21 }, clear = { rough: .197, metal: .22 };
// 같은 RGB가 낮의 반사색과 밤의 발광색에 쓰인다. LED가 꺼지면 어두운 틈만
// 남도록 표면 반사색을 줄이고 그만큼 발광 배율을 높인다. 선형 색공간에서 계산한다.
// 지도에서 색을 채널당 8비트로 묶으므로 가장 어두운 조명은 더 낮추지 않는다.
const gain = 2;
const tints = new Map();
function diode(hex, ratio = gain) {
  if (!tints.has(hex)) tints.set(hex, new Color(hex).multiplyScalar(1 / ratio));
  return tints.get(hex);
}
const lamps = { rough: .32, metal: .28, glow: 1.4 }, rose = { rough: .24, metal: .19, glow: 13.5 * gain };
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
    hoop(m, at(k + .001, 1.13), at(k + .001, 1.34), center, '#fbd999', lamps);
    const high = at(k - .037, 2.5), low = at(k - .037, 1.36);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const [l, r] = opening(path, high[i], high[j]);
      for (const [a, b] of [[0, l], [r, 1]]) if (b - a > .002) {
        ribbon(m, mix(high[i], high[j], a), mix(high[i], high[j], b), .113, [0, 1, 0], '#d6c5b4', { ...steel, glow: .51 });
      }
      const out = [low[i][0] - center[0], 0, low[i][2] - center[1]];
      for (const t of [0, .33, .67]) if (t < l || t > r) ribbon(m, mix(low[i], low[j], t), mix(high[i], high[j], t), .092, out, '#b5b1ab', steel);
      if (i % 3 === 0 && l > 0) {
        ribbon(m, low[i], high[i], .2, out, '#a4987f', steel);
        const [x, y, z] = high[i];
        ribbon(m, [x, y, z], [x, y + .65, z], .59, out, '#fff0b5', { ...lamps, glow: 5.61 });
        const [p, , q] = mix(low[i], [center[0], 1.36, center[1]], .11);
        ribbon(m, [x, 1.414, z], [p, 1.414, q], 1.33, [0, 1, 0], '#bea475', { rough: .63, glow: .68 });
      }
    }
  }
  for (const l of links) if (l.from === path) footbridge(m, l);
  return (s, y) => scaled(wall, center, s, y);
}

// 낮에 보이는 유리와 밤에 켜는 세로 조명을 나눈다. 발광량은 기존 칸의 면적에 맞춘다.
// 가장자리의 은색 살과 유리 사이에 세로 조명을 두고, 꺼진 방은 한 장의 유리로 남긴다.
function windowLight(m, points, out, tint, light, look, sections) {
  const [a, b, c, d] = points, fraction = .42;
  // 600m에서 얇은 조명 띠가 걸러져도 뒤의 한 장짜리 유리는 남는다.
  solid(m, points, tint, clear, out);
  const r = .142 / Math.hypot(out[0], out[2]);
  const ahead = ([x, y, z]) => [x + out[0] * r, y, z + out[2] * r];
  const cross = t => [ahead(mix(a, b, t)), ahead(mix(d, c, t))];
  for (let i = 0; i < sections; i++) {
    const [u, v] = cross((i + .29) / sections), [p, q] = cross((i + .29 + fraction) / sections);
    solid(m, [u, p, q, v], light, { ...look, glow: look.glow / fraction }, out);
  }
}

// 세로로 긴 유리 칸. 낮에는 주변 빛을 반사하고 밤에는 방마다 다른 밝기의 경관 조명이 켜진다.
function panes(m, a, b, c, section, bars, pink = false) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length, x = a[i][0] - c[0], z = a[i][2] - c[1], out = [x, .08, z];
    const edge = (v, t) => mix(v[i], v[j], t);
    for (let k = 0; k < bars; k++) {
      const u = k / bars, v = (k + 1) / bars, pick = (i * 7 + k + section * 3) % 11;
      const lit = section < 6 && (pink ? pick !== 8 : pick % 3 === 0 || pick < 6);
      const base = pick === 9 ? '#92cbd1' : pink ? '#cceaea' : '#93ced9';
      const color = lit ? (pick % 2 ? '#300929' : '#2b0624') : base;
      const hall = !pink && (section === 0 || section === 2) && (i % 6 === 2 || pick === 7);
      const glow = lit ? 11 + (pick % 5) * 7.45 : pick === 4 ? -.33 : .063;
      const panel = [edge(a, u), edge(a, v), edge(b, v), edge(b, u)];
      if (lit && !hall) windowLight(m, panel, out, base, color, { rough: .16, metal: .29, glow }, 1);
      else solid(m, panel, hall ? '#77adbd' : base, { ...clear, glow: hall ? -.44 : glow }, out);
      if (m.fine) {
        const lift = (p, k) => [p[0] + (p[0] - c[0]) * k, p[1], p[2] + (p[2] - c[1]) * k];
        ribbon(m, lift(edge(a, u), .0034), lift(edge(b, u), .0034), .117, out, '#e7edf0', pearl);
        ribbon(m, lift(edge(a, v), .0072), lift(edge(b, v), .0072), .084, out, diode('#6a1758'), { ...rose, glow: 7.2 * gain });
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
  const bandColor = m.finish('metal-cassette', '#dae2e4', .18, .21);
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
      hoop(m, skin(s + .007, y - .2), skin(s + .007, y + .04), c, '#c7d5d7', pearl);
      if (i === 1) hoop(m, skin(s + .02, y - 1.2), skin(s + .02, y - .21), c, '#899381', { ...glass, glow: -.82 });
    }
  }
  const roof = [levels.at(-1), at(.74, 18.69), at(.59, 19.06), at(.42, 18.77), at(.33, 18.38)];
  roundedSkin(m, roof, '#e7edef', pearl);
  if (m.fine) {
    hoop(m, at(.811, 18.39), at(.73, 18.9), c, diode('#652256', 4.12), { ...rose, glow: 4.81 * 4.12 });
    hoop(m, at(.84, 18.02), at(.81, 18.53), c, diode('#59344f', 4.7), { ...rose, glow: 3.54 * 4.7 });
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
        solid(m, [point(i, 0), point(j, 0), point(j, .67), point(i, .67)], diode('#863764'), { ...steel, glow: 1.38 * gain }, out);
      }
    }
    for (let row = 1; row < ribs.length; row++) {
      const a = ribs[row - 1], b = ribs[row], hint = row > 5 ? [0, 1, 0] : out;
      // 두 대각선의 교차부에서는 한 부재를 위로 올린다. 조명은 가로보 위에 단다.
      const cap = (p, h) => row >= 6 ? [p[0], p[1] + h, p[2]] : p;
      ribbon(m, cap(a[i], .061), cap(b[j], .061), m.fine ? .18 : 1.21, hint, '#eef4f5', { ...pearl, glow: .114 });
      if (row >= 6 && m.fine) ribbon(m, cap(a[i], .127), cap(a[j], .127), .23, [0, 1, 0], diode('#6d1657', 8), { ...rose, glow: 4.61 * 8 });
      ribbon(m, a[j], b[i], m.fine ? .162 : 1.13, hint, '#e5ecee', pearl);
      if (frame || i % 3 === 0) {
        const q = !ends(i + 2) ? j : i;
        if (m.fine && frame) strut(m, a[q], b[q], .372, silver, { ...steel, glow: .183 });
        else ribbon(m, cap(a[q], .171), cap(b[q], .171), m.fine ? .23 : 1.16, hint, silver, steel);
      }
      if (m.fine) ribbon(m, cap(a[i], .094), cap(a[j], .094), .083, hint, '#798b96', steel);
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
        const panel = [p[i], p[j], q[j], q[i]];
        if (warm) solid(m, panel, '#a4c7cf', { ...clear, glow: k === 2 ? -1.21 : -.66 }, out);
        else windowLight(m, panel, out, toned ? '#aed3d7' : '#d0e7e7', color, { rough: .167, metal: .29, glow: toned ? 5.87 : 19.8 + (i + k) % 4 * 6.42 }, m.fine ? 3 : 1);
        if (!m.fine) {
          const lift = u => [u[0] + .27 * out[0] / 20, u[1], u[2] + .27 * out[2] / 20];
          ribbon(m, lift(p[i]), lift(q[i]), 1.44, out, diode('#2b032c'), { ...rose, glow: (k === 2 ? 32 : 20) * gain });
          ribbon(m, lift(p[i]), lift(p[j]), 1.13, out, '#7e939e', { ...steel, glow: .12 });
          continue;
        }
        for (const t of [0, .25, .5, .75]) {
          const lift = u => [u[0] + .19 * out[0] / 20, u[1], u[2] + .19 * out[2] / 20];
          const v = lift(mix(p[i], p[j], t)), w = lift(mix(q[i], q[j], t));
          ribbon(m, v, w, .16, out, '#e9f2f1', pearl);
          ribbon(m, lift(v), lift(w), .099, out, diode('#49013e'), { ...rose, glow: (k === 2 ? 10.3 : 6.3) * gain });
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
  // 솔빛의 중앙을 열어 두고, 한쪽은 베이지색 차양으로 감싼다.
  panes(m, at(.86, 1.37), at(.994, 6.4), c, 1, m.fine ? 3 : 2, true);
  panes(m, at(.994, 6.4), at(.908, 10.9), c, 2, m.fine ? 3 : 2, true);
  const skin = [[.882, 2.2], [1.02, 6.25], [.93, 10.78], [.73, 12.8], [.458, 13]].map(([s, y]) => at(s, y));
  // 솔빛의 지붕판은 금속 살 아래에 깐다. 살의 바깥 높이와 안쪽 구멍은 유지한다.
  const under = skin.slice(2).map(ring => ring.map(([x, y, z]) => [x, y - .123, z]));
  roundedSkin(m, under, '#ebdbc0', pearl);
  hoop(m, at(.458, 12.877), at(.458, 5.4), c, '#493f3e', steel);
  arc(m, at(.46, 12.69), at(.46, 13.09), 0, n, silver, steel);
  const start = Math.round(n * .707), end = Math.round(n * 1.027);
  const base = at(1.017, 1.37), head = at(1.017, 11.3);
  for (let i = start; i < end; i++) {
    const j = i % n, k = (i + 1) % n;
    windowLight(m, [base[j], base[k], head[k], head[j]], [base[j][0] - c[0], 0, base[j][2] - c[1]], '#c0dee2', '#581634', { ...glass, glow: 7.44 }, m.fine ? 3 : 1);
  }
  arc(m, at(1.018, 11.19), at(1.019, 11.53), start, end, '#dfdeda', steel);
  arc(m, at(.987, 1.4), at(1.062, 1.74), 0, n, '#4c5362', steel);
  if (m.fine) {
    hoop(m, at(.899, 2.01), at(.955, 4.22), c, '#e9d5b4', { ...pearl, glow: -.58 });
    hoop(m, at(.954, 10.67), at(.94, 11.19), c, diode('#8c0e4d', 9.5), { ...rose, glow: 4.2 * 9.5 });
  }
  if (!m.fine) {
    // 먼 거리의 솔빛. 갓을 두른 베이지색 살과 바깥쪽 유리 띠를 분리한다.
    arc(m, at(1.03, 5.62), at(1.04, 6.79), 0, n, '#f3e2c9', { ...pearl, glow: .14 });
    for (let i = 0; i < start; i++) {
      const [x, , z] = skin[1][i];
      for (let k = 1; k < skin.length; k++) {
        const a = skin[k - 1], b = skin[k];
        ribbon(m, a[i], b[i], 1.56, k === 4 ? [0, 1, 0] : [x - c[0], .4, z - c[1]], '#f9e5c8', pearl);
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
  arc(m, at(1.041, 5.3), at(1.052, 5.6), 2, start, '#eddbba', pearl);
  for (let i = 0; i < n; i += 2) {
    const p = skin[2][i], q = skin[0][i];
    if (i < start) {
      strut(m, [p[0], 10.47, p[2]], [p[0], 10.96, p[2]], .46, diode('#9e095b'), rose);
      strut(m, [q[0], 2.2, q[2]], [q[0], 2.61, q[2]], .41, diode('#aa1856'), rose);
    }
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (i % 2 === 0) strut(m, skin[2][i], crown[i], .165, '#efe3cd', pearl);
    if (i < start) {
      ribbon(m, skin[0][i], skin[0][j], .26, [0, 1, 0], diode('#9e1358', 12.2), { ...rose, glow: 3.19 * 12.2 });
      ribbon(m, skin[2][i], skin[2][j], .25, [0, 1, 0], diode('#930d56', 12), { ...rose, glow: 3.6 * 12 });
    }
  }
  for (let i = 2; i < start; i++) {
    const a = skin[2][i], out = [a[0] - c[0], 0, a[2] - c[1]];
    for (let j = 1; j < skin.length; j++) {
      const p = skin[j - 1], q = skin[j], hint = j === 4 ? [0, 1, 0] : out;
      for (let k = 0; k < 4; k++) {
        const fin = ring => {
          const [x, y, z] = mix(ring[i], ring[i + 1], k / 4);
          return [x, y + (j === 4 && k % 2 ? .029 : 0), z];
        };
        // 솔빛의 살이 어두워지면 8비트로 담은 녹색이 0으로 깎인다.
        // 다섯 줄마다 한 줄로 녹색을 모아 꺼졌을 때와 켜졌을 때의 평균을 맞춘다.
        const color = (2 * i + (k - 1) / 2) % 5 === 0 ? '#86294b' : '#71073a';
        ribbon(m, fin(p), fin(q), .501, hint, k % 2 ? diode(color, 10.4) : '#fff0d2', k % 2 ? { ...rose, glow: 8.46 * 10.4 } : { ...pearl, glow: .17 });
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

// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#고척스카이돔)
// 경인로는 북쪽(-z), 안양천은 동쪽이다. 수치지도 B0010000000SINDH3의 남쪽 끝을 원점으로 쓴다.
import { Mason, face } from '../mason.js';
import { letters } from '../letters.js';
import { band, curvedRing, foldedRoof, glassDoors, hoop, panel, ribbon, roundedSkin, scaled, solid, strut } from './parts-large.js';

const outline = [[-73.3, -129.9], [-75.9, -100.4], [-75.4, -76.7], [-72.1, -40.6], [-67.4, -24.2], [-63.4, -17], [-56, -10.9], [-45.2, -4.9], [-31.7, 0], [-21.1, 0], [-6.7, -3.1], [3.7, -6.3], [13, -10.4], [20.1, -17.2], [40.5, -40.3], [57.8, -63.9], [69.8, -87.5], [73.4, -101], [75.9, -117], [75.7, -127.6], [73.5, -146.3], [69.5, -162], [62.1, -183.4], [48.7, -197], [32.6, -204.9], [15.5, -209.6], [-4.8, -209.8], [-25, -204.3], [-40.5, -193.4], [-51.6, -182], [-61.5, -165.4], [-68.8, -147.9]];
const center = [-4, -111], metal = { rough: .36, metal: .56 };
// 경인로 쪽 열주에서 양옆으로 내려간 외피는 학교를 마주 보는 서쪽에서 크게 들린다.
const arch = (x, z) => {
  if (z <= -149) return 16.86 + 4.3 * (x / 74) ** 2;
  const northEnd = Math.max(0, Math.min(1, (-z - 120) / 29));
  const west = 5.9 + 20.9 * Math.sqrt(Math.max(0, 1 - ((z + 61.4) / 49.5) ** 4));
  const south = 5.8 + 9.3 * Math.max(0, 1 - ((x + 30) / 35) ** 2);
  const low = x < -61 ? west : z > -25 ? south : 5.9;
  return low + northEnd * (16.86 + 4.3 * (x / 74) ** 2 - low);
};

// 북쪽 벽면과 x축의 수직선이 만나는 점. 측량 윤곽을 따라 계단도 글자도 휜다.
function north(ring, x) {
  let z = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = ring[i], [c, d] = ring[(i + 1) % ring.length];
    if ((a > x) !== (c > x)) z = Math.min(z, b + (d - b) * (x - a) / (c - a));
  }
  return z;
}

// 외벽 글자의 둥근 모서리와 납작한 O. 한 획씩 나눌 때 멀리서 가운데만 남던 글자를 테두리까지 한 덩어리로 잇는다.
const loop = [[0, 2], [1, .5], [2.6, 0], [7.4, 0], [9, .5], [10, 2], [10, 8], [9, 9.5], [7.4, 10], [2.6, 10], [1, 9.5], [0, 8]];
const hole = [[2, 3.2], [3.1, 2.1], [6.9, 2.1], [8, 3.2], [8, 6.8], [6.9, 7.9], [3.1, 7.9], [2, 6.8]];
const ends = [[10, 6.85], [10, 8], [9, 9.5], [7.4, 10], [2.5, 10], [1, 9.5], [0, 8], [0, 2], [1, .5], [2.5, 0], [7.4, 0], [9, .5], [10, 2]];
const rims = {
  G: [[...ends, [10, 5.8], [5.1, 5.8], [5.1, 4.1], [8.1, 4.1], [8.1, 2.9], [7, 1.88], [3, 1.88], [1.9, 3.1], [1.9, 7], [3, 8.1], [7, 8.1], [8.1, 6.85]]],
  O: [loop, hole],
  C: [[...ends, [10, 3.16], [8.17, 3.16], [7, 1.9], [3, 1.9], [1.9, 3.1], [1.9, 7], [3, 8.1], [7, 8.1], [8.1, 6.85]]],
  H: [[[0, 0], [2, 0], [2, 4], [8, 4], [8, 0], [10, 0], [10, 10], [8, 10], [8, 6], [2, 6], [2, 10], [0, 10]]],
  E: [[[0, 0], [10, 0], [10, 2.1], [2.1, 2.1], [2.1, 4], [9.3, 4], [9.3, 6], [2.1, 6], [2.1, 7.9], [10, 7.9], [10, 10], [0, 10]]],
  K: [[[0, 0], [2.2, 0], [2.2, 4], [3.8, 4], [7.3, 0], [10.4, 0], [5.62, 5.14], [10.3, 10], [7.3, 10], [3.8, 6.12], [2.2, 6.12], [2.2, 10], [0, 10]]],
  S: [[[0, 3], [0, 1.65], [1, .3], [2.5, 0], [8.5, 0], [9.65, .7], [10, 2], [10, 4.2], [9, 5.6], [7.8, 6], [2.75, 6], [2.1, 6.6], [2.1, 7.3], [2.8, 8], [10, 8], [10, 10], [1.9, 10], [.3, 9], [0, 8], [0, 6], [.5, 4.7], [2, 4], [7.3, 4], [8, 3.3], [8, 2.8], [7.35, 2.12], [2.63, 2.12], [2, 3]]],
  Y: [[[0, 10], [2.68, 10], [5, 6.35], [7.34, 10], [10, 10], [6.17, 4.21], [6.17, 0], [3.83, 0], [3.83, 4.21]]],
  D: [[[0, 0], [7.4, 0], [9.25, .89], [10, 2.6], [10, 7.4], [9.25, 9.11], [7.4, 10], [0, 10]], [[2.18, 2.1], [6.83, 2.1], [7.85, 3.16], [7.85, 6.84], [6.83, 7.9], [2.18, 7.9]]],
  M: [[[0, 0], [1.97, 0], [1.97, 7], [4.22, 0], [5.78, 0], [8.03, 7], [8.03, 0], [10, 0], [10, 10], [6.76, 10], [5, 4.09], [3.24, 10], [0, 10]]],
};

function stadiumName(m, ring) {
  const f = face(0, 0, 0, -1), curved = Object.create(m);
  const ink = { rough: .31, metal: .53, glow: .39 };
  // 평면 글자를 붙이면 양 끝이 묻힌다. 테두리의 점마다 외피 위의 깊이를 구한다.
  curved.on = (_, u, y, w) => {
    const k = 1.016 + (y - 16.8) * .00155;
    const x = -u;
    const z = north(ring, center[0] + (x - center[0]) / k);
    return [x, y, center[1] + k * (z - center[1]) - w];
  };
  const light = m.finish('metal-cassette', '#eee9d3', .02, .04);
  const dark = m.finish('metal-cassette', '#272534', .05, .08);
  for (const [text, y, height, span, mid, gap] of [
    ['GOCHEOK', 24.43, 1.36, 13.16, -.68, .216],
    ['SKY DOME', 21.42, 2.28, 29.32, .98, .45],
  ]) {
    const width = (span - gap * (text.length - 1)) / (text.includes(' ') ? 7.55 : 7);
    let x = -mid - span / 2;
    for (const c of text) {
      if (c === ' ') { x += width * .55 + gap; continue; }
      const [rim, ...holes] = rims[c].map(path => path.map(([u, v]) => [x + width * u / 10 + .092 * height * v / 10, y + height * v / 10]));
      curved.plate(f, rim, holes, .88, light);
      curved.edge(f, rim, .88, .49, dark, true, false);
      for (const inner of holes) curved.edge(f, inner, .88, .49, dark);
      x += width + gap;
    }
    m.parts.texts?.push([m.place(curved.on(f, -mid - span / 2, y, .88)), m.place(curved.on(f, x - gap, y + height, .88))]);
  }
  letters(curved, f, '고척스카이돔', -5.91, 19.12, .69, 1.58, '#171b32', { gap: .23, thick: .144, finish: { rough: .66 } });
  letters(curved, f, '고척스카이돔', -5.91, 19.25, .84, 1.58, '#ece9d5', { gap: .23, thick: .101, finish: ink });
}

function approach(m, ring, stone, white) {
  // 2층 보행 광장 앞에 놓인 부채꼴 계단. 디딤면과 챌판을 따로 잇는다.
  const steps = m.fine ? 34 : 4, slices = m.fine ? 16 : 4;
  // 광장을 가로지르는 중간 참부터 아래쪽은 계단 폭과 디딤판 깊이가 늘어난다.
  const edge = (t, j, y) => {
    const x = 3.5 + 43.3 * t, z = -212.81 + 19.6 * t * t;
    return [x + (9.09 + t * 8.71) * j, y, z - (17.29 - .61 * t - 12.1 * t * t) * j];
  };
  // 통로 바닥보다 3cm 높은 마감판 위에서 계단을 시작한다.
  const level = 6.23;
  const at = j => m.fine ? (j + (j > 16 ? 6 : 0)) / (steps + 6) : j / steps;
  const stair = m.finish('concrete', '#989da1', .33, .28);
  for (let j = 0; j < steps; j++) for (let i = 0; i < slices; i++) {
    const a = i / slices, b = (i + 1) / slices, t = at(j), u = at(j + 1);
    const y = level * (1 - j / steps), low = level * (1 - (j + 1) / steps), p = edge(a, u, y), q = edge(b, u, y);
    m.poly([edge(a, t, y), edge(b, t, y), q, p], stair, [0, 1, 0]);
    m.poly([p, q, edge(b, u, low), edge(a, u, low)], stone, [0, 0, -1]);
  }
  const flank = (u, t, h, y) => {
    const shift = p => [p[0] + .39, p[1], p[2]];
    const a = edge(u, t, 0), b = edge(u, h, 0);
    const c = edge(u, h, y), d = edge(u, t, y);
    m.poly([a, b, c, d], white, [-1, 0, -.3]);
    m.poly([a, b, c, d].map(shift), white, [1, 0, .3]);
    m.poly([d, c, shift(c), shift(d)], stone, [0, 1, 0]);
    m.poly([b, c, shift(c), shift(b)], white, [0, 0, -1]);
  };
  flank(0, 0, 1, 7.21);
  for (const u of [.33, .66]) flank(u, 0, .49, 6.44);
  // 계단 위쪽을 출입문 앞 통로와 잇는다.
  for (let i = 0; i < slices; i++) {
    const a = edge(i / slices, 0, level), b = edge((i + 1) / slices, 0, level);
    const inner = ([x]) => [x, level, north(ring, x) + 6];
    m.poly([a, b, inner(b), inner(a)], white, [0, 1, 0]);
  }
  if (!m.fine) return;
  for (const x of [.25, .5, .75, 1]) {
    for (const t of [0, .55]) {
      const u = t ? 1 : .4, y = t ? 4.08 : 7.18;
      strut(m, edge(x, t, y), edge(x, u, y - 3.1), .085, '#4f5966');
      for (let i = 0; i < 5; i++) {
        const j = t + i * (u - t) / 4;
        strut(m, edge(x, j, y - 1 - i * .775), edge(x, j, y - i * .775), .049, '#6c7681');
      }
    }
  }
  for (const x of [0, .33, .66]) {
    const y = x ? 7.11 : 7.32;
    strut(m, edge(x, 0, y), edge(x, x ? .49 : 1, y), .138, '#333a42');
  }
}

function ticketDoors(m, f, d, first, stone, white) {
  const start = first ? 9.58 : 0, color = '#762b41';
  if (first) {
    m.slab(f, 0, start, 0, 4.61, -1.04, 0, white, 'flr');
    if (m.fine) {
      for (let k = 1; k < 14; k++) panel(m, f, k * .68, k * .68 + .036, .04, 6.96, .044, '#9a9ca0', metal);
      for (const y of [.38, 3.62, 5.19]) panel(m, f, .03, start, y, y + .044, .056, '#919497', metal);
      panel(m, f, .74, 2.23, .71, 1.29, .073, '#24303b', { rough: .37, metal: .15 });
      for (let i = 0; i < 5; i++) panel(m, f, .73, 2.24, .75 + i * .11, .78 + i * .11, .116, '#43464c', metal);
    }
  }
  m.slab(f, start, d, 4.56, 5.49, -2.88, -.45, white, 'fu');
  panel(m, f, start, d, 3.44, 4.58, -.52, color, { rough: .64, glow: .18 });
  m.slab(f, start, d, 3.02, 3.46, -2.82, -.55, stone, 'fu');
  const glass = '#1e3039';
  if (!m.fine) {
    panel(m, f, start, d, 0, 3.02, -1.85, glass, { ...metal, glow: -.26 });
    return;
  }
  const split = first ? 1 : 4;
  for (let i = 0; i < split; i++) {
    const x = start + (d - start) * i / split, w = (d - start) / split;
    // 구조 기둥과 맞닿은 문설주 끝은 기둥 안으로 넣는다.
    const inset = !first && (i === 0 || i === 2) ? .044 : 0;
    m.slab(f, x + inset, x + .26, 0, 3.46, -2.8, -.54, stone, 'flr');
    glassDoors(m, f, x + .26, x + w, .32, 2.72, -2.77, 2, { tone: glass, steel: '#839097', glow: -.13 });
  }
  for (const y of [0, .16]) m.slab(f, start, d, y, y + .16, -2.82, .23 - y * 2, stone, 'flrt');
  if (first) {
    const h = m.finish('metal-cassette', '#38353a', .09, .14);
    m.slab(f, start + .54, d + .02, 3.56, 4.45, -.56, -.36, h, 'flrtu');
    letters(m, f, 'SKY DOME', start + .88, 3.87, -.25, .32, '#dbdbd3', { gap: .11, thick: .15 });
    m.slab(f, start - .24, d - .2, 2.89, 3.12, -2.78, .57, h, 'flrtu');
    m.slab(f, start - .2, start - .024, 0, 3.04, .19, .45, h, 'flr');
  } else {
    for (let i = 0; i < 12; i++) panel(m, f, d * .49, d * .743, .46 + .21 * i, .489 + .21 * i, -1.92, '#a7b3ba', metal);
  }
}

// 계단 양옆의 통로와 북서쪽 저층 현관. 보행교로 넘어가기 전까지만 만든다.
function lowerEntry(m, stone, white) {
  const west = [[3.5, -212.81], [12.59, -230.1], [-1.2, -224.65], [-17.55, -216.43], [-34, -203.1], [-42.4, -192.54], [-36, -185], [-19, -202]];
  const east = [[46.8, -193.21], [60.37, -192.7], [70.64, -174.45], [84.72, -174.12], [87.11, -148.87], [72.9, -151], [63, -171], [49, -184]];
  for (const [path, start, end] of [[west, 1, 5], [east, 0, 5]]) {
    m.floor(path, 6.23, stone);
    for (let i = start; i < end; i++) {
      const [x, z] = path[path === west ? i : i + 1], [u, v] = path[path === west ? i + 1 : i];
      const d = Math.hypot(u - x, v - z), f = face(x, z, (z - v) / d, (u - x) / d);
      const high = path === west && i === 1;
      // 광장 바닥에 가려진 보의 윗면은 빼고 바깥 면과 밑면만 닫는다.
      m.slab(f, 0, d, 5.47, 6.23, -.54, 0, white, 'flru');
      m.slab(f, 0, d, 6.23, 7.1, -.16, 0, stone, 'ft');
      if (!high) {
        m.slab(f, 0, .71, 0, 5.47, -1.34, -.64, white, 'flr');
        if (m.fine && d > 11) m.slab(f, d / 2, d / 2 + .71, 0, 5.47, -1.33, -.63, white, 'flr');
      }
      if (path === west && i <= 2) ticketDoors(m, f, d, high, stone, white);
      if (path === west && i > 2 && i < 5) {
        m.leaf(f, [[0, 0, -2.8], [d, 0, -2.8], [d, 5.47, -2.8], [0, 5.47, -2.8]], '#253641', { rough: .23, metal: .36, glow: -.45 });
        m.slab(f, 0, d, 4.58, 5.49, -2.9, -.58, stone, 'fu');
        if (m.fine) {
          for (let p = .17; p < d; p += 1.36) m.slab(f, p, p + .096, .03, 4.6, -2.81, -2.63, white, 'flr');
          m.slab(f, 0, d, 3.39, 3.6, -2.8, -2.42, stone, 'fu');
        }
      }
      if (m.fine) {
        const rail = '#566674';
        for (let p = .05; p < d; p += 1.44) strut(m, m.on(f, p, 7.1, -.09), m.on(f, p, 7.45, -.09), .052, rail);
        strut(m, m.on(f, 0, 7.46, -.09), m.on(f, d, 7.46, -.09), .072, rail);
      }
    }
  }
}

// 열주보다 앞으로 나온 검은 유리 칸과 흰색 가는 살.
function tallBays(m, ring, white) {
  for (const [x, wide] of [[-19.1, 9.3], [20.2, 9.37], [51, 8.4]]) {
    const dz = north(ring, x + 2) - north(ring, x - 2);
    const len = Math.hypot(4, dz), z = north(ring, x), f = face(x, z, dz / len, -4 / len);
    const a = -wide / 2, b = wide / 2, h = arch(x, z) + .09;
    m.slab(f, a, b, h - 7.79, h, -5.8, .11, white, 'flru');
    m.leaf(f, [[a, h - 7.41, .18], [b, h - 7.41, .18], [b, h, .18], [a, h, .18]], '#17253a', { rough: .22, metal: .51, glow: -.03 });
    if (m.fine) for (let i = 0; i <= 9; i++) {
      const p = a + i * wide / 9;
      m.slab(f, p - .048, p + .048, h - 7.38, h, .185, .39, white, 'flr');
    }
  }
}

function concourse(m, ring) {
  const gray = m.finish('concrete', '#b7b8b5', .22, .29), white = m.finish('concrete', '#e2e4e4', .21, .21);
  const at = (k, y) => scaled(ring, center, k, y);
  const top = arch;
  const y = (x, z) => Math.min(6.2, top(x, z) - 1.25);
  const wall = (bias, height) => ring.map(([x, z]) => {
    const k = .89 + bias + .117 * Math.min(1, Math.max(0, (z + 144) / 32));
    return [center[0] + (x - center[0]) * k, height(x, z), center[1] + (z - center[1]) * k];
  });
  band(m, at(.982, 0), at(.982, y), center, gray);
  band(m, at(1.048, (x, z) => y(x, z) - .62), at(1.048, y), center, white);
  band(m, at(1.048, y), at(.886, y), center, gray, { up: 1 });
  hoop(m, wall(0, y), wall(0, top), center, '#283b47', { rough: .17, metal: .41, glow: -.23 }, { tones: ['#27333f', '#314758', '#1e2f3e'] });
  band(m, at(.977, (x, z) => top(x, z) - 1.72), at(.977, top), center, white);
  hoop(m, wall(0, top), at(1.016, arch), center, '#737e88', metal, { up: -1 });
  const bottom = at(.969, y), upper = at(.969, top);
  for (let i = 0; i < ring.length; i += m.fine ? 2 : 1) {
    if (upper[i][1] - bottom[i][1] < 2) continue;
    strut(m, bottom[i], upper[i], .66, '#e5e6e4', { rough: .78, metal: 0 });
  }
  if (m.fine) {
    const foot = wall(.005, y), head = wall(.005, top);
    for (let i = 0; i < ring.length; i++) {
      const j = (i + 1) % ring.length;
      for (let p = 0; p < 4; p++) {
        const mix = r => r[i].map((v, k) => v + (r[j][k] - v) * p / 4);
        ribbon(m, mix(foot), mix(head), .122, [foot[i][0] - center[0], 0, foot[i][2] - center[1]], '#a5afb4', metal);
      }
    }
    for (const t of [.34, .72]) {
      const row = (x, z) => y(x, z) * (1 - t) + top(x, z) * t;
      hoop(m, wall(.006, row), wall(.006, (x, z) => row(x, z) + .23), center, '#a2abb0', metal);
    }
    for (const x of [-36, -25, -11, 1, 13, 26, 37]) {
      const f = face(x, north(ring, x) + 8.9, 0, -1);
      m.slab(f, -3.78, 3.78, 6.24, 10.15, .04, .24, gray, 'f');
      for (let i = -3; i < 3; i++) {
        const u = i * 1.22;
        m.leaf(f, [[u, 6.25, .28], [u + 1.13, 6.25, .28], [u + 1.13, 9.9, .28], [u, 9.9, .28]], '#24333e', { rough: .19, metal: .3, glow: -.36 });
      }
    }
  }
  approach(m, ring, gray, white);
  lowerEntry(m, gray, white);
  tallBays(m, ring, white);
}

// 흰 막의 곁주름은 타원 중심에서 퍼지지 않고 짧은 축을 따라 나란히 뻗는다.
function membrane(m, course) {
  const color = '#f1f2ee', finish = { rough: .62, metal: .08 };
  if (!m.fine) {
    const white = [[.56, 62.45], [.523, 63.68], [.409, 65.28], [.25, 66.83], [.121, 67.4]];
    roundedSkin(m, white.map(([s, y]) => course(s, y)), color, finish, [-7.2, 67.59, -105.5]);
    return;
  }
  const stations = [0, .011, .045, .11];
  for (let i = 1; i < 68; i++) stations.push(i / 4);
  stations.push(16.89, 16.955, 16.989, 17);
  const rows = stations.map(t => {
    const v = 2 * t / 17 - 1, half = Math.sqrt(Math.max(0, 1 - v * v));
    const q = v * 64.7 * .56 / .565;
    const point = u => {
      const p = u * 52.4 * .56 / .565, r2 = u * u + v * v;
      const sag = .74 * (1 - Math.sin(Math.PI * (t % 1))) * Math.max(0, 1 - r2) ** .58;
      const y = 67.59 - (5.14 + .059 * (q + 28.2)) * r2 - sag;
      return [-7.2 + .9397 * p - .342 * q, y, -105.5 + .342 * p + .9397 * q];
    };
    if (!half) return [point(0)];
    return Array.from({ length: 19 }, (_, k) => point((k / 9 - 1) * half));
  });
  foldedRoof(m, rows, color, finish);
  const edge = [...rows.slice(0, -1).map(row => row[0]), ...rows.slice(1).reverse().map(row => row.at(-1))];
  const apron = edge.map(([x, y, z]) => [x + (x + 7.2) * .006, y - .48, z + (z + 105.5) * .006]);
  roundedSkin(m, [apron, edge], '#c6cccc', metal);
}

export function gocheokDome(lib, place = {}) {
  const m = new Mason(lib, place), n = m.fine ? 88 : 22, ring = curvedRing(outline, n);
  concourse(m, ring);
  // 외피가 북쪽에서 둥글게 부풀고 위로 갈수록 타원에 가까워진다.
  const course = (scale, y, lift = 0) => ring.map(([x, z]) => {
    // 항공사진에서 잰 막의 장축은 지상 윤곽의 깊이 방향에서 약 20도 기울었다.
    const u = x - center[0], v = z - center[1];
    const span = Math.hypot((u * .9397 + v * .342) / 52.4, (v * .9397 - u * .342) / 64.7);
    const mix = Math.max(0, Math.min(1, (.978 - scale) / .413));
    const k = scale * (1 - mix) + mix * scale / (.565 * span);
    const slope = (u * .342 - v * .9397) * k;
    const tilt = typeof y === 'function' ? 0 : Math.max(0, Math.min(1, (y - 35) / 24, (67.59 - y) / 5.14));
    const up = typeof y === 'function' ? y(x, z) : y + .059 * (slope - 28.2) * tilt;
    return [center[0] + u * k - mix * 3.2, up + lift, center[1] + v * k + mix * 5.5];
  });
  const profile = [[1.016, arch], [1.03, 25.8], [1.042, 34], [1.04, 37.6], [1.032, 40.73], [1.011, 43.65], [.969, 46.86], [.905, 50.9], [.823, 54.03], [.734, 56.11], [.647, 58.91], [.565, 60.7]];
  roundedSkin(m, profile.map(([s, y]) => course(s, y)), '#a9b9ce', { rough: .34, metal: .51 });
  // 2층 위의 넓은 띠. 가운데가 낮고 양 끝에서 올라간다.
  const stripe = (x, z) => Math.max(arch(x, z) + 3.88, 26.21 + (x / 73) ** 2 * 7.1 + (z + 210) * .011);
  const belt = [-3.87, 0, 3.87].map(d => ring.map(([x, z]) => {
    const y = stripe(x, z) + d, k = Math.min(1.046, 1.035 + .00147 * (y - 25.8));
    return [center[0] + (x - center[0]) * k, y, center[1] + (z - center[1]) * k];
  }));
  roundedSkin(m, belt, '#a4b0c8', { rough: .39, metal: .41 });
  for (const [s, y] of [[.969, 46.86], [.734, 56.11], [.565, 60.7]]) {
    hoop(m, course(s + .003, y, .11), course(s - .009, y, .67), center, '#596780', metal, { up: 1 });
    if (m.fine) hoop(m, course(s - .009, y, .67), course(s - .017, y, .7), center, '#e1e6e8', metal, { up: 1 });
  }
  const vents = [course(.565, 60.7), course(.56, 62.45)];
  roundedSkin(m, vents, '#4a5b69', { rough: .22, metal: .46 });
  if (m.fine) {
    for (let i = 0; i < n; i++) {
      const a = vents[0][i], b = vents[1][i];
      ribbon(m, a, b, .22, [a[0] - center[0], 0, a[2] - center[1]], '#c1c8cd', metal);
    }
  }
  membrane(m, course);
  if (m.fine) {
    const rows = profile.slice(2).map(([s, y]) => course(s + .0011, y, .04));
    for (let j = 1; j < rows.length; j++) for (let i = 0; i < n; i++) {
      const k = (i + 1) % n, a = rows[j - 1], b = rows[j], edge = p => p[i].map((v, q) => .983 * v + .017 * p[k][q]);
      solid(m, [a[i], edge(a), edge(b), b[i]], '#97a8b5', metal, [a[i][0] - center[0], 22, a[i][2] - center[1]]);
    }
    // 띠 위와 아래를 감싸는 세로 골과 타공판 사이 이음매.
    const low = course(1.017, arch), high = course(1.045, 37.39);
    const point = (corners, i, k, u) => corners[i].map((x, j) => x + (corners[k][j] - x) * u);
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      if (ring[i][1] > -153) continue;
      const out = [ring[i][0] - center[0], 0, ring[i][1] - center[1]];
      const bay = Math.max(2, Math.round(Math.hypot(ring[i][0] - ring[k][0], ring[i][1] - ring[k][1]) / .44));
      for (let j = 0; j < bay; j++) {
        const u = j / bay;
        const a = point(belt[0], i, k, u), b = point(belt[2], i, k, u);
        ribbon(m, point(low, i, k, u), a, .071, out, '#788794', metal);
        ribbon(m, b, point(high, i, k, u), .066, out, '#7c8a96', metal);
      }
      ribbon(m, belt[2][i], belt[2][k], .23, out, '#3a414c', metal);
      const line = point(belt[0], i, k, .5), end = point(belt[2], i, k, .5);
      // 타공판 이음매가 띠 표면보다 바깥에 놓인다.
      const raised = p => [p[0] + .052 * out[0] / 100, p[1], p[2] + .052 * out[2] / 100];
      ribbon(m, raised(line), raised(end), .068, out, '#687784', metal);
    }
    stadiumName(m, ring);
  }
  return m.build('Gocheok Sky Dome');
}

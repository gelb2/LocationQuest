// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#국립한글박물관)
// 휴관 전 서북 모서리. 윗층의 돌출부와 서로 벌어지는 두 기둥, 공중으로 올라가는 창.
import { Mason, face } from '../mason.js';
import { curtain, seams } from '../curtain.js';
import { letters } from '../letters.js';
import { drum, glassDoors, panel, perimeter, ribbon, roundedSkin, solid, storey, strut } from './parts-large.js';

const top = 18.94, low = 9.67, high = 13.28, floor = 4.69;
const corner = [-38.14, -50.8], westLength = Math.hypot(10.94, 50.1);
const west = face(...corner, -50.1 / westLength, 10.94 / westLength);
const north = face(...corner, 0, -1);
const cap = [corner, [30.74, -50.8], [30.22, 0], [-27.2, -.7]];
const cut = [[-20.42, -38.5], [12.72, -39.15], [12.63, -30.03], [-18.66, -30.4]];
const xz = ([x, z], y) => [x, y, z];
const at = (p, q, t) => p.map((x, i) => x + (q[i] - x) * t);
const sky = ['#94a8af', '#9eb3b3', '#86a0a5', '#92abb1'];
const finish = { metal: .44, rough: .36 };
const glass = { metal: .16, rough: .26, glow: -.26 };
const up = [0, 1, 0], down = [0, -1, 0], frame = '#46525b';
const edge = (a, b) => {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return face(...a, (a[1] - b[1]) / d, (b[0] - a[0]) / d);
};

// 창의 양끝 높이가 다르다. 상하 돌판과 옆면도 창의 경계를 따르고 유리는 안으로 물린다.
function strip(m, f, knots, stone, colors) {
  const plane = [f.nx, 0, f.nz];
  const layer = (a, b, c, d, w) => [[a[0], a[c], w], [b[0], b[c], w], [b[0], b[d], w], [a[0], a[d], w]];
  for (let i = 1; i < knots.length; i++) {
    const a = knots[i - 1], b = knots[i];
    const span = b[0] - a[0], lit = a[2] < a[3];
    if (!lit) m.sheet(f, layer(a, b, 1, 4, 0), stone);
    else {
      m.sheet(f, layer(a, b, 1, 2, 0), stone);
      m.sheet(f, layer(a, b, 3, 4, 0), stone);
      for (const j of [2, 3]) {
        m.sheet(f, [[a[0], a[j], 0], [b[0], b[j], 0], [b[0], b[j], -.46], [a[0], a[j], -.46]], stone, [0, j === 2 ? 1 : -1, 0]);
        const p = v => m.on(f, v[0], v[j], -.38);
        ribbon(m, p(a), p(b), .114, plane, frame, finish);
      }
      m.leaf(f, layer(a, b, 2, 3, -.48), colors[2], glass);
    }
    if (!m.fine) continue;
    const n = Math.ceil(span / 1.41);
    const draw = (p, y0, y1, w, width, color) => {
      if (y1 > y0 + .001) panel(m, f, p[0] - width / 2, p[0] + width / 2, y0, y1, w, color, finish);
    };
    for (let j = 0; j < n; j++) {
      const p = at(a, b, j / n), q = at(a, b, (j + 1) / n);
      const seam = (p, y, z) => draw(p, y, z, .027, .022, '#ada89e');
      if (lit) {
        m.leaf(f, layer(p, q, 2, 3, -.43), colors[j % colors.length], { ...glass, glow: j % 5 === 1 ? -.44 : -.23 });
        draw(p, p[2], p[3], -.34, .078, frame);
        for (let h = 10.94; h < 16.82; h += 1.26) {
          const y = Math.max(p[2], q[2]), t = Math.min(p[3], q[3]);
          if (h > y && h < t) panel(m, f, p[0], q[0], h - .046, h + .046, -.32, frame, finish);
        }
        seam(p, p[1], p[2]);
        seam(p, p[3], top);
      } else seam(p, p[1], top);
      for (let h = top - .88; h > Math.max(p[1], q[1]); h -= .88) {
        if (lit && h > Math.min(p[2], q[2]) && h < Math.max(p[3], q[3])) continue;
        panel(m, f, p[0], q[0], h - .013, h + .013, .032, '#b3aca1', finish);
      }
    }
  }
}

// 남쪽은 서쪽의 높은 유리에서 동쪽의 가는 띠까지 한 줄로 좁아진다.
const south = edge(cap[3], cap[2]);
const rim = [cap[0], cap[1], [26.92, -.04], cap[3]];
function southWall(m, stone, sill) {
  const h = 10.06, f = south;
  strip(m, f, [[0, low, h, 17.22, top], [54.12, low, h, 10.94, top]], stone, sky);
  m.sheet(f, [[54.12, low, 0], [57.42, low, 0], [57.28, h, 0], [54.12, h, 0]], stone);
  m.sheet(f, [[54.12, 10.94, 0], [56.99, 10.6, 0], [54.12, top, 0]], stone);
  m.leaf(f, [[54.12, h, -.44], [57.28, h, -.44], [56.99, 10.6, -.44], [54.12, 10.94, -.44]], sky[2], glass);
  m.poly([xz(cap[1], low), xz(cap[2], low), xz(rim[2], top), xz(rim[1], top)], stone, [1, 0, .02]);
  // 외벽에서 물러난 둘째 층. 오른쪽의 돌띠는 격자벽을 비스듬히 덮는다.
  const screen = face(-26.11, -1.47, -.01022, .999948);
  panel(m, screen, .1, 54.74, floor, low, .07, '#696e72', { rough: .56, metal: .36 });
  m.sheet(screen, [[36.2, 9.41, .41], [41.78, 5.06, .41], [54.81, 5.06, .41], [54.81, 9.41, .41]], stone);
  m.slab(screen, -.74, 55.41, low - .28, low, -.27, .53, sill, 'flrtu');
  m.slab(f, .09, 57.28, 3.81, floor + .075, -.91, .13, sill, 'flrt');
  panel(m, f, 11.64, 57.18, -.43, 3.81, .05, '#777c7b', { metal: .27, rough: .52 });
  if (!m.fine) return;
  for (let j = 0; j <= 133; j++) {
    const u = .13 + j * .41;
    panel(m, screen, u, u + .073, floor, 9.47, .16, '#989b9b', finish);
  }
  for (let y = 4.88; y < 9.39; y += .2) panel(m, screen, .16, 54.72, y, y + .034, .21, '#9ba4a5', finish);
  for (let j = 0; j < 29; j++) {
    const u = 11.65 + 1.56 * j;
    panel(m, f, u, u + .098, -.42, 3.81, .157, '#b4b4a9', finish);
  }
  // 박물관 격자에 비워 둔 기하학 무늬.
  const stroke = (a, b, y, z) => panel(m, screen, a, b, y, z, .32, '#dbdcd8', finish);
  stroke(5.36, 14.45, 6.43, 6.84);
  stroke(6.89, 7.3, 6.82, 7.42);
  stroke(9.05, 9.51, 5.37, 6.74);
  stroke(9.45, 13.92, 5.34, 5.75);
  for (const u of [10.31, 11.53, 13.43]) stroke(u, u + .41, 5.41, 7.65);
  stroke(12.16, 15.39, 6.47, 6.89);
  stroke(15.1, 15.54, 5.46, 6.91);
  const p = i => [7.21 + .61 * Math.sin(i * Math.PI / 8), 5.81 + .58 * Math.cos(i * Math.PI / 8)];
  for (let i = 0; i < 16; i++) ribbon(m, m.on(screen, ...p(i), .33), m.on(screen, ...p(i + 1), .33), .352, [0, 0, 1], '#dbdcd8', finish);
}

function garden(m, roof) {
  const grass = { rough: .89, metal: .03 };
  const bed = [[-33.15, -43.36], [20.16, -43.75], [12.72, -5.21], [-24.24, -5.35]];
  for (let j = 0; j < 4; j++) {
    const k = (j + 1) % 4;
    const points = [bed[j], bed[k], cut[k], cut[j]];
    solid(m, points.map(p => xz(p, top + .106)), j % 2 ? '#8c9f4e' : '#859345', grass, up);
    const a = xz(bed[j], top + .14), b = xz(bed[k], top + .14);
    ribbon(m, a, b, .42, up, '#bec2a7', grass);
    if (!m.fine) continue;
    const f = edge(bed[j], bed[k]), len = Math.hypot(a[0] - b[0], a[2] - b[2]);
    panel(m, f, .01, len, top + .16, top + .98, 0, '#a2b8ad', glass);
    panel(m, f, .01, len, top + .98, top + 1.09, .053, '#d8d9cf', finish);
    for (let u = .1; u < len; u += 2.1) m.slab(f, u - .048, u + .048, top + .12, top + 1.04, -.04, .04, roof, 'flrt');
  }
  const walk = [[-28.39, -40.21], [-25.07, -40.5], [-23.39, -39.23], [-23.88, -36.01], [-26.49, -32.88], [-26.55, -30.09],
    [-23.7, -26.56], [-22.41, -23.16], [-22.76, -18.41], [-23.75, -15.6], [-23.78, -9.11], [-20.57, -7.89], [10.31, -8.26]];
  for (let j = 1; j < walk.length; j++) ribbon(m, xz(walk[j - 1], 19.126), xz(walk[j], 19.126), 2.51, up, '#966952', grass);
  // 중정 남쪽은 포장 구간이다. 양 끝의 긴 화단과 가운데 포장 이음매를 구분한다.
  const court = [[-18.57, -30.15], [12.51, -29.92], [11.87, -10.61], [-17.34, -10.79]];
  solid(m, court.map(p => xz(p, 19.096)), '#dbd7c6', grass, up);
  for (const j of [0, 1, 2, 3]) ribbon(m, xz(court[j], 19.132), xz(court[(j + 1) % 4], 19.132), .39, up, '#85644f', grass);
  if (!m.fine) return;
  for (let i = 0; i <= 20; i++) {
    const s = i / 20;
    ribbon(m, xz(at(court[0], court[1], s), 19.116), xz(at(court[3], court[2], s), 19.116), .027, up, '#9f9583', grass);
  }
  for (let z = -28; z < -11; z += 1.54) ribbon(m, [-17.39, 19.116, z], [11.84, 19.116, z], .023, up, '#9f998e', grass);
  for (const z of [-28.29, -12.34]) {
    for (const [a, b] of [[-16.49, -10.15], [-7.83, 7.96]]) {
      m.box(a, b, 19.094, 19.49, z - .69, z + .69, roof, 'fblrt');
      solid(m, [[a, 19.54, z - .6], [b, 19.54, z - .6], [b, 19.54, z + .6], [a, 19.54, z + .6]], '#849149', grass, up);
      for (let u = a + 1.35; u < b; u += 3.36) {
        const r = 6, round = (y, rad) => Array.from({ length: r }, (_, j) => [u + rad * Math.sin(j * Math.PI / 3), y, z + rad * Math.cos(j * Math.PI / 3)]);
        strut(m, [u, 19.52, z], [u, 20.41, z], .054, '#785a41', grass);
        const color = u < 0 ? '#8f9b4b' : '#adb85e';
        roundedSkin(m, [round(20.08, .17), round(20.61, .56), round(21.01, .35)], color, grass, [u, 21.31, z]);
      }
    }
  }
  // 난간 안의 갈색 데크가 왼쪽 산책로와 이어진다.
  for (let x = -22; x < 10; x += .48) ribbon(m, [x, 19.15, -9.29], [x, 19.15, -7.01], .044, up, '#76503e', grass);
  const gardenEdge = edge(cut[0], cut[1]);
  curtain(m, gardenEdge, .29, 32.71, 12.11, 18.96, .21, { tones: sky, frame: '#a2a9a1', bay: 1.75, row: 1.54, finish: glass });
  for (const [x, z, h] of [[-13.52, -41.2, 20.48], [16.62, -41.16, 21.06]]) {
    m.box(x - 1.88, x + 1.88, 19.05, h, z - 1.16, z + 1.16, roof);
    panel(m, face(x, z, 0, 1), -1.64, 1.64, 19.21, h - .12, 1.23, '#526465', glass);
  }
}

function upper(m, stone, roof) {
  const h = high - (high - low) * 14.7 / 23.24;
  strip(m, west, [[0, high, 0, 0, top], [14.7, h, 0, 0, top]], stone, sky);
  strip(m, west, [[14.7, h, 11.54, 15.96, top], [23.24, low, 10.09, 14.49, top],
    [40.63, low, 10.09, 11.64, top], [westLength, low, 10.09, 17.33, top]], stone, sky);
  const northCut = -47.51;
  strip(m, north, [[-68.88, low, 0, 0, top], [northCut, low, 0, 0, top]], stone, sky);
  strip(m, north, [[northCut, low, low + .35, 16.57, top], [-17.32, low, low + .35, 16.57, top],
    [0, high, high + .36, 16.57, top]], stone, sky);
  for (const [f, u, y0, y1] of [[west, 14.7, h, 15.96], [north, northCut, low, 16.57]]) {
    m.slab(f, u - .08, u + .05, y0, y1, -.68, .013, stone, 'fr');
  }
  // 두 방향의 창이 만나는 모서리에는 투명한 판을 이어 붙인다.
  m.leaf(west, [[.04, high, -.49], [.04, 16.57, -.49], [.65, 16.57, -.49], [.65, high, -.49]], sky[1], glass);
  const a = m.on(north, -17.32, low, 0), b = m.on(west, 23.24, low, 0), c = xz(corner, high);
  m.poly([a, b, c], stone, down);
  // 뒤쪽과 동쪽, 중정. 네 조각으로 나누어 하늘을 비워 둔다.
  const ring = [[a[0], a[2]], cap[1], cap[2], cap[3], [b[0], b[2]]];
  southWall(m, stone, roof);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    m.floor([rim[i], rim[j], cut[j], cut[i]], top, roof);
    const f = edge(cut[i], cut[j]), d = Math.hypot(cut[i][0] - cut[j][0], cut[i][1] - cut[j][1]);
    m.slab(f, 0, d, floor, top, 0, 0, stone, 'f');
    if (m.fine) m.slab(f, 0, d, top - .03, top + .22, -.28, .03, roof, 'ft');
  }
  // 평평한 처마와 열린 모서리의 접선.
  for (const p of [[ring[0], ring[1], cut[1], cut[0]], [ring[1], ring[2], cut[2], cut[1]], [ring[2], ring[3], cut[3], cut[2]], [ring[3], ring[4], cut[0], cut[3]], [ring[4], ring[0], cut[0]]]) {
    m.poly(p.map(v => xz(v, low)), stone, down);
  }
  if (!m.fine) return;
  perimeter(rim, (f, d, i) => {
    m.slab(f, 0, d, top - .21, top + .13, -.22, .015, roof, 'ft');
    for (let k = 2.63; k < d - 2.43; k += 1.2) {
      const v = m.on(f, k, top + .041, -.38), w = m.on(f, k, top + .041, i === 0 ? -9.7 : -6.11);
      ribbon(m, v, w, .039, up, '#888d8d', finish);
    }
  });
  for (let j = 1; j < 10; j++) {
    const u = j / 10;
    for (const [s, t] of [[at(a, c, u), at(b, c, u)], [at(c, a, u), at(b, a, u)]]) {
      ribbon(m, s.map((x, i) => i === 1 ? x - .031 : x), t.map((x, i) => i === 1 ? x - .031 : x), .037, down, '#b4b2a8', finish);
    }
    if (j % 2) continue;
    for (let k = 1; k < 10 - j; k += 2) {
      const p = at(at(a, c, u), at(b, c, u), k / (10 - j));
      tubeLight(m, p);
    }
  }
}

function tubeLight(m, [x, y, z]) {
  const p = (i, r, h) => [x + r * Math.sin(i), y + h, z + r * Math.cos(i)];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, b = a + Math.PI / 4;
    solid(m, [p(a, .14, -.06), p(b, .14, -.06), p(b, .087, -.06), p(a, .087, -.06)], '#6d6558', finish, down);
    solid(m, [p(a, .087, -.06), p(b, .087, -.06), [x, y - .06, z]], '#fff0da', { glow: -.89 }, down);
  }
}

const left = [-35.36, -50.93], right = [-37.96, -44.8];
const upperLeft = [-25.54, -50.61], upperRight = [-34.54, -28.05], stepCount = 30;

function lobby(m, stone, sill) {
  const base = [[-20.53, -38.51], [-20.57, -48.34], [6.42, -49.91], [6.42, -50.76], [30.69, -50.76],
    [30.77, -34.73], [32.14, -34.61], [32.16, -23.56], [30.48, -23.73], [30.21, 0],
    [-27.2, -.7], [-32.17, -24.02], [-24.28, -24.16], [-24.19, -29.91], [11.38, -29.42],
    [11.41, -31.64], [12.89, -31.64], [12.79, -39.16]];
  storey(m, base, -1.92, floor, stone, sill);
  const lobby = [[-21.22, -49.83], [-22.2, -43.39], [-29.98, -38.3], [-31.02, -31.73],
    [-32.84, -28.08], [-26.11, -1.47], [28.68, -.91], [29.24, -49.73]];
  const plate = [upperLeft, upperRight, [-26.74, 1.05], [-25.29, .66], [-22.31, -29.45], [-21.41, -49.57]];
  storey(m, plate, floor - .73, floor, sill, sill);
  const tones = ['#6593a1', '#719bab', '#89afba', '#6794a4'];
  perimeter(lobby, (f, d, i) => {
    if (i < 4 || i === 7) {
      curtain(m, f, 0, d, floor, low + .09, 0, { tones, bay: 1.62, row: 1.39, frame, finish: glass });
      if (i === 1) {
        glassDoors(m, f, .15, d - .15, floor, 2.77, .2, 3, { tone: '#80a8b3', steel: '#ced5d9' });
        panel(m, f, .11, d - .11, floor + 1.97, floor + 2.049, .31, '#c4cdd2', finish);
        panel(m, f, .11, d - .11, floor + 2.732, floor + 2.81, .327, '#c4cdd2', finish);
        panel(m, f, -.03, d + .03, 7.69, 7.95, .25, '#9b9e9d', finish);
        m.slab(f, -.28, d + .28, 7.92, 8.14, -.08, .71, sill, 'flrtu');
      }
    } else {
      m.slab(f, 0, d, floor, low + .02, -.4, 0, stone, 'f');
      if (i === 4) {
        panel(m, f, 0, d, floor, low, .092, '#696f72', finish);
        if (m.fine) {
          for (let v = 4.78; v < low; v += .146) panel(m, f, 0, d, v, v + .058, .15, '#a8afb1', finish);
          for (let u = 0; u < d; u += .37) panel(m, f, u, u + .05, floor, low, .12, '#949998', finish);
        }
      }
    }
  });
  // 2층 로비 바닥과 중정 사이에 남는 삼각형. 주 출입문으로 갈 때 밟는 부분이다.
  m.floor([upperLeft, [-21.22, -49.83], [-22.2, -43.39], [-29.98, -38.3], [-31.02, -31.73], upperRight], floor + .015, sill);
  for (const [x, z] of [[-19.81, -49.3], [-30.86, -31.92]]) drum(m, x, z, .389, .389, floor - .17, low + .22, sill, m.fine ? 18 : 6);
  // 아래 전시실은 오른쪽 계단과 나란히 섰다.
  const end = [-26.74, 1.05], foot = [-36.32, -39.21];
  const along = edge(foot, end), n = Math.hypot(foot[0] - end[0], foot[1] - end[1]);
  curtain(m, along, 0, n, -1.32, 4.01, .08, { tones, bay: 1.44, row: 2.6, frame: '#acb9ba', finish: glass });
  m.slab(along, 0, n, -.14, .29, -.12, .16, sill, 'ft');
  for (let u = 2; u < n; u += 4.27) m.slab(along, u, u + .4, -.52, 4.03, -.16, .21, sill, 'flr');
  for (const x of [-11.14, -4.17, 2.81, 9.69, 16.61, 23.57]) drum(m, x, -50.13, .376, .376, floor - .14, low, sill, m.fine ? 12 : 5);
  for (const [foot, head] of [
    [[-30.91, 1.92, -49.38], [-30.36, 11.68, -46.81]],
    [[-33.75, 1.93, -36.95], [-32.8, 11.77, -42.14]],
  ]) {
    const bar = (a, b, r, color) => m.parts.bar(m.place(a), m.place(b), r, color, { sides: m.fine ? 22 : 7, metal: .21, rough: .44 });
    m.box(foot[0] - .82, foot[0] + .82, .04, 2.47, foot[2] - .82, foot[2] + .82, m.finish('stone-large', '#785a4d', .22, .19), 'fblrt');
    bar(foot, head, .486, '#eeeae3');
    bar(at(foot, head, .97), head, .586, '#969488');
    bar(foot, at(foot, head, .031), .56, '#817871');
  }
}

function steps(m, stone, trim) {
  const count = m.fine ? stepCount : 8;
  const bound = (t, u) => at(at(left, upperLeft, t), at(right, upperRight, t), u);
  for (let i = 0; i < count; i++) {
    const t = i / count, v = (i + 1) / count;
    const a = bound(t, 0), b = bound(t, 1), c = bound(v, 1), d = bound(v, 0), y = floor * v;
    m.poly([xz(a, i ? t * floor : -1.42), xz(b, i ? t * floor : -1.42), xz(b, y), xz(a, y)], stone, [-1, 0, -.64], { shade: .59 });
    m.poly([xz(a, y), xz(b, y), xz(c, y), xz(d, y)], stone, up, { shade: .78 });
    m.poly([xz(a, -1.37), xz(a, y), xz(d, y), xz(d, -1.37)], stone, [0, 0, -1]);
    m.poly([xz(b, -1.37), xz(b, y), xz(c, y), xz(c, -1.37)], stone, westward);
    if (m.fine) ribbon(m, xz(a, y + .016), xz(b, y + .016), .052, up, '#999289', finish);
  }
  const walk = [right, [-35.92, -37.17], [-35.2, -34.34], upperRight, [-26.74, 1.05]];
  const levels = [.1, 2.37, 2.37, floor, floor];
  for (let i = 1; i < walk.length; i++) {
    const a = walk[i - 1], b = walk[i], y = levels[i - 1], h = levels[i];
    const p = (v, t) => xz(at(a, b, v), y + (h - y) * v + t);
    m.poly([p(0, -.61), p(1, -.61), p(1, .22), p(0, .22)], trim, westward);
    solid(m, [p(0, .22), p(1, .22), p(1, 1.12), p(0, 1.12)], '#768f94', glass, westward);
    if (m.fine) {
      for (let j = 0; j < 6; j++) ribbon(m, p(j / 6, .23), p(j / 6, 1.12), .037, westward, '#c7d8d6', finish);
      strut(m, p(0, 1.15), p(1, 1.15), .052, '#e1e0da');
    }
  }
  if (!m.fine) return;
  for (const k of [.041, .502, .941]) {
    for (let j = 0; j < 10; j++) {
      const a = bound(j / 10, k), b = bound((j + 1) / 10, k);
      const y = j * floor / 10;
      strut(m, xz(a, y + .05), xz(a, y + 1.16), .039, '#a9a5a1');
      strut(m, xz(a, y + 1.16), xz(b, y + 1.16 + floor / 10), .049, '#d5d1c4');
    }
  }
}

const westward = [-1, 0, .24];

function escalator(m, sill) {
  // 계단 왼쪽에는 유리 지붕이 씌워진 오름길이 있다.
  const inner = face(-37.58, -56.24, -1, 0), end = 12.49, w = 3.28;
  const p = (t, u, h) => m.on(inner, u + t * 1.61, floor * t + h, -end * t);
  for (const side of [0, w]) {
    const n = [0, 0, side ? 1 : -1];
    solid(m, [p(0, side, 2.81), p(1, side, 2.81), p(1, side, 3), p(0, side, 3)], '#acbabf', finish, n);
    solid(m, [p(0, side, .15), p(1, side, .15), p(1, side, 1.09), p(0, side, 1.09)], '#819496', glass, n);
  }
  const normal = [-.4, 1, 0];
  solid(m, [p(0, 0, 2.87), p(1, 0, 2.87), p(1, w, 2.87), p(0, w, 2.87)], '#7ca4b6', glass, normal);
  solid(m, [p(0, 0, .04), p(1, 0, .04), p(1, w, .04), p(0, w, .04)], '#2b3335', finish, normal);
  m.slab(inner, -.19, w + .19, 2.74, 2.91, -.56, .42, sill, 'flrtu');
  for (const u of [.06, w - .06]) m.slab(inner, u - .093, u + .093, -.26, 2.77, -.12, .12, sill, 'flr');
  if (!m.fine) return;
  for (let j = 0; j < 11; j++) {
    const t = j / 10;
    ribbon(m, p(t, 0, 2.92), p(t, w, 2.92), .124, normal, '#c0d1d5', finish);
    if (j % 2 === 0) for (const u of [0, w]) strut(m, p(t, u, .01), p(t, u, 2.94), .074, '#cad6d9');
  }
  for (const u of [0, w / 2, w]) {
    strut(m, p(0, u, 2.93), p(1, u, 2.93), .067, '#64858e');
    strut(m, p(0, u, .56), p(1, u, .56), .134, '#878e8f');
    strut(m, p(0, u, 1.11), p(1, u, 1.11), .078, '#1b2123');
  }
  for (let j = 0; j < 36; j++) ribbon(m, p(j / 36, .03, .093), p(j / 36, w - .03, .093), .038, normal, '#455054', finish);
}

function nameplate(m, side = false) {
  const f = side ? face(...cap[3], south.nx, south.nz) : west;
  if (side) { f.ox += f.tx * 40.35; f.oz += f.tz * 40.35; }
  const n = m.fine ? 32 : 10, mark = [4.01, 15.92];
  const disk = (u, y, r, z, c, count) => {
    const point = i => [u + r * Math.sin(2 * Math.PI * i / n), y + r * Math.cos(2 * Math.PI * i / n), z];
    for (let i = 0; i < count; i++) m.leaf(f, [point(i), [u, y, z], point(i + 1)], c, finish);
  };
  disk(...mark, 1.13, .089, '#43515f', n);
  disk(...mark, 1.06, .14, '#fffff4', n);
  if (!m.fine) return;
  const y = 15.92, r = .87;
  const point = a => [4.01 + r * Math.sin(a), y + r * Math.cos(a), .24];
  const offset = i => (i / n - .18) * 2 * Math.PI;
  for (let i = 0; i < n; i++) {
    m.leaf(f, [point(offset(i)), [4.01, y, .24], point(offset(i + 1))], i < 14 ? '#aa3040' : '#154576', finish);
  }
  disk(3.67, y + .14, .48, .29, '#f6f5ed', n);
  disk(4.38, y - .11, .47, .3, '#154576', n);
  for (const [text, y, size] of [['문화체육관광부', 16.11, .5], ['국립한글박물관', 15.12, .737]]) {
    for (const c of [0, 1]) letters(m, f, text, 5.51 + c * .012, y + c * .056, .095 + c * .098, size, c ? (side ? '#fffffa' : '#554e4a') : '#38312e', { thick: .12, gap: .072, finish: { metal: .19, rough: .48, glow: c ? .16 : 0 } });
  }
}

export function hangeulMuseum(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#dcd7cc', .16, .24), roof = m.finish('concrete', '#a6a9a1', .22, .3);
  const sill = m.finish('concrete', '#eceae1', .13, .24);
  upper(m, stone, roof);
  lobby(m, stone, sill);
  steps(m, stone, sill);
  escalator(m, sill);
  nameplate(m);
  nameplate(m, true);
  garden(m, roof);
  return m.build('National Hangeul Museum');
}

// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#전쟁기념관)
// 11170000198960. 광장 남쪽에서 북쪽을 본다. 회랑 두 끝의 가운데가 원점이다.
import { Mason, face, front } from '../mason.js';
import { curtain, pierced, seams } from '../curtain.js';
import { drum, glassDoors, panel, ribbon, roundedSkin, solid, stairs } from './parts-large.js';

const metal = { rough: .35, metal: .54 }, glass = { rough: .19, metal: .35, glow: -.34 };
const tones = ['#537783', '#5b7980', '#486671'];
const ordered = (s, a, b) => s < 0 ? [-b, -a] : [a, b];

// 반대편 풍경이 보이는 회랑. 두 줄의 열주 사이에 통로를 비워 둔다.
function gallery(m, s, stone, sill, shadow) {
  const [a, b] = ordered(s, 62.8, 72.3), x = (a + b) / 2;
  m.box(a, b, 0, 2.82, -103.36, -3.54, sill);
  for (const [l, r] of [[a, x - 1.59], [x + 1.59, b]]) m.box(l, r, 0, 2.82, -3.54, 0, sill, 'flr');
  m.box(a, b, 2.53, 2.82, -3.54, .06, stone, 'ftu');
  m.box(a, b, 9.26, 11.08, -103.36, 0, stone, 'fblrtu');
  m.box(a + .39, b - .39, 11.08, 11.26, -102.97, -.4, sill);
  for (const k of [-1, 1]) {
    const edge = x + k * 4.06;
    for (let i = 0; i <= 28; i++) {
      const z = -i * 102.3 / 28, w = i ? .62 : 1;
      m.box(edge - w, edge + w, 2.82, 9.26, z - 1.32, z, stone, m.fine || i === 0 ? 'fblr' : 'lr');
      if (m.fine) {
        m.box(edge - w - .14, edge + w + .14, 2.82, 3.22, z - 1.46, z + .14, sill, 'fblrt');
        m.box(edge - w - .09, edge + w + .09, 8.87, 9.24, z - 1.41, z + .09, sill, 'fblru');
      }
    }
    if (!m.fine) continue;
    const f = face(edge, 0, k, 0);
    const [start, end] = k < 0 ? [-102.4, -1] : [1, 102.4];
    for (const y of [3.16, 3.43, 3.78]) panel(m, f, start, end, y, y + .055, .03, '#7b8583', metal);
    for (let i = 0; i < 28; i++) {
      const u = k * (2.47 + i * 102.3 / 28);
      panel(m, f, u - .038, u + .038, 2.82, 3.83, .05, '#555c61', metal);
      for (const dx of [-.34, .34]) m.slab(f, u + dx - .19, u + dx + .19, 9.98, 10.26, .65, .81, sill, 'flu');
    }
    m.box(edge - .18, edge + .18, 11.08, 11.66, -103.3, -.58, stone);
  }
  for (const z of [-3.9, -39.7, -100.8]) {
    if (m.fine) m.box(a - .14, b + .14, 9.26, 11.69, Math.max(-103.36, z - 4.21), Math.min(.15, z + 4.21), stone, 'fblrt');
    cap(m, x, z, m.fine ? 11.68 : 11.24, 3.76, 1.05, sill);
  }
  // 물가 출입구 안쪽의 둥근 홀과 그 앞 흰 원기둥 한 쌍.
  m.box(x - 2.57, x + 2.57, 2.82, 9.26, -6.32, -3.73, shadow, 'f');
  const pale = m.finish('stone-large', '#ecece9', .14, .16);
  for (const dx of [-2.12, 2.12]) {
    if (m.fine) drum(m, x + dx, -.63, .39, .39, 2.82, 9.26, pale, 16);
    else m.box(x + dx - .38, x + dx + .38, 2.82, 9.26, -1.14, -.25, pale, 'f');
  }
  if (m.fine) {
    for (const dx of [-2.12, 2.12]) {
      for (const y of [3.75, 4.5, 5.93, 7.3, 8.85]) drum(m, x + dx, -.63, .4, .4, y, y + .047, shadow, 16);
    }
    for (const [start, end] of [[-.92, -.58], [.58, .92]]) {
      drum(m, x, -5.24, 3.04, 3.04, 2.82, 6.6, sill, 6, { a0: start, a1: end });
    }
    drum(m, x, -5.24, 3.04, 3.04, 6.6, 9.26, sill, 18, { a0: -.92, a1: .92 });
    for (let y = 3.01; y < 4.02; y += .2) panel(m, front, x - 1.83, x + 1.83, y, y + .046, -.48, '#616774', metal);
    for (let j = -2; j <= 2; j++) panel(m, front, x + j * .84 - .04, x + j * .84 + .04, 2.82, 4.04, -.44, '#727578', metal);
    m.box(x - 1.42, x + 1.42, .06, .23, -3.53, 1.21, sill, 'flrt');
    m.box(x - 1.59, x + 1.59, .23, 2.51, -3.55, -3.51, shadow, 'f');
    for (let j = -5; j <= 5; j++) {
      const u = x + .84 * j;
      m.box(u - .41, u + .41, 9.91, 10.23, .15, j % 3 ? .31 : .205, sill, 'flru');
    }
    m.box(a - .20, b + .20, 11.57, 11.74, -8.15, .21, sill, 'flrt');
    seams(m, front, a, b, 9.3, 11.56, .183, [], { bay: .79, row: .71, color: '#938e84', line: .03 });
    for (let k = 0; k < 5; k++) {
      const y = .53 * k;
      for (const [l, r] of [[a, x - 1.62], [x + 1.62, b]]) {
        for (let n = 0; n < 4; n++) {
          const s = l + n * .99 - .46 * (k % 2);
          if (s >= r - .04) continue;
          m.box(Math.max(l, s), Math.min(s + .94, r), y + .02, y + .493, .013, .084 + .024 * ((n + k) % 3), sill, 'flrt');
        }
      }
    }
  }
  if (m.fine) {
    const floor = m.finish('metal-roof', '#656a60');
    m.box(a + .61, b - .61, 11.26, 11.33, -102.93, -.52, floor);
    const d = [[0, -8], [2.97, -20.6], [2.97, -25], [-2.85, -35.74], [-2.85, -39], [2.96, -44.6], [2.96, -75.65], [-2.81, -89.4], [2.96, -99.4]];
    for (let j = 1; j < d.length; j++) {
      const at = ([u, v]) => [x + s * u, 11.375, v];
      ribbon(m, at(d[j - 1]), at(d[j]), .66, [0, 1, 0], '#d6cebd', { rough: .76 });
    }
    m.box(a - .06, b + .06, 10.79, 11.02, -103.38, .12, sill, 'fblr');
    seams(m, front, a, b, .14, 2.82, .024, [[x - 1.6, x + 1.6, 0, 2.54]], { bay: 1.36, row: .65, color: '#918b80' });
  }
}

function wing(m, s, stone, sill, shadow) {
  const [a, b] = ordered(s, 14.2, 72.4);
  const inner = m.finish('stone-large', '#77716b', .27, .28);
  // 앞면 아래의 가늘고 깊은 열주와 그 위의 두꺼운 수평 띠.
  const [l, r] = ordered(s, 14.2, 62.85);
  if (s > 0) eastCourt(m, stone, sill);
  else m.box(a, b, 0, 24.2, -190.8, -110.36, stone, 'blrt');
  m.box(a, b, 0, 16.2, -110.36, -106.38, stone);
  m.box(l, r, 0, 3.75, -106.38, -103.35, sill);
  panel(m, front, l, r, 3.75, 10.97, -106.3, '#34373a', { rough: .6 });
  for (let i = 0; i < 17; i++) {
    const x = l + .95 + (r - l - 1.9) * i / 16;
    m.box(x - .95, x + .95, 3.75, 10.9, -106.34, -103.35, stone, 'f');
    m.box(x - .95, x + .95, 3.75, 10.9, -106.34, -103.35, inner, 'lr');
    if (m.fine) m.box(x - 1, x + 1, 10.74, 10.99, -106.34, -103.31, sill, 'flru');
  }
  m.box(l, r, 10.9, 13.24, -106.38, -103.35, stone, 'flrtu');
  m.box(l - .09, r + .09, 13.11, 13.49, -106.38, -103.05, sill, 'flrtu');
  m.box(...ordered(s, 14.2, 37.3), 13.49, 16.33, -106.38, -103.37, stone, 'flrt');
  // 가로로 긴 창 여덟 칸. 커다란 창 양쪽 세로 막대를 처마 쪽까지 올린다.
  const f = face(0, -106.41, 0, 1);
  const windows = Array.from({ length: 8 }, (_, i) => [...ordered(s, 24.56 + 5.86 * i, 29.78 + 5.86 * i), 18.18, 20.91]);
  pierced(m, f, a, b, 16.2, 24.2, 0, windows, stone, { depth: .46, tones, row: 3.4, bay: 1.28, frame: '#55585b' });
  for (const x of [a, b]) m.box(x - .01, x + .01, 16.2, 24.2, -110.36, -106.41, stone, 'lr');
  m.box(a, b, 24.1, 24.33, -110.36, -106.36, stone, 'flrt');
  m.box(a, b, 20.98, 21.31, -106.41, -105.88, sill, 'flrtu');
  m.box(...ordered(s, 14.16, 24.95), 16.2, 23.64, -106.41, -104.57, stone, 'flrt');
  if (!m.fine) return;
  for (let i = 0; i < 9; i++) {
    const x = s * (24.24 + 5.86 * i);
    drum(m, x, -105.91, .51, .51, 17.53, 21.27, stone, 10);
    m.box(x - .59, x + .59, 17.32, 17.68, -106.5, -105.19, sill, 'flrt');
    m.box(x - .62, x + .62, 21.14, 21.49, -106.5, -105.21, stone, 'flrtu');
    if (i < 8) panel(m, f, x + s * 2.93 - .065, x + s * 2.93 + .065, 18.19, 20.91, -.34, '#a49989', metal);
  }
  for (let i = 0; i < 5; i++) {
    const x = s * (19.72 + i * 3.98);
    m.box(x - .91, x + .91, 14.32, 17.52, -104.58, -104.42, sill, 'flru');
    m.box(x - .77, x + .77, 14.44, 17.4, -104.42, -104.4, stone, 'f');
  }
  for (const i of [0, 1, 2, 3]) {
    const [x, z] = ordered(s, 19 + 10.92 * i, 19 + 10.92 * (i + 1));
    m.box(x, z, 13.49, 13.61, -106.35, -103.64, m.finish('metal-roof', '#657968'));
  }
  for (const [u, v] of windows) {
    m.slab(f, u, v, 18.04, 18.28, -.04, .36, sill, 'flrtu');
    for (const x of [u + .18, v - .18]) m.slab(f, x - .13, x + .13, 17.71, 21.31, -1.2, .18, sill, 'flrt');
  }
  seams(m, f, a, b, 16.2, 24.2, .024, windows, { bay: 2.96, row: 1.42, color: '#9b9890', line: .031 });
}

function portal(m, stone, sill, shadow) {
  const f = face(0, -106.12, 0, 1);
  // 전시동 사이의 높은 안쪽 벽과 유리문.
  m.box(-14.2, 14.2, 0, 25.76, -190.8, -118, stone);
  m.box(-14.21, 14.21, 0, 3.74, -108, -101.9, sill);
  m.box(-11.14, 11.14, 0, 3.74, -118, -108, sill, 't');
  m.box(-11.14, 11.14, 20.62, 21.31, -118, -107, shadow, 'u');
  m.box(-11.14, 11.14, 19.75, 21.31, -108, -101.97, shadow, 'f');
  m.box(-11.14, 11.14, 3.74, 5.47, -118, -114.38, sill, 't');
  stairs(m, -9.47, 9.47, -114.38, 3.55, 1.73, sill, 10, 3.74);
  const inside = face(0, -117.71, 0, 1);
  curtain(m, inside, -11.1, 11.1, 5.47, 20.62, 0, { bay: 2.61, row: 3, tones, frame: '#495256', line: .14, finish: { ...glass, glow: -.15 } });
  glassDoors(m, inside, -6.78, 6.78, 5.49, 3.46, .32, 5, { steel: '#919c9f', glow: -.6 });
  m.slab(inside, -11.1, 11.1, 9.42, 10.27, .07, .62, shadow, 'ftu');
  for (const s of [-1, 1]) {
    drum(m, 9.21 * s, -106.94, .82, .82, 3.74, 16.94, shadow, m.fine ? 16 : 6);
    if (!m.fine) continue;
    drum(m, 9.21 * s, -106.94, .84, .84, 6.67, 10.54, sill, 16);
    drum(m, 8.54 * s, -113.91, .67, .67, 3.74, 16.93, shadow, 16);
    const arch = u => m.on(inside, 2.46 * s + 4.24 * u, 11.41 + 3.28 * Math.sqrt(1 - u * u), .44);
    for (let j = 0; j < 18; j++) {
      const a = arch(j / 9 - 1), b = arch((j + 1) / 9 - 1);
      ribbon(m, a, b, .17, [0, 0, 1], '#e3d3a3', metal);
    }
    for (const z of [-106.94, -113.91]) drum(m, (z === -106.94 ? 9.21 : 8.54) * s, z, .93, .93, 3.74, 4.83, sill, 14);
  }
  for (const s of [-1, 1]) {
    m.box(...ordered(s, 11.14, 14.28), 3.74, 24.45, -108, -101.94, stone);
    m.box(...ordered(s, 14.28, 18.81), 16.2, 26.53, -129, -103.35, stone, 'flrt');
    m.box(...ordered(s, 10.39, 18.75), 25.73, 29.52, -139, -105.84, stone);
    m.box(...ordered(s, 10.64, 13.17), 3.68, 4.8, -102.04, -91.62, sill);
  }
  m.box(-14.28, 14.28, 21.32, 24.45, -108, -101.94, stone, 'ftu');
  m.box(-11.2, 11.2, 23.82, 25.76, -118, -104.23, sill);
  m.box(-14.2, 14.2, 20.62, 23.82, -118, -108, stone, 'lr');
  for (const s of [-1, 1]) m.box(...ordered(s, 11.1, 14.2), 0, 20.62, -118, -108, stone, 'lrt');
  m.box(-11.05, 11.05, 3.09, 3.76, -102.05, -96.3, stone);
  stairs(m, -10.9, 10.9, -96.3, 5.02, 3.76, stone, 21);
  // 양 귀를 받치는 푸른 차양. 가운데에 아래로 휜 채광창을 단다.
  m.box(-10.93, 10.93, 17.94, 19.73, -107.5, -99.09, shadow, 'blrtu');
  const n = m.fine ? 24 : 8;
  const edge = t => [21.86 * t - 10.93, 14.71 + 3.23 * (2 * t - 1) ** 2, -99.09];
  const crown = t => [21.86 * t - 10.93, 17.94, -99.09];
  const blue = { ...glass, glow: -.47 };
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n;
    solid(m, [edge(a), edge(b), crown(b), crown(a)], '#e3faf5', blue, [0, 0, 1]);
    panel(m, front, edge(a)[0], edge(b)[0], 17.94, 19.73, -99.08, '#95d9cf', blue);
    if (m.fine) {
      const raised = p => [p[0], p[1], -99.01];
      ribbon(m, raised(edge(a)), raised(edge(b)), .16, [0, 0, 1], '#414948', metal);
      panel(m, front, edge(a)[0] - .04, edge(a)[0] + .04, edge(a)[1], 19.72, -98.98, '#738481', metal);
    }
  }
  for (const y of [17.94, 19.71]) m.box(-11.08, 11.08, y, y + .14, -99.45, -98.88, sill, 'flrtu');
  if (m.fine) {
    for (let x = -10; x < 11; x++) m.slab(f, x - .06, x + .06, 19.79, 21.31, -1.4, -.82, sill);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const y = 21.97 + i * .39;
        ribbon(m, [0, y, -101.83], [1.77 * s, y + .89, -101.83], .29, [0, 0, 1], '#d6ad56', { rough: .29, metal: .58 });
      }
    }
    seams(m, front, -14.2, 14.2, 21.32, 24.44, -101.9, [], { bay: 1.55, row: 1.05 });
  }
}

function cap(m, x, z, y, r, h, stone) {
  const n = m.fine ? 32 : 6;
  const edge = (k, t) => Array.from({ length: n }, (_, i) => {
    const a = i * Math.PI * 2 / n;
    return [x + r * k * Math.sin(a), y + h * t, z + r * k * Math.cos(a)];
  });
  drum(m, x, z, r, r, y, y + h * .28, stone, n);
  roundedSkin(m, m.fine ? [edge(1, .28), edge(.87, .66), edge(.52, .89)] : [edge(1, .28)], '#718782', { rough: .41, metal: .39 }, [x, y + h, z]);
  if (!m.fine) return;
  const a = edge(.91, .61), b = edge(.43, .93);
  for (let i = 0; i < n; i += 2) ribbon(m, a[i], b[i], .056, [0, 1, 0], '#566563', metal);
}

// 동쪽 전시동 위로 열린 낮은 마당. 서쪽은 연속된 작은 지붕창 다섯 개다.
function eastCourt(m, stone, sill) {
  m.box(14.2, 42.7, 0, 24.2, -190.8, -110.36, stone, 'blrt');
  m.box(42.7, 72.4, 0, 24.2, -190.8, -172.6, stone, 'fbrt');
  m.box(42.7, 72.4, 0, 24.2, -132.25, -110.36, stone, 'brt');
  m.box(42.7, 72.4, 0, 18.54, -172.6, -132.25, stone, 'rt');
  // 동쪽 지붕의 금속판 끝은 두겁 안에 들어간다.
  const inset = m.fine ? .17 : 0;
  m.box(54.6 + inset, 64 - inset, 18.54, 18.94, -159, -150, m.finish('metal-roof', '#3c4748'));
  if (!m.fine) return;
  for (const x of [54.6, 63.75]) m.box(x, x + .25, 18.61, 19.31, -159, -150, sill);
  for (const z of [-172.6, -133.9]) m.box(44.3, 72.2, 18.58, 18.79, z, z + 1.64, m.finish('metal-roof', '#555b58'));
  for (let i = 0; i < 8; i++) {
    const u = i * 5 + 132.4;
    m.slab(face(42.7, 0, 1, 0), u, u + .18, 18.54, 24.23, 0, .24, sill);
  }
}

function pyramidWindows(m, sill) {
  for (let i = 0; i < 5; i++) {
    const x = -53 + 6 * i;
    for (const z of [-164, -145]) {
      const y = 25.01;
      const low = [[x, y, z], [x + 5.76, y, z], [x + 5.76, y, z + 4.84], [x, y, z + 4.84]];
      m.box(x, x + 5.76, 24.79, y, z, z + 4.84, sill, 'fblr');
      const apex = [x + 2.88, 26.22, z + 2.42];
      for (let j = 0; j < 4; j++) {
        solid(m, [low[j], low[(j + 1) % 4], apex], '#97b0b9', glass, [0, 1, 0]);
        ribbon(m, low[j], apex, .13, [0, 1, 0], '#d5d2c9', metal);
      }
    }
  }
}

// 북편 통로가 닿는 원형 마당 둘레의 낮은 난간과 상부 회랑.
function northCourt(m, stone, sill) {
  const r = 14.7, n = m.fine ? 40 : 10, z = -208.77;
  m.box(-16.96, 16.32, 0, 15.2, -225.45, -190.21, stone, 'blrt');
  const vertex = (i, d, y) => [Math.sin(i * 2 * Math.PI / n) * d, y, z + d * Math.cos(i * 2 * Math.PI / n)];
  for (let i = 0; i < n; i++) {
    const a = vertex(i, r, 21.3), b = vertex(i + 1, r, 21.3), hint = [a[0], 0, a[2] - z];
    m.poly([a, b, vertex(i + 1, 9.68, 21.3), vertex(i, 9.68, 21.3)], sill, [0, 1, 0]);
    m.poly([a, b, vertex(i + 1, r, 15.2), vertex(i, r, 15.2)], stone, hint);
    m.poly([vertex(i, 9.68, 21.3), vertex(i + 1, 9.68, 21.3), vertex(i + 1, 9.68, 15.2), vertex(i, 9.68, 15.2)], stone, [-hint[0], 0, -hint[2]]);
  }
  if (m.fine) {
    drum(m, 0, z, 14.84, 14.84, 20.89, 21.47, sill, n);
    drum(m, 0, z, 10.4, 10.4, 21.31, 21.66, stone, n);
    for (let i = 0; i < n; i += 5) {
      const [x, , v] = vertex(i, 12.5, 21.3);
      cap(m, x, v, 21.3, 1.27, .53, sill);
    }
  }
  m.box(-5.22, 5.22, 15.2, 23.17, -204.6, -183.86, stone);
  cap(m, 0, -204.8, 23.16, 4.94, 1.19, sill);
}

function upperHall(m, stone, sill) {
  // 직사각형 전시동 사이에 낮은 지붕창이 있고 그 뒤에서 원형 홀이 올라온다.
  m.box(-17.8, 17.8, 24.2, 26.96, -179.5, -111, stone);
  m.box(-12.52, 12.52, 26.96, 31.9, -161.49, -132, stone);
  m.box(-8.48, 8.48, 26.96, 27.32, -124.12, -117.36, sill);
  m.box(-7.42, 7.42, 27.32, 27.56, -123.56, -117.92, m.finish('metal-roof', '#87a6ac'));
  for (const s of [-1, 1]) {
    m.box(...ordered(s, 11.1, 18.36), 25.71, 29.55, -187.45, -115.8, stone);
    m.box(...ordered(s, 10.64, 18.46), 29.55, 29.83, -187.45, -115.8, m.finish('metal-roof', '#74847b'));
  }
  const z = -145.88, r = 11.98, n = m.fine ? 52 : 18;
  drum(m, 0, z, r, r, 31.89, 38.19, stone, n);
  drum(m, 0, z, r, 11.04, 38.19, 38.92, sill, n);
  drum(m, 0, z, 11.04, 11.04, 38.92, 39.62, m.finish('metal-roof', '#3d4544'), n);
  const lip = m.finish('metal-roof', '#869994');
  drum(m, 0, z, 11.46, 1.22, 39.61, 42.94, lip, n);
  drum(m, 0, z, 1.22, .44, 42.94, 43.4, sill, m.fine ? 24 : 8);
  drum(m, 0, z, .18, .09, 43.4, 44.75, lip, 6);
  m.floor(Array.from({ length: 8 }, (_, i) => [.44 * Math.sin(i * Math.PI / 4), z + .44 * Math.cos(i * Math.PI / 4)]), 43.4, sill);
  // 광장 쪽 사진에 나타난 세로창은 모서리로 갈수록 원통 뒤로 숨는다.
  for (let i = -5; i <= 5; i++) {
    const t = i * .285, f = face(0, z, Math.sin(t), Math.cos(t));
    panel(m, f, -.54, .54, 33.27, 34.81, r + .03, '#242b30', glass);
    if (m.fine) {
      m.slab(f, -.71, .71, 33.08, 33.29, r - .17, r + .25, sill, 'flrt');
      panel(m, f, -.43, .43, 36.13, 36.76, r + .052, '#948c7d', metal);
    }
  }
  northCourt(m, stone, sill);
  m.box(-81.36, -72.32, 0, 16.22, -163.92, -142.66, stone);
  const arc = [[72.34, -121.1], [78.9, -136.2], [81.4, -150.8], [81.2, -157.8], [78.6, -172.3], [75.2, -180.6], [72.34, -183.5]];
  m.floor(arc, 18.61, sill);
  for (let i = 1; i < arc.length; i++) {
    const [x, z] = arc[i - 1], [r, b] = arc[i];
    const len = Math.hypot(r - x, b - z);
    const faceArc = face(x, z, (z - b) / len, (r - x) / len);
    // 유리와 같은 면에 불투명한 돌이 남으면 600m에서 밝은 점이 섞인다.
    const strip = (l, h, y, top) => m.slab(faceArc, l, h, y, top, 0, 0, stone, 'f');
    if (i > 3) {
      strip(0, len, 0, 18.61);
      continue;
    }
    const a = i === 1 ? 1.95 : 0, c = i === 3 ? len - 1.49 : len;
    strip(0, len, 0, 5.31);
    strip(0, len, 17.61, 18.61);
    if (a > 0) strip(0, a, 5.31, 17.61);
    if (c < len) strip(c, len, 5.31, 17.61);
    curtain(m, faceArc, a, c, 5.31, 17.61, 0, {
      bay: 1.36, row: 4.1, tones: ['#23323a', '#2f3c42', '#373f42'], frame: '#677378', line: .105, finish: { ...glass, glow: -.16 },
    });
    if (m.fine) {
      m.slab(faceArc, 0, len, 17.73, 18.67, 0, .32, sill, 'flrtu');
      for (const y of [9.4, 13.5]) panel(m, faceArc, a, c, y, y + .18, .18, '#878883', metal);
    }
  }
  for (const s of [-1, 1]) {
    const [l, r] = ordered(s, 23.8, 71.96);
    m.box(l, s < 0 ? r : 42.7, 24.2, 24.48, -190, -110.46, sill);
    if (s > 0) {
      m.box(42.7, r, 24.2, 24.48, -190, -172.6, sill);
      m.box(42.7, r, 24.2, 24.48, -132.25, -110.46, sill);
    }
    const [lo, hi] = ordered(s, 23.97, 54.43);
    const cover = m.finish('metal-roof', '#767a6c', .33, .24);
    if (s < 0) {
      m.box(lo, hi, 24.48, 24.8, -166.34, -141.42, cover);
      for (const x of [-51.68, -30.06]) for (const z of [-179, -141.38]) m.box(x - 2.82, x + 2.82, 24.48, 24.85, z, z + 12.06, cover);
      if (m.fine) {
        for (let u = 0; u < 5; u++) m.box(lo + 6.09 * u, lo + 6.09 * u + .34, 24.8, 25, -166.34, -141.42, sill);
        pyramidWindows(m, sill);
      }
    } else {
      m.box(24, 42.73, 24.48, 24.84, -176.5, -134.5, cover);
      m.box(42.52, 42.91, 24.46, 24.88, -172.6, -132.25, sill);
      if (m.fine) for (let z = -175; z < -136; z += 4.9) m.box(24, 42.73, 24.84, 25.05, z, z + 1.08, sill);
    }
    if (!m.fine) continue;
    for (const z of [-190.21, -110.46]) m.box(l, r, 24.4, 25.06, z - .19, z + .19, stone);
    for (const x of [l, r]) {
      if (x === r && s > 0) {
        for (const [a, b] of [[-190.21, -172.6], [-132.25, -110.46]]) m.box(x - .19, x + .19, 24.4, 25.06, a, b, stone);
      } else m.box(x - .19, x + .19, 24.4, 25.06, -190.21, -110.46, stone);
    }
  }
}

export function warMemorial(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#c8c3bb', .18, .2), sill = m.finish('stone-large', '#bdb5a8', .21, .28);
  const shadow = m.finish('metal-cassette', '#47494a', .18, .22);
  for (const s of [-1, 1]) {
    gallery(m, s, stone, sill, shadow);
    wing(m, s, stone, sill, shadow);
  }
  portal(m, stone, sill, shadow);
  upperHall(m, stone, sill);
  return m.build('War Memorial of Korea');
}

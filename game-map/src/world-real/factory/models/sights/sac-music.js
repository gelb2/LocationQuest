// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#예술의전당-음악당)
// 11650000020700. 덧씌운 큰 부채의 중심과 아래 원호의 중심은 뒤쪽에 있다.
import { Mason, face, front } from '../mason.js';
import { crate, curtain, parapet } from '../curtain.js';
import { drum, glassDoors, panel, ribbon, solid, tube } from './parts-large.js';

const metal = { rough: .43, metal: .48 }, trim = { rough: .37, metal: .63 };
const roofline = (r, a, y) => [r * Math.sin(a), y, r * Math.cos(a) - 99.1];

// 뒤쪽의 좁은 끝에서 전면으로 펼쳐지는 지붕. 원호를 따라 긴 판 여덟 장을 잇는다.
function fan(m, stone, dark) {
  const n = m.fine ? 40 : 8;
  const aim = t => (2 * t - 1) * .433;
  const inner = (t, y) => roofline(25.1, aim(t), y);
  const outer = (t, y) => roofline(79.27, aim(t), y);
  for (let i = 0; i < n; i++) {
    const a = i / n, b = (i + 1) / n, out = [Math.sin(aim(a)), 0, Math.cos(aim(a))];
    const p = inner(a, 25.26), q = inner(b, 25.26), u = outer(a, 31.99), v = outer(b, 31.99);
    solid(m, [p, q, v, u], i % 2 ? '#515664' : '#535864', metal, [0, 1, -.12]);
    m.poly([outer(a, 11.38), outer(b, 11.38), v, u], stone, out);
    m.poly([inner(a, 11.38), inner(b, 11.38), q, p], dark, out.map(x => -x));
    const arc = (r, h0, h1, color) => solid(m, [roofline(r, aim(a), h0), roofline(r, aim(b), h0), roofline(r, aim(b), h1), roofline(r, aim(a), h1)], color, trim, out);
    arc(79.37, 31.94, 32.18, '#706b67');
    // 벽은 한 가지 돌이고, 야간 상향등은 가장자리로 갈수록 세진다.
    const tint = Math.abs(aim(a + .5 / n)) / .433;
    const lit = tint > .73 ? '#cbc0b1' : tint > .46 ? '#d2c8ba' : '#d8cfc2';
    solid(m, [roofline(79.37, aim(a), 17.49), roofline(79.37, aim(b), 17.49), roofline(79.37, aim(b), 31.94), roofline(79.37, aim(a), 31.94)], lit, { rough: .81, metal: .01, glow: .037 + .186 * tint }, out);
    if (!m.fine) continue;
    for (let j = 0; j < 10; j++) {
      const h = 18.38 + 1.32 * j;
      arc(79.51, h, h + .037, '#aa9b95');
    }
    ribbon(m, [p[0], p[1] + .06, p[2]], [u[0], u[1] + .06, u[2]], .088, [0, 1, .07], '#383e44', metal);
    for (const y of [18.29, 32.06]) ribbon(m, roofline(79.49, aim(a), y), roofline(79.49, aim(b), y), .17, out, '#e1d5b9', trim);
  }
  for (let i = 0; i <= 8; i++) {
    const a = i / 8, p = inner(a, 25.4), q = outer(a, 32.13);
    ribbon(m, p, q, .39, [0, 1, 0], '#2f3339', metal);
    if (i !== 0 && i !== 8) continue;
    const k = i === 0 ? -1 : 1;
    m.poly([inner(a, 11.38), outer(a, 11.38), outer(a, 31.99), inner(a, 25.26)], stone, [k, 0, -.43]);
  }
  // 뒤쪽 곡면의 덮개와 둥근 모서리.
  const cap = [];
  for (let i = 0; i <= n; i++) cap.push(inner(i / n, 25.62));
  cap.push([0, 25.62, -81.7]);
  m.floor(cap.map(([x, , z]) => [x, z]), 25.62, dark);
  for (let i = 0; i < cap.length; i++) {
    const a = cap[i], b = cap[(i + 1) % cap.length], down = p => [p[0], p[2] < -79 ? 0 : 11.29, p[2]];
    m.poly([down(a), down(b), b, a], stone, [(a[0] + b[0]) * .5, 0, a[2] + b[2] + 154]);
  }
}

// 처마는 직선인 양쪽의 끝을 돌아 정면을 따라 원호로 굽는다.
function eaves(m, stone) {
  const n = m.fine ? 48 : 14;
  const rim = (d, y) => {
    const theta = Math.asin((59 - d) / (99.1 - d));
    return [[-59 + d, y, -77.35 + d], ...Array.from({ length: n + 1 }, (_, i) => roofline(99.1 - d, theta * (2 * i / n - 1), y)), [59 - d, y, -77.35 + d]];
  };
  const ledge = [[.42, 10.07], [0, 10.36], [.54, 10.88], [3.64, 12.91], [8.77, 14.32], [10.45, 14.44], [10.45, 11.56]];
  const strips = (m.fine ? ledge : [ledge[0], ledge[1], ledge[3], ledge[5], ledge[6]]).map(v => rim(...v));
  m.floor(strips.at(-1).map(([x, , z]) => [x, z]), 11.56, stone);
  for (let i = 0; i < n + 3; i++) {
    const j = (i + 1) % (n + 3), a = strips[0][i], b = strips[0][j];
    const dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz);
    const out = [-dz / d, 0, dx / d];
    for (let k = 1; k < strips.length; k++) {
      const p = strips[k - 1], q = strips[k], top = k === strips.length - 1;
      const normal = top ? out.map(x => -x) : [out[0], k > 1 ? 1.69 : .1, out[2]];
      solid(m, [p[i], p[j], q[j], q[i]], top ? '#445957' : k === 1 ? '#304d4b' : '#82a59c', metal, normal);
      if (m.fine && !top && k > 1 && i > 0 && i < n + 1) {
        const height = p => [p[0], p[1] + .038, p[2]];
        ribbon(m, height(p[i]), height(q[i]), .082, normal, '#527565', trim);
      }
    }
  }
  if (m.fine) for (const s of [-1, 1]) {
    const x = s * 36.28;
    crate(m, x - 11.4, x + 11.4, 11.57, 11.74, -65.84, -56, '#7b8991');
    parapet(m, x - 11.46, x + 11.46, -65.89, -55.96, 11.73, 12.55, .34, '#525957');
    for (let i = -2; i <= 2; i++) crate(m, x + i * 4.56 - .16, x + i * 4.56 + .16, 11.77, 12.27, -65.62, -56.13, '#b4b9b5');
  }
}

const blues = ['#46697d', '#3e6376', '#405a69', '#375464'];
const clear = { rough: .17, metal: .32, glow: -.54 };
const soffit = { rough: .7, metal: .05, glow: 2.67 };

function pier(m, x, z, stone, base) {
  const n = m.fine ? 14 : 5;
  drum(m, x, z, .78, .76, base, 8.43, stone, n);
  drum(m, x, z, .77, 2.12, 8.42, 9.88, stone, n);
  if (!m.fine) return;
  drum(m, x, z, 2.12, 2.14, 9.87, 10.08, stone, n);
  drum(m, x, z, .88, .88, base, base + .38, stone, n);
  for (let j = 1; base + j * .96 < 8.38; j++) {
    const y = base + j * .96;
    drum(m, x, z, .783, .783, y, y + .024, m.finish('stone-large', '#a59681'), n);
  }
}

// 부채 앞에 낮은 원호 벽이 한 번 더 굽는다. 가운데는 유리 다섯 칸 위에 작은 세로창이 있다.
function lantern(m, stone) {
  const n = m.fine ? 40 : 12;
  const at = (a, y, r = 83.33) => roofline(r, a, y);
  for (let i = 0; i < n; i++) {
    const a = (2 * i / n - 1) * .434, b = a + .868 / n;
    const out = [Math.sin(a), 0, Math.cos(a)];
    const low = 12.22, top = 17.47;
    solid(m, [at(a, low), at(b, low), at(b, top), at(a, top)], '#cfc6b8', { rough: .7, glow: .62 }, out);
    m.poly([at(a, top), at(b, top), at(b, top, 79.19), at(a, top, 79.19)], stone, [0, 1, 0]);
    solid(m, [at(a, top - .31, 83.42), at(b, top - .31, 83.42), at(b, top, 83.42), at(a, top, 83.42)], '#80a395', metal, out);
    if (m.fine) {
      for (const y of [14.66, 15.49, 16.32]) ribbon(m, at(a, y, 83.39), at(b, y, 83.39), .046, out, '#a39180', metal);
      ribbon(m, at(a, 12.3, 83.36), at(a, top, 83.36), .041, out, '#a08d7d', metal);
    }
  }
  for (const s of [-1, 1]) {
    const a = .434 * s;
    m.poly([at(a, 12.22), at(a, 17.47), at(a, 17.47, 79.19), at(a, 12.22, 79.19)], stone, [s, 0, -.43]);
    const edge = face(0, -99.1, Math.sin(s * .284), Math.cos(.284));
    m.slab(edge, -1.63, 1.63, 14.19, 17.55, 82.95, 83.81, stone, 'flrt');
    curtain(m, edge, -1.46, 1.46, 14.3, 16.77, 83.85, { bay: .98, row: 1.3, line: .09, tones: blues, frame: '#34404b', finish: { ...clear, glow: -.49 } });
  }
  m.box(-8.59, 8.59, 14.12, 21.96, -21.53, -14.51, stone, 'flrt');
  curtain(m, front, -7.08, 7.08, 14.21, 20.43, -14.42, { bay: 2.83, row: 8, tones: ['#58778d', '#334b60', '#446577'], line: .15, frame: '#303037', finish: { ...clear, glow: -.97 } });
  m.box(-1.44, 1.44, 21.56, 29.19, -20.11, -17.48, stone, 'flrt');
  curtain(m, front, -1.36, 1.36, 22.38, 29.25, -17.4, { bay: 3.1, row: 2.21, line: .14, tones: ['#555655', '#414a4f'], frame: '#262f39', finish: { ...clear, glow: -.73 } });
  // 돌출창 위 두 개의 작은 둥근 지붕.
  for (const [w, y, z, length, rise, tone] of [[8.62, 21.88, -17.6, 7.08, 1.13, '#648679'], [1.47, 29.08, -18.75, 2.74, .42, '#3b4144']]) {
    const p = (i, x) => [x, y + rise * Math.sin(Math.PI * i / 6), z + length * .5 * Math.cos(Math.PI * i / 6)];
    for (let j = 0; j < 6; j++) {
      solid(m, [p(j, -w), p(j, w), p(j + 1, w), p(j + 1, -w)], tone, metal, [0, 1, Math.cos((j + .5) * Math.PI / 6)]);
      for (const x of [-w, w]) solid(m, [p(j, x), p(j + 1, x), [x, y, z]], tone, metal, [x, 0, 0]);
    }
  }
}

// 양쪽 벽을 따라 다섯 개씩 보이는 밝은 원형 부조.
function lowWings(m, stone) {
  const n = m.fine ? 24 : 6;
  for (const s of [-1, 1]) {
    const a0 = s * .287, a1 = s * .626;
    const p = (t, y, r) => roofline(r, a0 + (a1 - a0) * t, y);
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n;
      m.poly([p(a, -2, 96.56), p(b, -2, 96.56), p(b, 7.04, 96.56), p(a, 7.04, 96.56)], stone, [s * .49, 0, 1]);
      m.poly([p(a, 7.04, 96.56), p(b, 7.04, 96.56), p(b, 7.04, 94.08), p(a, 7.04, 94.08)], stone, [0, 1, 0]);
      if (m.fine) {
        for (let j = 0; j < 6; j++) {
          const y = 1.87 + j * .93;
          ribbon(m, p(a, y, 96.61), p(b, y, 96.61), .037, [s * .4, 0, 1], '#ae998b', metal);
        }
        ribbon(m, p(a, .09, 96.64), p(a, 7.01, 96.64), .04, [s * .4, 0, 1], '#b29785', metal);
      }
    }
    for (const t of [0, 1]) m.poly([p(t, 7.04, 96.56), p(t, 7.04, 91.12), p(t, -2, 91.12), p(t, -2, 96.56)], stone, [(t ? s : -s), 0, -.32]);
    if (!m.fine) continue;
    for (let j = 0; j < 5; j++) {
      const a = s * (.309 + .0278 * j), f = face(0, -99.1, Math.sin(a), Math.cos(a));
      const arc = (i, r, d) => m.on(f, r * Math.sin(i * Math.PI / 8), 4.21 + r * Math.cos(i * Math.PI / 8), d);
      for (let i = 0; i < 16; i++) {
        const hint = [f.nx, .1, f.nz];
        solid(m, [arc(i, .74, 96.59), arc(i + 1, .74, 96.59), arc(i + 1, .62, 96.86), arc(i, .62, 96.86)], '#cdc7b6', metal, hint);
        solid(m, [arc(i, .62, 96.86), arc(i + 1, .62, 96.86), m.on(f, 0, 4.21, 96.96)], '#eeeadd', { rough: .77 }, hint);
      }
    }
  }
}

// 넓은 유리 앞에 낮은 출입구가 따로 있다. 가는 금속 봉이 유리 차양을 당긴다.
function foyer(m, stone) {
  const step = .1185;
  for (let i = -5; i <= 5; i++) {
    const a = i * step, [x, , z] = roofline(93.41, a, 0);
    pier(m, x, z, stone, 1.27);
    const amber = { rough: .68, glow: 1.18 };
    if (m.fine) {
      const arc = { a0: a - 1.48, a1: a + 1.48 };
      tube(m, x, z, .85, .82, 1.55, 8.43, '#cfc4b0', amber, 9, arc);
      tube(m, x, z, .83, 2.21, 8.42, 9.92, '#cabfab', amber, 9, arc);
    }
    if (i === 5) continue;
    const f = face(0, -99.1, Math.sin(a + step / 2), Math.cos(a + step / 2));
    const half = r => r * Math.sin(step / 2), w = r => r * Math.cos(step / 2);
    const wall = half(90.71), lobby = half(96.12), gate = i === -2 || i === 1;
    m.slab(f, -lobby, lobby, -4.5, 1.47, w(89.54), w(96.12), stone, 'ft');
    m.slab(f, -wall, wall, 8.42, 11.54, w(88.4), w(90.71), stone, 'fu');
    curtain(m, f, -wall, wall, 1.47, 8.43, w(90.71), { tones: blues, bay: 1.54, row: 2.5, frame: '#454845', line: .1, finish: { ...clear, glow: -.58 } });
    panel(m, f, -wall, wall, 8.47, 10.01, w(90.71) + .08, '#b8a686', { rough: .72, glow: 1.37 });
    if (gate) {
      glassDoors(m, f, -lobby, lobby, 1.47, 2.78, w(96.12), 3, { tone: '#344849', steel: '#93b1ad', glow: -.65 });
      panel(m, f, -lobby, lobby, 4.25, 4.69, w(96.12), '#d7b877', { ...clear, glow: .87 });
    } else {
      panel(m, f, -lobby, lobby, 1.47, 4.69, w(96.12), i % 2 ? '#acccca' : '#a4bbb6', { ...clear, glow: -.61 });
      if (m.fine) panel(m, f, -lobby, lobby, 1.89, 2.52, w(96.12) + .041, '#40534e', { ...clear, glow: -.25 });
    }
    const canopy = [roofline(90.71, a, 4.69), roofline(96.51, a, 4.69), roofline(96.51, a + step, 4.69), roofline(90.71, a + step, 4.69)];
    solid(m, canopy, '#567875', metal, [0, 1, 0]);
    solid(m, canopy.map(([x, y, z]) => [x, y - .057, z]), '#a99570', { rough: .63, glow: 1.47 }, [0, -1, 0]);
    panel(m, f, -lobby, lobby, 4.56, 4.84, w(96.54), '#779991', { ...trim, glow: .25 });
    const p = roofline(90.11, a, 10.08), q = roofline(98.74, a, 10.08);
    solid(m, [p, q, roofline(98.74, a + step, 10.08), roofline(90.11, a + step, 10.08)], '#b29d78', soffit, [0, -1, 0]);
    if (!m.fine) continue;
    panel(m, f, -wall, wall, 6.59, 7.71, w(90.71) + .12, '#a67539', { rough: .25, metal: .27, glow: 2.4 });
    for (let j = 0; j < 5; j++) {
      const b = a + j * step / 5;
      ribbon(m, roofline(90.13, b, 10.02), roofline(98.8, b, 10.02), .156, [0, -1, 0], '#c3ac80', amber);
      const u = -lobby + j * 2 * lobby / 5;
      if (!gate) panel(m, f, u - .043, u + .043, 1.53, 4.56, w(96.12) + .07, '#809692', trim);
      panel(m, f, u - .055, u + .055, 4.56, 5.09, w(96.12) + .085, '#849c9e', trim);
      const r = 98.58 - j * 1.64;
      ribbon(m, roofline(r, a, 9.98), roofline(r, a + step, 9.98), .173, [0, -1, 0], '#9f977b', metal);
      const lamp = { rough: .33, glow: 4.58 };
      panel(m, f, u + .09, u + .47, 9.52, 9.89, w(91.11), '#ffd579', lamp);
      panel(m, f, u + .14, u + .46, 4.22, 4.51, w(96.61), '#ffd875', lamp);
      ribbon(m, roofline(96.21, b, 4.31), roofline(96.21, b + .003, 4.31), .156, [f.nx, 0, f.nz], '#f6e3b2', { glow: 3.27 });
    }
    for (const u of [-wall * .53, wall * .53]) ribbon(m, m.on(f, u, 7.52, w(90.71)), m.on(f, u, 4.92, w(96.07)), .15, [f.nx, .42, f.nz], '#bcc5bf', trim);
    for (const h of [1.64, 2.51, 5.07]) panel(m, f, -lobby, lobby, h, h + .106, w(96.12) + .103, '#839b9a', trim);
  }
}

// 옆면의 낮은 창은 처마 밑에서 연속된다. 돌 기단은 앞에서 옆문까지 이어진다.
function hall(m, stone) {
  const base = m.finish('stone-large', '#b5aa92', .34, .42);
  m.box(-51.57, 51.57, -5.7, 11.56, -73.44, -22.76, stone, 'b');
  m.box(-54.69, 54.69, -5.7, 9.62, -77.39, -72.44, stone, 'lrt');
  const street = face(0, -77.39, 0, -1);
  m.slab(street, -54.69, 54.69, -5.7, 4.43, -1.32, 0, base, 'ft');
  m.slab(street, -54.69, 54.69, 7.25, 10.07, -1.3, 0, stone, 'fu');
  curtain(m, street, -54.69, 54.69, 4.43, 7.25, -.65, { bay: 2.11, row: 3, tones: blues, frame: '#3f4b4a', finish: clear });
  const arc = { a0: Math.PI / 2, a1: 3 * Math.PI / 2 };
  for (const [lo, hi, r] of [[-5.7, 5.23, 12.05], [5.23, 12.62, 12.62], [12.62, 19.31, 11.1]]) {
    drum(m, 0, -71.47, r, r, lo, hi, stone, m.fine ? 24 : 10, arc);
    const top = Array.from({ length: m.fine ? 25 : 11 }, (_, i) => {
      const a = arc.a0 + i * Math.PI / (m.fine ? 24 : 10);
      return [r * Math.sin(a), -71.47 + r * Math.cos(a)];
    });
    m.floor(top, hi, base);
  }
  for (let i = -4; i <= 4; i++) {
    const u = i * 12.13;
    m.slab(street, u - .52, u + .52, 4.38, 7.25, -.68, .07, stone, 'flr');
  }
  for (const s of [-1, 1]) {
    const f = face(s * 52.15, 0, s, 0);
    const [l, r] = s === 1 ? [20.12, 77.35] : [-77.35, -20.12];
    m.slab(f, l, r, -5.74, 7.49, -1.8, 2.55, base, 'flrt');
    m.slab(f, l, r, 8.93, 11.54, -1, .11, stone, 'flrtu');
    curtain(m, f, l, r, 7.49, 8.93, -.09, { bay: 2.24, row: 2.1, tones: blues, frame: '#2d3136', finish: clear });
    for (let j = 0; j < 5; j++) {
      const z = -25.99 - 12.13 * j;
      pier(m, s * 54.71, z, stone, 7.48);
    }
    m.slab(f, l, r, 9.89, 10.16, -2.66, 6.52, stone, 'fu');
    m.slab(f, l, r, 6.04, 7.58, .4, 2.81, stone, 'ftu');
    const corner = face(s * 48.22, -16.41, s * .47, .8827);
    m.slab(corner, -6.12, 6.12, -4.84, 6.96, -7.8, 0, stone, 'flr');
    const door = s < 0 ? -41.52 : 35.9;
    if (s > 0) {
      const side = face(54.67, -22.25, 1, 0);
      m.slab(side, -3.56, 6.58, 4.23, 4.46, .08, 8.42, stone, 'flrtu');
      curtain(m, side, -3.17, 6.45, .42, 4.19, .24, { bay: 1.55, row: 1.83, line: .125, tones: blues, frame: '#6e7b7a', finish: clear });
      glassDoors(m, side, -1.46, 3.21, .42, 3.06, .45, 2);
      for (const u of [-3.31, 1.22, 6.43]) {
        m.slab(side, u - .13, u + .13, -.74, 4.23, 8.08, 8.36, stone, 'flr');
        if (m.fine) panel(m, side, u - .07, u + .07, 4.36, 4.53, 8.39, '#94a7a8', metal);
      }
    }
    if (s < 0) {
      glassDoors(m, f, door, door + 5.62, .04, 3.03, 2.67, 2);
      const steps = m.fine ? 5 : 2;
      for (let j = 0; j < steps; j++) {
        m.slab(f, door - .58, door + 6.2, -2.81, .04 - .88 * j / steps, 2.74 + 2.45 * j / steps, 2.74 + 2.45 * (j + 1) / steps, stone, 'flrt');
      }
    }
    if (!m.fine) continue;
    for (let j = 0; j < 10; j++) {
      const y = j * .61 - .08;
      // 동쪽 유리 현관과 서쪽 출입문 앞에는 돌 띠가 지나가지 않는다.
      const pieces = s > 0 && y < 4.19 ? [[28.7, r]] : y < 3.7 && s < 0 ? [[l, door], [door + 5.62, r]] : [[l, r]];
      for (const [a, b] of pieces) m.slab(f, a, b, y, y + .48, 2.54, 2.76, base, 'ftu');
    }
    for (let u = l; u < r; u += 1.46) {
      panel(m, f, u, u + .048, 8.98, 9.67, .14, '#928473', metal);
      ribbon(m, m.on(f, u, 9.79, -.35), m.on(f, u, 9.79, 6.57), .128, [0, -1, 0], '#aa9c87', trim);
    }
    if (s > 0) continue;
    for (const u of [door, door + 5.62]) m.slab(f, u - .17, u + .17, .02, 3.51, 2.54, 2.99, stone, 'flrt');
    m.slab(f, door - .17, door + 5.79, 3.06, 3.5, 2.54, 2.99, stone, 'flrt');
  }
  foyer(m, stone);
  lowWings(m, stone);
}

export function sacMusic(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#ead9bf', .18, .22), dark = m.finish('metal-roof', '#4d555d', .27, .18);
  hall(m, stone);
  eaves(m, stone);
  fan(m, stone, dark);
  lantern(m, stone);
  return m.build('Seoul Arts Center Music Hall');
}

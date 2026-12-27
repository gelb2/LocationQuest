// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#국립서울현충원-현충탑)
// 현충문에서 본다. 11590000255480의 바닥을 따라 뒤쪽 봉안관과 양쪽으로 뻗은 날개를 잇는다.
import { Mason, face } from '../mason.js';
import { seams } from '../curtain.js';
import { band, dome, drum, hoop, panel, perimeter, ribbon, roundedSkin, stairs, storey, strut, tube } from './parts-large.js';

const cz = -15.04, cy = 5.2;
const brass = { rough: .39, metal: .59 }, copper = { rough: .51, metal: .38 };
const footprint = [
  [-12.8, -34.4], [-1.8, -34.4], [-1.9, -35.8], [1.2, -35.8], [1.4, -34.6], [12, -34.3], [12.5, -26.1],
  [14.5, -21.5], [27.3, -11], [23.1, -5.7], [24, -4.5], [26.3, -4.4], [25.9, 0], [21.8, -.1],
  [17.6, -6.2], [10.3, -11.4], [6.6, -12.5], [5.32, -10.47], [-5.32, -10.47], [-7.4, -12.3],
  [-9.3, -11.6], [-16.3, -8], [-23.2, -.3], [-27.3, 0], [-27.2, -4.6], [-22, -4.6], [-27.2, -10.9], [-13.8, -22.9], [-12.7, -26.5],
];

function hall(m, stone, sill, roof) {
  storey(m, footprint, -1.59, .52, sill);
  storey(m, footprint, .52, 4.83, stone);
  storey(m, footprint, 4.83, cy, roof, roof);
  if (m.fine) perimeter(footprint, (f, width, i) => {
    m.slab(f, 0, width, 4.51, 4.82, .02, .141, sill, 'ftu');
    m.slab(f, 0, width, 4.82, cy + .15, -.081, .205, roof, 'ftu');
    if (width > 1.5 && (i < 13 || i > 21)) seams(m, f, 0, width, .58, 4.53, .016, [], { bay: 1.47, row: .62, line: .021, color: '#958f80' });
  });
  const n = m.fine ? 64 : 16;
  drum(m, 0, -28.13, 3.84, 3.84, cy, 5.54, sill, n);
  dome(m, 0, 5.54, -28.13, 3.84, 1.97, '#426b56', copper, { n, rows: m.fine ? 9 : 3, seams: m.fine ? 14 : 0, seam: '#7e9887' });

  const ring = (r, y) => Array.from({ length: n }, (_, i) => {
    const a = i * Math.PI * 2 / n;
    return [Math.sin(a) * r, y, cz + Math.cos(a) * r];
  });
  // 향로 자리 앞은 원형 벽을 닫지 않는다.
  const angle = Math.PI / 4;
  drum(m, 0, cz, 7.41, 7.41, 1.67, 5.21, stone, n * .75, { a0: angle, a1: 2 * Math.PI - angle });
  const disk = (r, y) => ring(r, y).map(([x, , z]) => [x, z]);
  drum(m, 0, cz, 7.51, 7.83, 5.12, 6.39, stone, n);
  m.floor(disk(7.83, 6.39), 6.39, roof);
  const rim = ring(7.82, 6.42), low = ring(7.57, 5.16);
  hoop(m, rim, ring(7.13, 6.42), [0, cz], '#b9b5a4', copper, { up: 1 });
  for (let i = -n / 8; i < n / 8; i++) {
    const a = low[(i + n) % n], b = low[(i + n + 1) % n];
    m.poly([a, b, [0, 5.16, cz]], sill, [0, -1, 0]);
  }
  if (!m.fine) return;
  band(m, ring(7.51, 5.14), ring(7.42, 5), [0, cz], sill, { up: -1 });
  for (let i = 0; i < n; i++) {
    const [x, , z] = rim[i], v = [x, 0, z - cz];
    const pt = p => [p[0] * 1.009, p[1], cz + (p[2] - cz) * 1.009];
    ribbon(m, pt(low[i]), pt(rim[i]), .026, v, '#a39886', brass);
  }
  for (const side of [[-7.2, -12.3], [7.2, -12.4]]) {
    const [x, z] = side;
    m.box(Math.min(-.12, x), Math.max(.12, x), 5.23, 5.36, z - .11, z + .11, roof);
  }
}

// 십자 받침은 위로 벌어지고 그 위의 몸체 네 날은 반대로 좁아진다.
function tower(m, stone, sill) {
  const cross = (w, r) => [[-w, r], [w, r], [w, w], [r, w], [r, -w], [w, -w], [w, -r], [-w, -r], [-w, -w], [-r, -w], [-r, w], [-w, w]].map(([x, z]) => [x, z + cz]);
  const get = (path, i, h) => [path[i][0], h, path[i][1]];
  const mix = (a, b, t) => a.map((v, k) => v * (1 - t) + b[k] * t);
  const base = cross(1.89, 6.16), flange = cross(2.16, 6.59);
  const toe = cross(.86, 3.18), top = cross(.639, 2.12);
  const joint = { rough: .79 };
  function side(f, width, i) {
    const j = (i + 1) % toe.length, normal = [f.nx, .12, f.nz];
    const arm = i % 3 === 0;
    const a = get(toe, i, 6.41), b = get(toe, j, 6.41);
    const c = get(top, j, j % 3 === 2 ? 29.96 : 30.46);
    const d = get(top, i, i % 3 === 2 ? 29.96 : 30.46);
    const at = (u, v) => mix(mix(a, b, u), mix(d, c, u), v);
    m.poly([a, b, c, d], stone, normal, { shade: arm ? 1 : .91 });
    const foot = [get(base, i, 6.39), get(base, j, 6.39), get(flange, j, 7.48), get(flange, i, 7.48)];
    m.poly(foot, stone, [f.nx, -.31, f.nz]);
    // 십자 끝은 수직으로 반 단 더 올라가고 네 홈의 덮개는 중심 쪽으로 내려간다.
    if (arm) {
      const tip = (x, y, w) => [x[0] - f.nx * w, y, x[2] - f.nz * w];
      m.poly([d, c, tip(c, 31, 0), tip(d, 31, 0)], stone, normal);
      m.poly([tip(d, 31, .26), tip(c, 31, .26), tip(c, 31, 0), tip(d, 31, 0)], stone, [0, 1, 0]);
      m.poly([tip(d, 30.36, .26), tip(d, 31, .26), tip(c, 31, .26), tip(c, 30.36, .26)], sill, [-f.nx, 0, -f.nz]);
      for (const p of [c, d]) m.poly([tip(p, 30.31, .26), tip(p, 31, .26), tip(p, 31, 0), p], stone, [p[0], 0, p[2] - cz]);
    }
    m.poly([c, d, [0, 30.16, cz]], sill, [0, 1, 0]);
    if (!m.fine) return;
    const forward = v => [v[0] + .027 * f.nx, v[1], v[2] + .027 * f.nz];
    for (let k = 1; k < 27; k++) {
      const v = k / 27;
      ribbon(m, forward(at(0, v)), forward(at(1, v)), .036, normal, '#928b80', joint);
    }
    const count = arm ? 1 : 3;
    for (let k = 1; k < count; k++) ribbon(m, forward(at(k / count, 0)), forward(at(k / count, 1)), .018, normal, '#9c9487', joint);
    for (let k = 1; k < 4; k++) ribbon(m, forward(mix(foot[0], foot[1], k / 4)), forward(mix(foot[3], foot[2], k / 4)), .025, normal, '#a29989', joint);
  }
  perimeter(toe, side);
  m.floor(flange, 7.48, stone);
}

// 참배로 계단 위에 있는 낮은 부조. 사진에서 읽을 수 있는 큰 굴곡과 판의 경계만 잡는다.
function wings(m, stone, sill) {
  const relief = [
    [[.02, .32], [.21, .73], [.41, .93], [.83, .97]],
    [[.22, .71], [.41, .53], [.44, .26], [.32, .09]],
    [[.37, .78], [.58, .58], [.57, .22], [.67, .06]],
    [[.1, .31], [.14, .14], [.32, .12], [.46, .35]],
    [[.22, .21], [.38, .46], [.32, .62], [.15, .49]],
    [[.71, .78], [.54, .69], [.77, .34], [.68, .08]],
    [[.81, .66], [.92, .44], [.84, .29], [.94, .12]],
    [[.56, .84], [.71, .71], [.92, .78]],
    [[.53, .12], [.82, .21], [.78, .39], [.63, .52]],
    [[.08, .81], [.19, .92], [.41, .96]],
  ];
  for (const s of [-1, 1]) {
    // 계단 양옆은 바깥 돌벽에 닿는 사다리꼴 화단이다.
    const shape = [[16.32, -1.04], [17.89, -5.68], [21.44, -3.03], [20.24, -1.14]].map(([x, z]) => [x * s, z]);
    storey(m, shape, -.34, 1.63, stone, sill);
    perimeter(shape, (f, w) => m.slab(f, 0, w, 1.52, 1.71, -.33, .092, stone, 'ftu'));
    for (const [x, z, r] of [[18.71, -3.54, 1.98], [17.96, -1.49, 1.34], [20.31, -1.49, 1.27]]) {
      const n = m.fine ? 13 : 6;
      const ring = (v, y) => Array.from({ length: n }, (_, j) => {
        const a = j * 2 * Math.PI / n;
        return [x * s + r * v * Math.sin(a), y, z + .76 * r * v * Math.cos(a)];
      });
      roundedSkin(m, [ring(.91, 1.58), ring(1, 1.92), ring(.68, 1.97 + r * .39)], x > 18 ? '#51653a' : '#627142', { rough: .92 }, [x * s, 1.87 + r * .54, z]);
    }
    const path = [[5.21, -9.68], [7.8, -10.49], [10.28, -10.26], [13.23, -8.01], [15.62, -6.61], [17.84, -5.76]];
    if (s < 0) path.reverse();
    for (let k = 0; k + 1 < path.length; k++) {
      const [x, z] = path[k], [p, q] = path[k + 1], width = Math.hypot(p - x, q - z);
      const f = face(s * x, z, (z - q) / width, s * (p - x) / width);
      m.slab(f, 0, width, 1.77, 4.84, -1.46, 0, stone, 'ft');
      m.slab(f, 0, width, 4.73, 4.99, -1.34, .11, stone, 'ftu');
      if (!m.fine) continue;
      m.slab(f, 0, width, 1.82, 1.97, 0, .077, sill, 'ft');
      const v = (u, h, w) => m.on(f, u, h, w);
      const raised = (u, h, w) => v((k % 2 ? 1 - u : u) * width, 2.02 + h * 2.64, w);
      for (let i = 0; i < relief.length; i++) {
        const polyline = relief[(i + k) % relief.length];
        for (let j = 0; j + 1 < polyline.length; j++) {
          const [u, a] = polyline[j], [t, b] = polyline[j + 1], lift = .081 + .027 * ((i + j + k) % 3);
          const length = Math.hypot(t - u, b - a), dr = (b - a) * .038 / length, dh = (u - t) * .038 / length;
          const p = raised(u, a, lift), q = raised(t, b, lift);
          for (const d of [-1, 1]) {
            const side = [p, q, raised(t + dr * d, b + dh * d, .017), raised(u + dr * d, a + dh * d, .017)];
            m.poly(side, stone, [f.nx, 0, f.nz], { shade: .94 });
          }
        }
      }
      for (const y of [2.88, 3.78]) ribbon(m, v(0, y, .036), v(width, y, .036), .025, [f.nx, 0, f.nz], '#a19f97', copper);
    }
  }
}

// 향로는 녹청이 남은 몸통, 파도 모양 띠, 양옆 고리와 금빛 뚜껑으로 나눈다.
function vessel(m) {
  const n = m.fine ? 28 : 9, x = -.53, z = -6.64;
  const bronze = '#727964', gold = '#dfb76b', dark = '#474f46';
  const profile = [[.22, 2.061], [.36, 2.113], [.436, 2.194], [.471, 2.318], [.448, 2.426],
    [.384, 2.526], [.342, 2.549], [.481, 2.575], [.482, 2.653], [.279, 2.682], [.262, 2.713], [.081, 2.733], [.09, 2.782], [.002, 2.787]];
  const cap = m.fine ? profile : [profile[0], profile[3], profile[5], profile[8], profile[11], profile[13]];
  for (let j = 1; j < cap.length; j++) {
    const [r, y] = cap[j - 1], [b, h] = cap[j];
    tube(m, x, z, r, b, y, h, h > 2.57 ? gold : bronze, brass, n);
  }
  for (let j = 0; j < 3; j++) {
    const a = 1.095 + j * Math.PI * 2 / 3;
    const u = x + .326 * Math.sin(a), v = z + .326 * Math.cos(a);
    tube(m, u, v, .056, .092, 1.79, 2.155, dark, brass, m.fine ? 10 : 5);
    if (!m.fine) continue;
    tube(m, u, v, .084, .049, 1.797, 1.861, bronze, brass, 9);
    tube(m, u, v, .083, .129, 2.057, 2.169, bronze, brass, 9);
    for (const s of [-1, 0, 1]) tube(m, u + s * .042, v + .055, .025, .019, 1.79, 1.838, bronze, brass, 5);
  }
  for (const s of [-1, 1]) {
    const p = i => [x + s * .493, 2.381 + .094 * Math.cos(i * Math.PI / 7), z + .097 * Math.sin(i * Math.PI / 7)];
    if (m.fine) for (let k = 0; k < 14; k++) strut(m, p(k), p(k + 1), .018, '#9b9c77', brass);
    else tube(m, x + s * .461, z, .061, .061, 2.279, 2.461, bronze, brass, 5);
    if (m.fine) strut(m, [x + s * .385, 2.455, z], p(0), .036, bronze, brass);
  }
  if (!m.fine) return;
  for (const [r, y] of [[.454, 2.207], [.457, 2.433], [.295, 2.68], [.469, 2.64]]) {
    tube(m, x, z, r, r, y, y + .013, y > 2.5 ? '#ffdf97' : '#96947d', brass, n);
  }
  for (let i = 0; i < n * 4; i++) {
    const a = i * Math.PI / (n * 2), b = a + Math.PI / (n * 2);
    const at = u => [x + .473 * Math.sin(u), 2.32 + .059 * Math.cos(u * 14), z + .473 * Math.cos(u)];
    ribbon(m, at(a), at(b), .014, [Math.sin(a), 0, Math.cos(a)], '#acaa8c', brass);
  }
}

function altar(m, stone, sill) {
  const black = { rough: .26, metal: .29, glow: -.075 }, dark = '#252c31';
  // 계단과 좌측의 경사로가 만나는 선에서 향로까지 열린 바닥이다.
  m.box(-17.74, 17.74, -1.56, 1.79, -13.16, -4.58, stone, 'fblrt');
  stairs(m, -17.9, 17.9, -4.58, 4.96, 1.79, stone, 10);
  const path = (x, i, dy) => [x, i * 1.79 + dy, .49 - i * 5.07];
  const up = [0, 1, 0];
  m.poly([path(-10.18, 0, .12), path(-7.71, 0, .12), path(-7.71, 1, .12), path(-10.18, 1, .12)], sill, up);
  for (const x of [-10.2, -7.71]) {
    m.poly([path(x, 0, -.11), path(x, 1, -.11), path(x, 1, .58), path(x, 0, .58)], stone, [x > -9 ? 1 : -1, 0, 0]);
    ribbon(m, path(x, 0, .58), path(x, 1, .58), .26, up, '#a9a698', brass);
    if (!m.fine) continue;
    for (let j = 0; j <= 4; j++) strut(m, path(x, j / 4, .6), path(x, j / 4, 1.07), .038, '#aaa99f');
    strut(m, path(x, 0, 1.07), path(x, 1, 1.07), .047, '#bcbab4');
  }
  const f = face(0, -10.39, 0, 1);
  panel(m, f, -5.31, 5.31, 1.79, 5.23, .15, '#1c2224', black);
  panel(m, f, -3.22, 3.22, 2.27, 4.64, .29, '#505458', black);
  for (const x of [-3.26, 3.26]) m.slab(f, x - .18, x + .18, 1.77, 4.51, .26, .52, stone, 'flr');
  m.slab(f, -3.51, 3.51, 4.44, 4.61, .19, .59, sill, 'flrtu');
  m.slab(f, -4.18, 4.18, 1.77, 2.42, .14, 1.64, stone, 'flrt');
  m.slab(f, -4.19, 4.19, 2.33, 2.45, .11, 1.71, sill, 'flrtu');
  for (const x of [-4.92, 4.92]) {
    m.slab(f, x - .28, x + .28, 1.73, 5.19, -.78, .03, stone, 'flr');
    if (m.fine) m.slab(f, x - .52, x + .52, 4.62, 5.11, .18, .48, sill, 'flru');
  }
  // 가로로 놓인 다섯 단의 아랫면은 원형 덮개 밑으로 물러난다.
  if (m.fine) {
    for (let k = 0; k < 5; k++) {
      m.box(-3.04 - k * .13, 3.04 + k * .13, 4.61 + k * .103, 4.73 + k * .103, -10.28, -8.87 + k * .28, sill, 'flru');
    }
    for (let k = -9; k < 9; k++) {
      const a = k * .347, b = a + .347, y = x => 3.92 + x * x * .023;
      m.leaf(f, [[a, y(a), .321], [b, y(b), .321], [b, 4.46, .321], [a, 4.46, .321]], '#111819', black);
      ribbon(m, m.on(f, a, y(a), .329), m.on(f, b, y(b), .329), .022, [0, 0, 1], '#454842', brass);
    }
    for (const x of [-4.27, 4.27]) panel(m, f, x - .74, x + .74, 4.26, 4.38, .27, '#6b6d67', brass);
    for (let i = -16; i <= 16; i++) ribbon(m, [i, 1.818, -4.59], [i, 1.818, -9.12], .026, up, '#979587', brass);
  }
  // 향로와 향합대는 화강석 계단 위 검은 돌 앞에 있다.
  vessel(m);
  m.slab(f, .13, 1.02, 1.8, 2.36, 3.12, 4.04, sill, 'flrt');
  panel(m, f, .12, 1.03, 1.8, 2.38, 4.08, dark, black);
  if (m.fine) {
    tube(m, .56, -6.81, .17, .13, 2.34, 2.51, '#a28559', brass, 12);
    for (const x of [.28, .87]) panel(m, f, x - .018, x + .018, 1.88, 2.31, 4.11, '#838783', brass);
    tube(m, .56, -6.81, .148, .066, 2.51, 2.566, '#cdb28a', brass, 12);
  }
}

export function hyeonchungTower(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#e4e0d9', .22, .12), sill = m.finish('stone-large', '#aaa69c', .2, .29);
  hall(m, stone, sill, m.finish('metal-roof', '#577b66', .31, .24));
  tower(m, stone, sill);
  wings(m, stone, sill);
  altar(m, stone, sill);
  return m.build('Memorial Tower at Seoul National Cemetery');
}
